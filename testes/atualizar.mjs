// node testes/atualizar.mjs [pasta] : atualização da PWA, num servidor que imita o GitHub Pages.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { CAMINHO, chrome, RAIZ, sleep, TIPOS, versao } from './comum.mjs';

/** @typedef {Record<string, Buffer>} Ficheiros */
/** @typedef {import('puppeteer-core').Page & { navs: number }} Pagina separador com a contagem de navegações */
/**
 * @typedef {object} Cenario
 * @property {Awaited<ReturnType<typeof pages>>} s o servidor que se publica
 * @property {(ok: boolean, msg: string) => void} check
 * @property {import('puppeteer-core').Browser} browser
 * @property {string} url
 * @property {() => Promise<Pagina>} page
 * @property {(p: Pagina) => Promise<string>} seen
 * @property {(p: Pagina, v: number, msg: string) => Promise<void>} is
 * @property {(p: Pagina, v: number) => Promise<unknown>} becomes
 * @property {(p: Pagina) => Promise<number>} reload
 * @property {(p: Pagina, wait?: number) => Promise<void>} resume
 */

const repo = process.argv[2] ?? RAIZ;
// Versões publicadas a sério, tiradas do historial: é delas que há quem tenha de passar para esta.
const V10 = 'a6a8997';
const V11 = '17a86fc';
const ATUAL = await versao(repo);
let fails = 0;
let oks = 0;

const git = (/** @type {string[]} */ ...args) => execFileSync('git', ['-C', repo, ...args], { maxBuffer: 1e7 });
/** Os ficheiros de uma publicação (os de FILES e o próprio sw.js), da pasta ou de um commit. */
function read(/** @type {string | undefined} */ commit) {
  if (commit) {
    try {
      git('cat-file', '-e', `${commit}^{commit}`);
    } catch {
      throw new Error(`Falta o commit ${commit}: é preciso o historial completo (git fetch --unshallow).`);
    }
  }
  const file = (/** @type {string} */ name) => (commit ? git('show', `${commit}:${name}`) : readFileSync(join(repo, name)));
  const list = file('sw.js')
    .toString('utf8')
    .match(/const FILES = \[([^\]]*)\]/)?.[1];
  if (!list) throw new Error('sw.js sem FILES');
  const names = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  return Object.fromEntries([...names, 'sw.js'].map((name) => [name, file(name)]));
}

// A mesma app com uma marca de versão em cada ficheiro de código.
function mark(/** @type {Ficheiros} */ files, /** @type {number} */ v) {
  const out = { ...files };
  const text = (/** @type {string} */ f, /** @type {(source: string) => string} */ fn) => {
    out[f] = Buffer.from(fn(files[f].toString('utf8')));
  };
  text('index.html', (/** @type {string} */ s) => s.replace('Guitarra Portuguesa <span>', `V${v} <span>`));
  // Todos os módulos juntam a sua versão na mesma marca: uma mistura fica à vista ("1+2").
  for (const name of Object.keys(files).filter((f) => f.endsWith('.js') && f !== 'sw.js' && f !== 'music.js')) {
    text(
      name,
      (/** @type {string} */ s) =>
        `${s}\n{ const d = document.documentElement.dataset; d.app = [...new Set([...(d.app?.split('+') ?? []), '${v}'])].sort().join('+'); }\n`,
    );
  }
  text('music.js', (/** @type {string} */ s) => `${s}\nif (globalThis.document) document.documentElement.dataset.music = '${v}';\n`);
  text('style.css', (/** @type {string} */ s) => `${s}\n:root { --v: ${v}; }\n`);
  return out;
}
const CUR = read(undefined);
const [A, B, C] = [1, 2, 3].map((v) => mark(CUR, v));
const OLD = [
  { de: 'v10', files: mark(read(V10), 10), n: 10 },
  { de: 'v11', files: mark(read(V11), 11), n: 11 },
];
// Cada abertura pede o conjunto duas vezes; o 'sw.js' não conta.
const PEDIDOS = 2 * (Object.keys(CUR).length - 1) + 1;

