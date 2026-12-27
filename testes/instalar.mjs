// node testes/instalar.mjs [URL | pasta] : instalação pela janela do browser, nos três tamanhos (em paralelo).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { chrome, proxy, RAIZ, servidor, sleep, TAMANHOS, versao } from './comum.mjs';

/** @typedef {import('puppeteer-core').Page} Pagina */
/** @typedef {{ sizes: string, form_factor: string, real: string, width: number, height: number }} Captura */
/**
 * O que o teste guarda dentro da página.
 * @typedef {Window & typeof globalThis & { __prompts: number, __gesture: boolean, __screen: string, __real?: Event & { prompt: () => Promise<unknown> },
 *   __called?: number, __active?: boolean, __result?: string }} Marcas
 */

const alvo = process.argv[2] ?? RAIZ;
const remote = /^https?:/.test(alvo);
const shots = join(RAIZ, 'capturas', remote ? 'instalar-publico' : 'instalar');
mkdirSync(shots, { recursive: true });
const CACHE = `guitarra-portuguesa-${await versao(alvo)}-`;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
// O Chrome do teste é o do computador: para ser um telemóvel emula o user agent e os client hints.
const TELEMOVEL = {
  userAgent: ANDROID,
  userAgentMetadata: { mobile: true, platform: 'Android', platformVersion: '14', model: 'Pixel 8', architecture: '' },
};
let fails = 0;
let oks = 0;

// A app servida daqui, ou o site público através de um proxy; parar qualquer dos dois é ficar sem rede.
async function rede(port = 0) {
  if (!remote) {
    const local = await servidor(alvo, port);
    return { url: local.url, port: local.port, args: [], stop: local.stop };
  }
  const tunnel = await proxy(port);
  return { url: alvo, port: tunnel.port, args: [`--proxy-server=http://127.0.0.1:${tunnel.port}`], stop: tunnel.stop };
}