// O service worker novo instala-se, toma conta e apaga a cache antiga.
const swapped = (/** @type {Pagina} */ p, /** @type {string} */ de) =>
  p
    .waitForFunction(
      async (/** @type {string} */ de, /** @type {string} */ atual) => {
        const keys = await caches.keys();
        return (
          keys.some((k) => k.startsWith(`guitarra-portuguesa-${atual}-`)) &&
          !keys.some((k) => k === `guitarra-portuguesa-${de}` || k.startsWith(`guitarra-portuguesa-${de}-`))
        );
      },
      { polling: 100, timeout: 30000 },
      de,
      ATUAL,
    )
    .catch(() => {});

async function pages() {
  /** @type {Set<import('node:stream').Duplex>} */
  const sockets = new Set();
  /** @type {http.Server} */
  let server;
  const o = {
    delay: 0,
    hang: false,
    /** @type {((name: string, n: number, req: http.IncomingMessage) => string | null) | null} */
    hook: null,
    n: 0,
    time: 0,
    port: 0,
    /** @type {Ficheiros} */
    files: A,
    publish: (/** @type {Ficheiros} */ files) => {
      o.files = files;
      o.time += 1000;
    },
    start,
    stop: () =>
      /** @type {Promise<void>} */ (
        new Promise((r) => {
          server.close(() => r());
          for (const c of sockets) c.destroy();
        })
      ),
  };
  function start() {
    return /** @type {Promise<void>} */ (
      new Promise((resolve) => {
        server = http.createServer(async (req, res) => {
          const name = (req.url ?? '').split('?')[0].replace(CAMINHO, '') || 'index.html';
          const action = o.hook?.(name, ++o.n, req);
          if (action === 'cut') return req.socket.destroy();
          if (action === '404') {
            res.writeHead(404);
            return res.end();
          }
          if (action === 'half') {
            res.writeHead(200, { 'Content-Length': o.files[name].length });
            res.write(o.files[name].subarray(0, 100));
            return setTimeout(() => req.socket.destroy(), 50);
          }
          if (o.hang) return;
          if (o.delay) await sleep(o.delay);
          const data = o.files[name];
          if (!data) {
            res.writeHead(404);
            return res.end();
          }
          const etag = `"${o.time}-${data.length}"`;
          const head = {
            'Content-Type': TIPOS[extname(name)],
            'Cache-Control': 'max-age=600',
            ETag: etag,
            'Last-Modified': new Date(1.7e12 + o.time).toUTCString(),
          };
          if (req.headers['if-none-match'] === etag) {
            res.writeHead(304, head);
            return res.end();
          }
          res.writeHead(200, head);
          res.end(data);
        });
        server.on('connection', (c) => {
          sockets.add(c);
          c.on('close', () => sockets.delete(c));
        });
        // A primeira vez numa porta livre; depois sempre na mesma, para a origem não mudar.
        server.listen(o.port, () => {
          o.port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
          resolve();
        });
      })
    );
  }
  o.publish(A);
  await o.start();
  return o;
}

async function scenario(/** @type {string} */ title, /** @type {Ficheiros} */ first, /** @type {(t: Cenario) => Promise<void>} */ body) {
  const check = (/** @type {boolean} */ ok, /** @type {string} */ msg) => {
    ok ? oks++ : fails++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} [${title}] ${msg}`);
  };
  const s = await pages();
  s.publish(first);
  const browser = await puppeteer.launch({ executablePath: chrome() });
  const url = `http://localhost:${s.port}${CAMINHO}`;
  /** @type {string[]} */
  const errors = [];
  const t = /** @type {Cenario} */ ({ s, check, browser, url });
  t.page = async () => {
    const p = /** @type {Pagina} */ (await browser.newPage());
    p.navs = 0;
    p.on('request', (r) => {
      if (r.isNavigationRequest() && r.frame() === p.mainFrame()) p.navs++;
    });
    p.on('pageerror', (e) => errors.push(String(e)));
    await p.goto(url, { waitUntil: 'load' });
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    await sleep(500); // o conjunto da abertura acaba de ser guardado
    return p;
  };
  // As quatro marcas: index, app, music, style. Iguais = nada misturado.
  t.seen = (/** @type {Pagina} */ p) =>
    p.evaluate(() =>
      [
        /** @type {HTMLElement} */ (document.querySelector('h1')).firstChild?.textContent?.trim().slice(1),
        document.documentElement.dataset.app,
        document.documentElement.dataset.music,
        getComputedStyle(document.documentElement).getPropertyValue('--v').trim(),
      ].join(),
    );
  t.is = async (/** @type {Pagina} */ p, /** @type {number} */ v, /** @type {string} */ msg) => {
    const got = await t.seen(p);
    check(got === `${v},${v},${v},${v}`, `${msg} (${got})`);
  };
  // Espera que a página passe (sozinha) à versão v; se não passar, a verificação seguinte diz o que se viu.
  t.becomes = (/** @type {Pagina} */ p, /** @type {number} */ v) =>
    p
      .waitForFunction(
        (/** @type {string} */ v) =>
          document.readyState === 'complete' &&
          [
            /** @type {HTMLElement} */ (document.querySelector('h1')).firstChild?.textContent?.trim().slice(1),
            document.documentElement.dataset.app,
            document.documentElement.dataset.music,
            getComputedStyle(document.documentElement).getPropertyValue('--v').trim(),
          ].every((x) => x === v),
        { timeout: 15000 },
        String(v),
      )
      .catch(() => {});
  t.reload = async (/** @type {Pagina} */ p) => {
    const start = Date.now();
    await p.reload({ waitUntil: 'load' });
    const ms = Date.now() - start;
    await sleep(400);
    return ms;
  };
  // Segundo plano e volta, a sério: outro separador à frente.
  t.resume = async (/** @type {Pagina} */ p, wait = 2000) => {
    const other = await browser.newPage();
    await other.bringToFront();
    await sleep(200);
    const hidden = await p.evaluate(() => document.visibilityState);
    await other.close();
    await p.bringToFront();
    if (hidden !== 'hidden') check(false, `o separador não ficou escondido (${hidden})`);
    await sleep(wait);
  };
  try {
    await body(t);
    check(!errors.length, `sem erros na página ${errors}`);
  } catch (e) {
    check(false, String(/** @type {Error} */ (e).stack));
  }
  await browser.close();
  await s.stop();
}

const playing = (/** @type {Pagina} */ p) => p.$eval('#play', (e) => !(/** @type {HTMLElement} */ (e).hidden));