/** @param {number[]} size */
async function run([w, h]) {
  const check = (/** @type {unknown} */ ok, /** @type {string} */ msg) => {
    ok ? oks++ : fails++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${w} ${msg}`);
  };
  const net = await rede();
  const { url, port, args, stop } = net;
  const viewport = { width: w, height: h, isMobile: w < 1000, hasTouch: w < 1000 };
  const browser = await puppeteer.launch({ executablePath: chrome(), args });
  /** @type {string[]} */
  const errors = [];
  /**
   * @typedef {{ ua?: string | typeof TELEMOVEL | null, standalone?: boolean, semDados?: boolean,
   *   ecra?: import('puppeteer-core').Viewport }} Aparelho ua: null é o Chrome do computador, tal como é
   */
  // Cada página num contexto próprio. Os eventos verdadeiros do Chrome são travados: só contam os simulados.
  const open = async (/** @type {Aparelho} */ { ua = TELEMOVEL, standalone, semDados, ecra = viewport } = {}) => {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => ['error', 'warn'].includes(m.type()) && errors.push(m.text()));
    await page.setViewport(ecra);
    if (typeof ua === 'string') await page.setUserAgent({ userAgent: ua });
    else if (ua) await page.setUserAgent(ua);
    if (semDados) await page.evaluateOnNewDocument(() => Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined }));
    await page.evaluateOnNewDocument((standalone) => {
      /** @type {Marcas} */ (window).__prompts = 0;
      addEventListener('unhandledrejection', (e) => console.error('unhandledrejection', String(e.reason)));
      for (const t of ['beforeinstallprompt', 'appinstalled']) addEventListener(t, (e) => e.isTrusted && e.stopImmediatePropagation());
      // O Chrome headless não emula display-mode: simula-se a resposta de matchMedia.
      if (standalone) {
        const m = matchMedia.bind(window);
        window.matchMedia = (q) => (q === '(display-mode: standalone)' ? /** @type {MediaQueryList} */ ({ matches: true }) : m(q));
      }
    }, !!standalone);
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.evaluate(() => navigator.serviceWorker.ready);
    return page;
  };
  // Evento simulado. prompt() regista quantas vezes foi chamado, com que gesto e em que ecrã.
  const offer = (/** @type {Pagina} */ page, how = 'accepted') =>
    page.evaluate((/** @type {string} */ how) => {
      const e = /** @type {Event & { prompt: () => Promise<unknown> }} */ (new Event('beforeinstallprompt', { cancelable: true }));
      e.prompt = () => {
        /** @type {Marcas} */ (window).__prompts++;
        /** @type {Marcas} */ (window).__gesture = navigator.userActivation.isActive;
        /** @type {Marcas} */ (window).__screen = /** @type {HTMLElement} */ (document.getElementById('play')).hidden ? 'escolha' : 'prática';
        if (how === 'throws') throw new Error('não');
        if (how === 'rejects') return Promise.reject(new DOMException('não', 'NotAllowedError'));
        return Promise.resolve({ outcome: how });
      };
      dispatchEvent(e);
      return e.defaultPrevented;
    }, how);
  const prompts = (/** @type {Pagina} */ page) => page.evaluate(() => /** @type {Marcas} */ (window).__prompts);
  const playing = (/** @type {Pagina} */ page) => page.$eval('#play', (e) => !(/** @type {HTMLElement} */ (e).hidden));
  const mode = (/** @type {Pagina} */ page) => page.$eval('#exercises [aria-pressed="true"]', (e) => /** @type {HTMLElement} */ (e).dataset.value);
  // Dois fotogramas: a ação do botão e o que ela desencadeia já correram.
  const tap = async (/** @type {Pagina} */ page, /** @type {string} */ sel) => {
    await page.click(sel);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  // Espera pelo ecrã de escolha e por o historial ter recuado.
  const exit = async (/** @type {Pagina} */ page) => {
    await tap(page, '#exit');
    await page
      .waitForFunction(() => !(/** @type {HTMLElement} */ (document.getElementById('choose')).hidden) && !history.state?.play, { timeout: 5000 })
      .catch(() => {});
  };

  // Nada de instalação no site; "Começar" à largura toda.
  let page = await open();
  const dom = await page.evaluate(() => {
    const s = /** @type {HTMLElement} */ (document.getElementById('start')).getBoundingClientRect();
    const bar = /** @type {HTMLElement} */ (document.querySelector('.start-bar'));
    const style = getComputedStyle(bar);
    const room = bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return {
      extra: document.querySelectorAll('#install, #install-help, dialog').length,
      text: /instalar/i.test(document.body.textContent),
      full: Math.abs(s.width - Math.min(640, room)) < 1,
      onScreen: s.top >= 0 && s.bottom <= innerHeight,
      noScroll: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  check(!dom.extra && !dom.text, 'sem botão, sem diálogo, sem texto de instalar');
  check(dom.full && dom.onScreen && dom.noScroll, `"Começar" à largura toda e à vista ${JSON.stringify(dom)}`);
  await page.screenshot({ path: `${shots}/${w}x${h}-escolha.png` });
  // Manifest: descrição e capturas com o tamanho declarado e dentro dos limites do Chrome.
  const man = await page.evaluate(async () => {
    const m = await (await fetch('manifest.webmanifest')).json();
    const shots = await Promise.all(
      m.screenshots.map(async (/** @type {Captura} */ s) => {
        const img = new Image();
        img.src = /** @type {Captura & { src: string }} */ (s).src;
        await img.decode();
        return { ...s, real: `${img.naturalWidth}x${img.naturalHeight}`, width: img.naturalWidth, height: img.naturalHeight };
      }),
    );
    return { description: m.description, id: m.id, name: m.short_name, shots };
  });
  const fit = (/** @type {Captura} */ s) =>
    s.real === s.sizes &&
    Math.min(s.width, s.height) >= 320 &&
    Math.max(s.width, s.height) <= 3840 &&
    Math.max(s.width, s.height) / Math.min(s.width, s.height) <= 2.3;
  const ratios = (/** @type {string} */ f) =>
    new Set(man.shots.filter((/** @type {Captura} */ s) => s.form_factor === f).map((/** @type {Captura} */ s) => (s.width / s.height).toFixed(4))).size;
  check(
    man.shots.every(fit) && ratios('narrow') === 1 && man.shots.every((/** @type {Captura} */ s) => s.form_factor === 'narrow'),
    `capturas dentro dos limites ${man.shots.map((/** @type {Captura} */ s) => s.real)}`,
  );
  check(
    man.description?.length > 0 && man.description.length <= 324 && man.id === 'guitarra-portuguesa/' && man.name === 'Tríades',
    `descrição (${man.description?.length}), id e nome`,
  );
  await page.close();

  // Primeiro toque num separador: a ação mantém-se, uma só chamada, com gesto.
  page = await open();
  check(await offer(page), 'o evento é guardado (preventDefault)');
  check((await prompts(page)) === 0, 'não abre sozinho');
  await tap(page, '#exercises [data-value="ciclo"]');
  check(
    (await prompts(page)) === 1 && (await page.evaluate(() => /** @type {Marcas} */ (window).__gesture)) && (await mode(page)) === 'ciclo',
    'separador: muda de modo e chama prompt() no gesto',
  );
  await offer(page);
  await tap(page, '#exercises [data-value="livre"]');
  await tap(page, '#start');
  await exit(page);
  check((await prompts(page)) === 1, 'um evento novo não repete');
  await page.close();

  // Primeiro toque em Começar.
  page = await open();
  await offer(page);
  await tap(page, '#start');
  check(
    (await prompts(page)) === 1 && (await playing(page)) && (await page.evaluate(() => /** @type {Marcas} */ (window).__gesture)),
    'Começar: entra na prática e chama prompt()',
  );
  await exit(page);
  check((await prompts(page)) === 1 && !(await playing(page)), 'e Terminar sai, sem repetir');
  await page.close();

  // Outro botão da escolha.
  page = await open();
  await offer(page);
  await tap(page, '#p-types [data-value="maj7"]');
  check(
    (await prompts(page)) === 1 && (await page.$eval('#p-types [data-value="maj7"]', (e) => e.getAttribute('aria-pressed'))) === 'true',
    'botão de parâmetro: escolhe e chama prompt()',
  );
  await page.close();

  // Listas, "Definições" e caixas não chamam.
  page = await open();
  await offer(page);
  await page.click('#from');
  await page.keyboard.press('Escape');
  await page.select('#to', '15');
  await page.click('summary');
  await page.click('#tuning');
  await page.keyboard.press('Escape');
  await page.select('#tuning', 'coimbra');
  await tap(page, '#p-roots h2');
  check((await prompts(page)) === 0, 'listas, Definições e toques fora de botões: não chama');
  await tap(page, '#dots [data-value="intervalo"]');
  check((await prompts(page)) === 1, 'o botão seguinte chama');
  await page.close();

  // O evento chega a meio da prática.
  page = await open();
  await tap(page, '#start');
  await offer(page);
  for (const sel of ['#reveal', '#forward', '#prev', '#listen', '#card', '#board-scroll']) await tap(page, sel);
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  check((await prompts(page)) === 0 && (await playing(page)), 'Mostrar, Seguinte, Anterior, Ouvir, cartão e teclas: não chama');
  await page.screenshot({ path: `${shots}/${w}x${h}-pratica.png` });
  await exit(page);
  check(
    (await prompts(page)) === 1 && (await page.evaluate(() => /** @type {Marcas} */ (window).__screen)) === 'escolha' && !(await playing(page)),
    'abre em Terminar, já na escolha',
  );
  await page.close();

  // Recusar, rejeitar, rebentar.
  for (const how of ['dismissed', 'rejects', 'throws']) {
    page = await open();
    const before = errors.length;
    await offer(page, how);
    await tap(page, '#start');
    check(await playing(page), `${how}: a ação continua`);
    await offer(page, 'accepted');
    await exit(page);
    await tap(page, '#exercises [data-value="ciclo"]');
    check((await prompts(page)) === 1 && errors.length === before, `${how}: não repete e não há erros ${errors.slice(before)}`);
    await page.close();
  }

  // appinstalled e standalone.
  page = await open();
  await offer(page);
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await tap(page, '#exercises [data-value="ciclo"]');
  await offer(page);
  await tap(page, '#start');
  check((await prompts(page)) === 0, 'depois de appinstalled nunca chama');
  await page.close();
  page = await open({ standalone: true });
  check(await page.evaluate(() => matchMedia('(display-mode: standalone)').matches), 'standalone simulado ativo');
  await offer(page);
  await tap(page, '#start');
  await exit(page);
  check((await prompts(page)) === 0, 'em standalone nunca chama');
  await page.close();

  // iPhone: não há evento; nada muda.
  page = await open({ ua: IPHONE });
  const n = errors.length;
  await tap(page, '#exercises [data-value="ciclo"]');
  await tap(page, '#start');
  await tap(page, '#reveal');
  await exit(page);
  check(errors.length === n && !(await page.$('#install, dialog')), 'iPhone: sem erros, sem botão nem diálogo');
  await page.close();

  // Computador e telemóvel: conta o aparelho que o browser diz ser, não o ecrã.
  const computador = { width: w, height: h, isMobile: false, hasTouch: false };
  /** @type {[string, Aparelho, number][]} */
  const aparelhos = [
    ['telemóvel', {}, 1],
    ['computador', { ua: null, ecra: computador }, 0],
    ['computador com ecrã tátil', { ua: null, ecra: { ...computador, hasTouch: true } }, 0],
    ['computador com a janela estreita', { ua: null, ecra: { ...computador, width: 375, height: 812 } }, 0],
    ['sem userAgentData, user agent Android', { ua: ANDROID, semDados: true }, 1],
    ['sem userAgentData, computador', { ua: null, semDados: true }, 0],
    ['Android que se diz não móvel (tablet)', { ua: { ...TELEMOVEL, userAgentMetadata: { ...TELEMOVEL.userAgentMetadata, mobile: false } } }, 0],
  ];
  for (const [name, device, expected] of aparelhos) {
    page = await open(device);
    const prevented = await offer(page);
    await tap(page, '#exercises [data-value="ciclo"]');
    await tap(page, '#start');
    await exit(page);
    const calls = await prompts(page);
    check(prevented && calls === expected, `${name}: preventDefault ${prevented}, prompt() ${calls} vez(es)`);
    await page.close();
  }

  // Sem rede.
  const off = await open();
  await stop();
  await off.reload({ waitUntil: 'load' });
  await offer(off);
  await tap(off, '#start');
  check((await playing(off)) && (await prompts(off)) === 1, 'sem rede: funciona e chama prompt()');
  const cache = await off.evaluate(async () => ({
    keys: await caches.keys(),
    files: (await (await caches.open((await caches.keys())[0])).keys()).map((r) => r.url.split('/').pop()),
  }));
  check(
    cache.keys.length === 1 && cache.keys[0].startsWith(CACHE) && cache.files.includes('arranque.js') && !cache.files.some((f) => f?.startsWith('screenshot')),
    `cache ${CACHE} sem capturas: ${cache.files.length} ficheiros`,
  );
  check(!errors.length, `consola sem erros ${errors.join(' | ')}`);
  await browser.close();

  // Chrome verdadeiro, perfil normal (não anónimo), evento e prompt() verdadeiros.
  const again = await rede(port);
  const real = await puppeteer.launch({ executablePath: chrome(), args });
  const p = await real.newPage();
  /** @type {string[]} */
  const realErrors = [];
  p.on('pageerror', (e) => realErrors.push(String(e)));
  await p.setViewport(viewport);
  await p.setUserAgent(TELEMOVEL);
  await p.evaluateOnNewDocument(() =>
    addEventListener('beforeinstallprompt', (e) => {
      const marcas = /** @type {Marcas} */ (window);
      const event = /** @type {NonNullable<Marcas['__real']>} */ (e);
      marcas.__real = event;
      const native = event.prompt.bind(event);
      event.prompt = () => {
        marcas.__called = (marcas.__called || 0) + 1;
        marcas.__active = navigator.userActivation.isActive;
        const r = native();
        r.then(
          () => (marcas.__result = 'resolvido'),
          (/** @type {Error} */ err) => (marcas.__result = `${err.name}: ${err.message}`),
        );
        return r;
      };
    }),
  );
  await p.goto(url, { waitUntil: 'networkidle0' });
  await p.evaluate(() => navigator.serviceWorker.ready);
  const s = await p.createCDPSession();
  const { installabilityErrors } = await s.send('Page.getInstallabilityErrors');
  const manifest = await s.send('Page.getAppManifest');
  const id = await s.send('Page.getAppId');
  check(
    !installabilityErrors.length && !manifest.errors.length,
    `Chrome real: getInstallabilityErrors ${JSON.stringify(installabilityErrors)}, manifest ${JSON.stringify(manifest.errors)}`,
  );
  check(id.appId === url, `id do manifest = start_url (${id.appId})`);
  const fired = await p
    .waitForFunction(() => !!(/** @type {Marcas} */ (window).__real), { timeout: 30000 })
    .then(
      () => true,
      () => false,
    );
  check(fired, 'beforeinstallprompt verdadeiro');
  await sleep(6000); // espera fixa de propósito: a ativação dada pelos evaluate do teste expira: só o toque conta
  await p.click('#start');
  await sleep(3000);
  const got = await p.evaluate(() => ({
    called: /** @type {Marcas} */ (window).__called,
    result: /** @type {Marcas} */ (window).__result ?? 'pendente (janela aberta)',
    active: /** @type {Marcas} */ (window).__active,
    playing: !(/** @type {HTMLElement} */ (document.getElementById('play')).hidden),
  }));
  check(
    got.called === 1 && got.active && got.playing && !/Error/.test(got.result) && !realErrors.length,
    `prompt() verdadeiro a partir do toque: ${JSON.stringify(got)} ${realErrors}`,
  );
  await real.close();
  // O mesmo evento verdadeiro num computador: travado, e o toque não abre nada.
  const desktop = await puppeteer.launch({ executablePath: chrome(), args });
  const d = await desktop.newPage();
  await d.setViewport(computador);
  await d.evaluateOnNewDocument(() =>
    addEventListener('beforeinstallprompt', (e) => {
      const marcas = /** @type {Marcas} */ (window);
      const event = /** @type {NonNullable<Marcas['__real']>} */ (e);
      marcas.__real = event;
      event.prompt = () => {
        marcas.__called = (marcas.__called || 0) + 1;
        return Promise.resolve();
      };
    }),
  );
  await d.goto(url, { waitUntil: 'networkidle0' });
  await d.waitForFunction(() => !!(/** @type {Marcas} */ (window).__real), { timeout: 30000 }).catch(() => {});
  await d.click('#start');
  await d.click('#exit');
  const seen = await d.evaluate(() => ({
    fired: !!(/** @type {Marcas} */ (window).__real),
    prevented: /** @type {Marcas} */ (window).__real?.defaultPrevented,
    called: /** @type {Marcas} */ (window).__called ?? 0,
  }));
  check(seen.fired && seen.prevented && seen.called === 0, `computador, evento verdadeiro: travado e sem prompt() ${JSON.stringify(seen)}`);
  await desktop.close();
  // Controlo: sem toque o mesmo prompt() verdadeiro é recusado, logo a verificação acima distingue.
  const control = await puppeteer.launch({ executablePath: chrome(), args });
  const c = await control.newPage();
  await c.evaluateOnNewDocument(() =>
    addEventListener('beforeinstallprompt', (e) => {
      /** @type {Marcas} */ (window).__real = /** @type {NonNullable<Marcas['__real']>} */ (e);
    }),
  );
  await c.goto(url, { waitUntil: 'networkidle0' });
  // Por CDP com userGesture: false; o evaluate do Puppeteer contaria como toque.
  const cc = await c.createCDPSession();
  const bare = async (/** @type {string} */ expression) =>
    (await cc.send('Runtime.evaluate', { expression, userGesture: false, awaitPromise: true, returnByValue: true })).result.value;
  for (let i = 0; i < 60 && !(await bare('!!window.__real')); i++) await sleep(500);
  await sleep(6000); // sem toque recente
  const refused = await bare("Promise.race([window.__real.prompt().then(() => 'aceite', (e) => e.name), new Promise((r) => setTimeout(r, 3000, 'pendente'))])");
  check(refused === 'NotAllowedError', `controlo sem toque: ${refused}`);
  await control.close();
  await again.stop();
}

await Promise.all(TAMANHOS.map((size) => run(size.split('x').map(Number))));
console.log(`\n${oks} ok, ${fails} falhas`);
process.exit(fails ? 1 : 0);