const all = [
  scenario('1.ª abertura', A, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    await t.is(p, 1, 'primeira visita');
    await t.resume(p);
    t.check(p.navs === 1, `primeira instalação não recarrega (${p.navs} navegação)`);
    t.s.publish(B);
    await t.reload(p);
    await t.is(p, 2, 'publicada a 2: aparece logo na 1.ª abertura, com max-age=600');
    t.s.publish(C);
    await p.close();
    const q = await t.page();
    await t.is(q, 3, 'app fechada e aberta de novo: 1.ª abertura');
    const names = await q.evaluate(() => caches.keys());
    t.check(names.length === 1 && names[0].startsWith(`guitarra-portuguesa-${ATUAL}-`), `uma só cache ${names}`);
  }),
  scenario('volta na escolha', A, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    await t.resume(p);
    t.s.publish(A); // publicação sem mudar os ficheiros da app: ETags novos, conteúdo igual
    await t.resume(p);
    t.check(p.navs === 1, `sem versão nova não recarrega (${p.navs})`);
    t.s.publish(B);
    await t.resume(p, 0);
    await t.becomes(p, 2);
    await t.is(p, 2, 'recarregou sozinha');
    t.check(p.navs === 2, `uma só recarga (${p.navs} navegações)`);
    await t.resume(p);
    await t.resume(p);
    t.check(p.navs === 2, `voltar outra vez não recarrega (${p.navs})`);
  }),
  ...['Terminar', 'voltar do telemóvel'].map((how, i) =>
    scenario(`prática, ${how}`, A, async (/** @type {Cenario} */ t) => {
      const p = await t.page();
      await p.click('#start');
      t.s.publish(B);
      await t.resume(p, 3000);
      await t.resume(p);
      t.check(p.navs === 1 && (await playing(p)), `na prática não recarrega (${p.navs})`);
      await t.is(p, 1, 'continua na versão antiga');
      if (i) await p.evaluate(() => history.back());
      else await p.click('#exit');
      await t.becomes(p, 2);
      await t.is(p, 2, `recarregou depois de ${how}`);
      t.check(p.navs === 2 && !(await playing(p)), `uma só recarga, na escolha (${p.navs})`);
      await p.click('#start');
      await p.click('#exit');
      await sleep(1500);
      t.check(p.navs === 2, `Terminar seguinte não recarrega (${p.navs})`);
    }),
  ),
  scenario('sem rede', A, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    t.s.publish(B);
    await t.reload(p);
    await t.s.stop();
    const ms = await t.reload(p);
    await t.is(p, 2, `abre a última, em ${ms} ms`);
    await t.resume(p);
    t.check(p.navs === 3, `voltar sem rede não recarrega (${p.navs})`);
    await p.click('#start');
    t.check(await playing(p), 'e pratica-se');
    await t.s.start();
  }),
  scenario('rede pendurada', A, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    t.s.publish(B);
    t.s.hang = true;
    const ms = await t.reload(p);
    t.check(ms >= 2800 && ms < 4000, `abre dentro do limite: ${ms} ms`);
    await t.is(p, 1, 'com a guardada, inteira');
    t.s.hang = false;
    await t.s.stop();
    await t.s.start(); // a rede volta: as ligações presas caem
    await t.reload(p);
    await t.is(p, 2, 'rede de volta: a nova');
  }),
  scenario('rede lenta', A, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    t.s.publish(B);
    t.s.delay = 2500; // duas passagens: 5 s
    const ms = await t.reload(p);
    t.check(ms < 4500, `abre aos ${ms} ms`); // o conjunto demora 5 s: não se esperou por ele
    await t.is(p, 1, 'com a guardada');
    await sleep(4000);
    await t.is(p, 1, 'não muda sozinha à frente dos olhos');
    t.s.delay = 0;
    await t.resume(p, 0);
    await t.becomes(p, 2);
    await t.is(p, 2, 'ao voltar, recarrega para a nova');
    t.check(p.navs === 3, `(${p.navs} navegações: abrir, abrir, recarga)`);
  }),
  scenario('rede a falhar a meio', A, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    t.s.publish(B);
    for (const [what, action, file] of [
      ['arranque.js cortado', 'cut', 'arranque.js'],
      ['um módulo 404', '404', 'perguntas.js'],
      ['music.js 404', '404', 'music.js'],
      ['style.css a meio do corpo', 'half', 'style.css'],
    ]) {
      for (const pass of [1, 2]) {
        let hits = 0;
        t.s.hook = (/** @type {string} */ name) => (name === file && ++hits >= pass ? action : null);
        await t.reload(p);
        await t.is(p, 1, `${what}, passagem ${pass}: tudo da guardada`);
      }
    }
    t.s.hook = null;
    await t.reload(p);
    await t.is(p, 2, 'sem falhas: a nova');
  }),
  scenario('publicação a meio', A, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    let now = 1;
    /** @type {string[]} */
    const results = [];
    // Publica no k-ésimo pedido da abertura, para todos os k (duas passagens pelo conjunto).
    for (let k = 1; k <= PEDIDOS; k++) {
      const next = now === 2 ? 3 : 2;
      let n = 0;
      t.s.hook = (/** @type {string} */ name) => {
        if (name !== 'sw.js' && ++n === k) t.s.publish(next === 2 ? B : C);
        return null;
      };
      await t.reload(p);
      const got = (await t.seen(p)).split(',');
      results.push(new Set(got).size === 1 ? got[0] : `MISTURA ${got}@${k}`);
      t.s.hook = null;
      t.s.publish(next === 2 ? B : C);
      await t.reload(p);
      now = next;
    }
    t.check(
      results.every((r) => r.length === 1),
      `${PEDIDOS} momentos de publicação, nenhuma mistura (${results.join('')})`,
    );
    await t.is(p, now, 'no fim, a publicada');
  }),
  // O service worker da v11 não conhece os módulos. Como o ficheiro de entrada mudou de nome, não consegue
  // juntar o conjunto novo à sua maneira: fica com a v11 inteira até o novo ter todos os ficheiros.
  scenario(`v11, o novo não se chega a instalar (${ATUAL})`, OLD[1].files, async (/** @type {Cenario} */ t) => {
    const p = await t.page();
    await t.reload(p);
    await t.is(p, 11, 'v11 instalada');
    t.s.publish(B);
    t.s.hook = (/** @type {string} */ name) => (name === 'perguntas.js' ? '404' : null);
    for (const n of [1, 2]) {
      await t.reload(p);
      await t.is(p, 11, `abertura ${n} com a falha: a v11 inteira`);
    }
    await t.s.stop();
    await t.reload(p);
    await t.is(p, 11, 'sem rede: a v11 inteira');
    await p.click('#start');
    t.check(await playing(p), 'e pratica-se');
    await t.s.start();
    t.s.hook = null;
    await t.reload(p);
    await swapped(p, 'v11');
    await t.reload(p);
    await t.is(p, 2, 'sem a falha: a nova, inteira');
  }),
  ...OLD.flatMap(({ de, files, n }) =>
    ['reabrir', 'voltar sem fechar', 'recarregar no mesmo separador'].map((how, i) =>
      scenario(`${de} para a atual (${ATUAL}), ${how}`, files, async (/** @type {Cenario} */ t) => {
        let p = await t.page();
        await t.reload(p);
        await t.is(p, n, `${de} instalada`);
        await p.evaluate(async () => (await caches.open('outra-app-v1')).put('x', new Response('x')));
        t.s.publish(B);
        if (i === 1) {
          await t.resume(p, 4000);
          await t.is(p, n, `a página ${de} aberta não recarrega (não sabe)`);
          t.check(p.navs === 2, `(${p.navs})`);
          await swapped(p, de);
        } else {
          await t.reload(p);
          await sleep(3000);
          t.check(
            (await p.evaluate(() => caches.keys())).some((/** @type {string} */ k) => k.startsWith(`guitarra-portuguesa-${de}`)),
            'o novo não toma conta enquanto a página acaba de abrir',
          );
          await swapped(p, de);
          await t.is(p, n, `abertura 1 depois de publicar: ainda a ${de}`);
        }
        const keys = await p.evaluate(() => caches.keys());
        const antigas = keys.filter((/** @type {string} */ k) => k === `guitarra-portuguesa-${de}` || k.startsWith(`guitarra-portuguesa-${de}-`));
        t.check(
          !antigas.length && keys.includes('outra-app-v1') && keys.some((/** @type {string} */ k) => k.startsWith(`guitarra-portuguesa-${ATUAL}-`)),
          `caches ${keys}`,
        );
        if (i === 2) {
          p.navs = 0;
          await t.reload(p);
        } else {
          await p.close();
          p = await t.page();
        }
        await t.is(p, 2, `abertura seguinte: ${ATUAL}`);
        await sleep(1000);
        t.check(p.navs === 1, `sem recargas a mais (${p.navs})`);
        await t.s.stop();
        await t.reload(p);
        await t.is(p, 2, 'e sem rede');
        await t.s.start();
      }),
    ),
  ),
];
await Promise.all(all);
console.log(`\n${oks} ok, ${fails} falhas`);
process.exit(fails ? 1 : 0);
