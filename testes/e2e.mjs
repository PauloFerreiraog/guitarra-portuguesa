// node testes/e2e.mjs LARGURAxALTURA [URL | pasta] : a app inteira num tamanho de ecrã.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { chrome, proxy, RAIZ, servidor, sleep } from './comum.mjs';

/** @typedef {'lisboa' | 'coimbra'} Afinacao */
/** @typedef {import('puppeteer-core').KeyInput} Tecla */
/** @typedef {Window & typeof globalThis & { __plucks: number, __osc: number, __locks: number }} Contadores o que o teste conta dentro da página */

const [sizeArg = '375x812', alvo = RAIZ] = process.argv.slice(2);
const [w, h] = sizeArg.split('x').map(Number);
const mobile = w < 1000;
const remote = /^https?:/.test(alvo);
const shots = join(RAIZ, 'capturas', remote ? 'e2e-publico' : 'e2e');
mkdirSync(shots, { recursive: true });
let fails = 0;
const check = (/** @type {unknown} */ ok, /** @type {string} */ msg) => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${w} ${msg}`);
};

// Localmente desliga-se o servidor; no site público desliga-se o proxy por onde o browser passa.
const local = remote ? null : await servidor(alvo);
const tunnel = remote ? await proxy() : null;
const URL_ = local ? local.url : alvo;
const stop = () => /** @type {NonNullable<typeof local | typeof tunnel>} */ (local ?? tunnel).stop();
const browser = await puppeteer.launch({
  executablePath: chrome(),
  args: ['--autoplay-policy=user-gesture-required', ...(tunnel ? [`--proxy-server=http://127.0.0.1:${tunnel.port}`] : [])],
});
const context = await browser.createBrowserContext();
const page = await context.newPage();
/** @type {string[]} */
const errors = [];
page.on('console', (m) => ['error', 'warn'].includes(m.type()) && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
page.on('requestfailed', (r) => errors.push(`failed ${r.url()}`));
page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
await page.evaluateOnNewDocument(() => {
  const w = /** @type {Contadores} */ (window);
  w.__plucks = 0;
  w.__osc = 0;
  w.__locks = 0;
  // A janela de instalação verdadeira bloqueia os toques: só o instalar.mjs a experimenta.
  addEventListener('beforeinstallprompt', (e) => e.isTrusted && e.stopImmediatePropagation());
  const os = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (t) {
    w.__osc++;
    return os.call(this, t);
  };
  const bs = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (t) {
    w.__plucks++;
    return bs.call(this, t);
  };
  if (navigator.wakeLock) {
    const r = navigator.wakeLock.request.bind(navigator.wakeLock);
    navigator.wakeLock.request = (t) => {
      w.__locks++;
      return r(t);
    };
  }
});
await page.goto(URL_, { waitUntil: 'networkidle0' });
await page.evaluate(() => navigator.serviceWorker.ready);
{
  const cdp = await page.createCDPSession();
  const e = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.filter((x) => x.errorId !== 'in-incognito');
  const m = await cdp.send('Page.getAppManifest');
  check(!e.length && !m.errors.length, `instalável ${JSON.stringify(e)}${JSON.stringify(m.errors)}`);
}

const text = (/** @type {string} */ id) => page.$eval(`#${id}`, (e) => e.textContent);
const value = (/** @type {string} */ id) => page.$eval(`#${id}`, (e) => /** @type {HTMLSelectElement} */ (e).value);
const disabled = (/** @type {string} */ id) => page.$eval(`#${id}`, (e) => /** @type {HTMLButtonElement} */ (e).disabled);
const visible = (/** @type {string} */ id) => page.$eval(`#${id}`, (e) => e.checkVisibility());
const dots = () => page.$$eval('#board-wrap .dot', (d) => d.length);
const label = () => page.$eval('#board', (e) => String(e.getAttribute('aria-label')));

// Depois de cada toque ou escolha: nada se sobrepõe, nada corta a escala e nenhuma marca é cortada.
let states = 0;
const broken = new Set();
const guard = async (/** @type {string} */ after) => {
  states++;
  const found = await page.evaluate(() => {
    const box = (/** @type {string} */ sel) => {
      const e = document.querySelector(sel);
      if (!e?.checkVisibility()) return null;
      const r = e.getBoundingClientRect();
      return r.width && r.height ? r : null;
    };
    const hit = (/** @type {DOMRect | null} */ a, /** @type {DOMRect | null} */ b) =>
      a && b && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const out = [];
    const wrap = box('#board-wrap');
    for (const sel of ['#card', '#chord', '#detail', '#next', '.nav']) if (hit(box(sel), wrap)) out.push(`${sel} sobre a escala`);
    for (const [a, b] of [
      ['.choose-body', '.start-bar'],
      ['#card', '.nav'],
      ['#chord', '#detail'],
      ['#detail', '#next'],
    ])
      if (hit(box(a), box(b))) out.push(`${a} sobre ${b}`);
    for (const sel of ['#exercises', '#start', '#exit', '#forward', '#chord', '#detail']) {
      const r = box(sel);
      if (r && (r.left < -0.5 || r.right > innerWidth + 0.5)) out.push(`${sel} fora na largura`);
    }
    for (const sel of ['#start', '#exit', '#forward', '#prev', '#reveal']) {
      const r = box(sel);
      if (r && (r.top < 0 || r.bottom > innerHeight + 0.5)) out.push(`${sel} fora do ecrã`);
    }
    if (wrap) {
      const main = /** @type {HTMLElement} */ (document.querySelector('main')).getBoundingClientRect();
      if (wrap.bottom > Math.min(main.bottom, innerHeight) + 1 || wrap.top < main.top - 1) out.push('escala cortada');
      const top = wrap.top,
        bottom = top + /** @type {HTMLElement} */ (document.getElementById('board-scroll')).clientHeight;
      for (const d of document.querySelectorAll('#board-wrap .dot > :first-child')) {
        const r = /** @type {SVGGraphicsElement} */ (d).getBBox(),
          svg = /** @type {SVGSVGElement} */ (/** @type {SVGElement} */ (d).ownerSVGElement),
          y = svg.getBoundingClientRect().top;
        if (y + r.y - 1 < top + 1 || y + r.y + r.height + 1 > bottom - 1) out.push('marca na borda');
        if (r.x < 0 || r.x + r.width > Number(svg.getAttribute('width'))) out.push('marca cortada na largura');
      }
    }
    return out;
  });
  for (const f of found) broken.add(`${f} (depois de ${after})`);
};
// Esperas por condição; as esperas fixas que restam servem para provar que algo NÃO acontece.
const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// A escala parou de deslizar (10 fotogramas na mesma posição).
const still = () =>
  page.evaluate(
    () =>
      new Promise((/** @type {(value?: unknown) => void} */ done) => {
        const board = /** @type {HTMLElement} */ (document.getElementById('board-scroll'));
        let last = -1;
        let same = 0;
        const step = () => {
          same = board.scrollLeft === last ? same + 1 : 0;
          last = board.scrollLeft;
          if (same < 10) requestAnimationFrame(step);
          else done();
        };
        step();
      }),
  );
// Espera que um dos dois ecrãs fique à vista e, ao sair, que o historial tenha recuado.
const until = (/** @type {string} */ screen) =>
  page
    .waitForFunction(
      (screen) => !(/** @type {HTMLElement} */ (document.getElementById(screen)).hidden) && (screen === 'play' || !history.state?.play),
      { timeout: 5000 },
      screen,
    )
    .catch(() => {});
const click = async (/** @type {string} */ sel) => {
  await page.click(sel);
  await settle();
  await guard(sel);
};
const select = async (/** @type {string} */ sel, /** @type {string | number} */ v) => {
  await page.select(sel, String(v));
  await settle();
  await guard(`${sel}=${v}`);
};
const key = async (/** @type {Tecla} */ k) => {
  await page.keyboard.press(k);
  await settle();
  await guard(k);
};
const noScroll = async (/** @type {string} */ where) => {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  check(sw <= iw, `${where}: sem deslize horizontal (${sw}<=${iw})`);
};
const shot = async (/** @type {string} */ name) => {
  await still();
  await page.screenshot({ path: `${shots}/${w}-${name}.png` });
};
const shapeVisible = () =>
  page.evaluate(() => {
    const s = /** @type {HTMLElement} */ (document.getElementById('board-scroll')).getBoundingClientRect();
    return [...document.querySelectorAll('#board .dot')].every((c) => {
      const r = c.getBoundingClientRect();
      return r.left >= s.left - 2 && r.right <= s.right + 2 && r.top >= s.top - 2 && r.bottom <= s.bottom + 2;
    });
  });
const inChoose = () =>
  page.evaluate(
    () => !(/** @type {HTMLElement} */ (document.getElementById('choose')).hidden) && /** @type {HTMLElement} */ (document.getElementById('play')).hidden,
  );
const inPlay = () =>
  page.evaluate(
    () => /** @type {HTMLElement} */ (document.getElementById('choose')).hidden && !(/** @type {HTMLElement} */ (document.getElementById('play')).hidden),
  );
const focused = () => page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).id);
const start = () => click('#start');
const exit = async () => {
  await click('#exit');
  await until('choose');
};
const pick = (/** @type {string} */ ex) => click(`#exercises [data-value="${ex}"]`);
const pressed = () => page.$$eval('#choose [aria-pressed="true"]', (b) => b.map((e) => /** @type {HTMLElement} */ (e).dataset.value).join());
const values = () => page.$$eval('#choose select, #choose input', (e) => e.map((x) => (x.type === 'checkbox' ? x.checked : x.value)).join());
const small = () =>
  page.$$eval('button, select, summary, .check', (els) =>
    els
      .filter((e) => e.checkVisibility() && (e.getBoundingClientRect().height < 43.9 || e.getBoundingClientRect().width < 43.9))
      .map((e) => e.id || e.textContent),
  );
const startOnScreen = () =>
  page.evaluate(() => {
    const r = /** @type {HTMLElement} */ (document.getElementById('start')).getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id === 'start';
  });
const card = async () => `${await text('chord')} | ${await text('detail')}`;
// O desenho atual, revelado: "3-3-5".
const shape = async () => {
  if (await visible('reveal')) await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('reveal')).click());
  return (await label())
    .split('; ')
    .map((x) => x.split('trasto ')[1])
    .join('-');
};
// Percorre n passos a partir do atual, revelando cada um.
const walk = async (/** @type {number} */ n) => {
  const list = [];
  for (let i = 0; i < n; i++) {
    list.push(await shape());
    await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('forward')).click());
  }
  return list;
};
const within = (/** @type {string[]} */ list, /** @type {number} */ from, /** @type {number} */ to) =>
  list.every((/** @type {string} */ s) => s === '' || s.split('-').every((/** @type {string} */ f) => +f >= from && +f <= to));
const numbers = () => page.$$eval('#board .number', (t) => t.map((e) => +e.textContent));
const setZone = async (/** @type {number} */ from, /** @type {number} */ to) => {
  await select('#from', String(from));
  await select('#to', String(to));
};
const noticeText = async () => ((await visible('notice')) ? `${await text('notice-text')} [${await text('notice-fix')}]` : 'sem aviso');

// Ao abrir: escolher, com A por defeito, zona 0 a 12, sem modo Ver.
check((await inChoose()) && (await startOnScreen()) && !(await disabled('start')), 'abre em Escolher com "Começar" à vista');
const mode = () => page.$eval('#exercises [aria-pressed="true"]', (e) => /** @type {HTMLElement} */ (e).dataset.value);
check((await mode()) === 'livre', `por defeito treino livre: ${await mode()}`);
const tabs = await page.$$eval('#exercises button', (b) => b.map((e) => e.textContent).join());
check(tabs === 'Treino livre,Ciclo de quintas,Notas,Acordes', `separadores: ${tabs}`);
const old = await page.evaluate(() => ({
  el: document.querySelectorAll('#zone-field, #zone-up, #zone-down, [data-only], [data-value="A"], [data-value="B"], [data-value="C"], [data-value="D"]')
    .length,
  text: (document.body.textContent.match(/Aleatório|Pela escala|Pelas cordas|Zona \d/g) || []).join(),
}));
check(!old.el && !old.text, `sem controlos nem texto dos modos antigos ${JSON.stringify(old)}`);
check((await value('from')) === '0' && (await value('to')) === '12', `zona por defeito ${await value('from')} a ${await value('to')}`);
const words = await page.evaluate(() => ({
  el: !!document.querySelector('#practice, [data-value="ver"], [data-value="adivinhar"]'),
  text: /\bVer\b|Adivinhar/.test(document.body.textContent),
}));
check(!words.el && !words.text, 'a escolha Ver/Adivinhar já não existe');
await noScroll('escolher');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('Space');
await page.keyboard.press('Escape');
check(await inChoose(), 'setas, espaço e Escape não fazem nada em Escolher');
await start();
check((await inPlay()) && (await dots()) === 0 && (await focused()) === 'card', `um toque começa, escondido, foco em "${await focused()}"`);
check(/A praticar/.test(await text('announce')), `anúncio: ${await text('announce')}`);
const extra = await page.$$eval('select, #exercises, #random, #start, .notice', (els) =>
  els.filter((e) => e.checkVisibility()).map((e) => e.id || e.className),
);
check(!extra.length, `a praticar sem opções à vista ${extra}`);
const apart = () =>
  page.evaluate(() => {
    const a = /** @type {HTMLElement} */ (document.getElementById('exit')).getBoundingClientRect(),
      b = /** @type {HTMLElement} */ (document.getElementById('forward')).getBoundingClientRect();
    return Math.round(b.left - a.right);
  });
const gapHidden = await apart();
await click('#reveal');
const gapShown = await apart();
check(gapHidden >= 150 && gapShown >= 100, `"Terminar" longe do "Seguinte": ${gapHidden} px escondido, ${gapShown} px mostrado`);
const board = await page.$eval('#board-wrap', (e) => e.getBoundingClientRect().height);
console.log(`     ${w} altura da escala: ${Math.round(board)} px (${Math.round((100 * board) / h)}% do ecrã)`);
await exit();
check((await inChoose()) && (await focused()) === 'start', 'Terminar volta a Escolher, foco em "Começar"');

for (const ex of ['livre', 'ciclo']) {
  await pick(ex);
  await page.hover(`#exercises [data-value="${ex}"]`);
  check(
    (await page.$eval(`#exercises [data-value="${ex}"]`, (e) => getComputedStyle(e).backgroundColor)) ===
      (w < 520 ? 'rgb(223, 240, 216)' : 'rgb(255, 255, 255)'),
    `${ex} separador escolhido mantém o fundo com o rato por cima`,
  );
  check((await value('to')) === '12' && (await visible('from')) && (await visible('to')), `${ex} "Do trasto" e "Ao trasto" à vista, até 12`);
  await shot(`escolher-${ex}`);
  check((await small()).length === 0 && (await startOnScreen()), `${ex} escolher: alvos >= 44 px e "Começar" à vista ${await small()}`);
  await noScroll(`${ex} escolher`);
  const before = [await pressed(), await values()];
  await start();
  const first = await card();
  check((await inPlay()) && (await dots()) === 0 && /cordas/.test(first), `${ex} começa escondido, com nome, inversão e cordas: ${first}`);
  check((await label()) === 'Desenho escondido', `${ex} escondido também para leitores de ecrã`);
  check((await small()).length === 0, `${ex} a praticar: alvos >= 44 px ${await small()}`);
  await noScroll(`${ex} escondido`);
  await shot(`${ex}-escondido`);
  await click('#reveal');
  check((await dots()) >= 3 && !(await visible('reveal')), `${ex} Mostrar`);
  await still();
  check(await shapeVisible(), `${ex} desenho visível sem deslizar à mão`);
  await noScroll(`${ex} mostrado`);
  await shot(`${ex}-mostrado`);
  const top = Math.max(...(await numbers()));
  check(top === 12, `${ex} a escala acaba no 12 (último número ${top})`);
  await click('#forward');
  check((await dots()) === 0, `${ex} seguinte esconde`);
  await sleep(700); // negativa: um deslize atrasado ainda teria tempo de aparecer
  check((await page.$eval('#board-scroll', (e) => e.scrollLeft)) === 0, `${ex} a escala não denuncia a posição`);
  await key('Space');
  check((await dots()) >= 3, `${ex} barra de espaço`);
  await key('ArrowLeft');
  check((await dots()) === 0 && (await card()) === first, `${ex} seta esquerda recua, escondido`);
  await key('ArrowRight');
  const second = await card();
  await click('#forward');
  check((await dots()) === 0 && (await card()) !== second, `${ex} avança sem mostrar`);
  await click('#prev');
  check((await dots()) === 0 && (await card()) === second, `${ex} recua sem mostrar`);
  await exit();
  check((await inChoose()) && JSON.stringify([await pressed(), await values()]) === JSON.stringify(before), `${ex} terminar mantém as escolhas`);
  await start();
  check((await dots()) === 0 && (ex === 'livre' ? await disabled('prev') : (await card()) === first), `${ex} volta a começar do início`);
  const found = await walk(40);
  check(within(found, 0, 12), `${ex} 40 desenhos, todos entre 0 e 12`);
  await exit();
}

// ---------- Sessão por defeito, sem escolher nada ----------
await pick('livre');
await start();
const seen30 = [];
for (let i = 0; i < 30; i++) {
  seen30.push([await text('chord'), await shape()]);
  await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('forward')).click());
}
const chords = new Set(seen30.map((x) => x[0])).size;
check(
  chords >= 10 &&
    seen30.every((x) => x[1]) &&
    within(
      seen30.map((x) => x[1]),
      0,
      12,
    ),
  `Começar sem escolher nada: ${chords} acordes diferentes em 30, todos com desenho até ao 12`,
);
await exit();

// ---------- Ciclo: quintas pelos 12 tons ----------
await pick('ciclo');
check((await value('direction')) === '7' && (await value('root')) === '0', 'ciclo: quintas por defeito, a partir de Dó');
const round = async () => {
  const list = [];
  for (let i = 0; i < 13; i++) {
    list.push((await text('chord')).replace(' maior', ''));
    await click('#forward');
  }
  return list.join(' ');
};
await start();
const fifths = await round();
check(fifths === 'Dó Sol Ré Lá Mi Si Fá♯ Ré♭ Lá♭ Mi♭ Si♭ Fá Dó', `quintas: ${fifths}`);
await exit();
await select('#direction', '5');
await start();
const fourths = await round();
check(fourths === 'Dó Fá Si♭ Mi♭ Lá♭ Ré♭ Fá♯ Si Mi Lá Ré Sol Dó', `quartas continuam: ${fourths}`);
await exit();
await select('#direction', '7');

// ---------- Zona da escala ----------
await start();
check(within(await walk(12), 0, 12), 'ciclo até ao 12: os 12 tons dentro da zona');
await exit();
await setZone(0, 22);
await start();
await walk(1);
check(Math.max(...(await numbers())) === 21, 'até ao 22: escala completa');
await exit();
await setZone(5, 12);
for (const ex of ['livre', 'ciclo']) {
  await pick(ex);
  check((await value('from')) === '5' && (await value('to')) === '12', `${ex} usa a mesma zona 5 a 12`);
  await start();
  check(within(await walk(24), 5, 12), `${ex} respeita 5 a 12`);
  await exit();
}
await start();
const c1 = await walk(1);
check(c1[0] === '8-7-8', `ciclo (mais próxima) começa na posição mais grave dentro da zona: ${c1}`);
await exit();
await select('#cmode', 'fixa');
await select('#cinv', '0');
await start();
check((await walk(1))[0] === '8-7-8', 'ciclo (fixa) começa dentro da zona');
check(within(await walk(12), 5, 12), 'ciclo (fixa) respeita 5 a 12');
await exit();
await select('#cmode', 'proxima');
await select('#from', '22');
check((await value('to')) === '22', '"Do trasto" acima do fim arrasta "Ao trasto"');
await select('#to', '3');
check((await value('from')) === '3', '"Ao trasto" abaixo do início arrasta "Do trasto"');
await setZone(0, 12);

// Zona sem desenhos: o aviso diz a causa e o botão alarga.
await pick('ciclo');
await setZone(10, 10);
const none10 = await noticeText();
check(/trastos 10 e 10/.test(none10) && /toda a escala/.test(none10) && (await disabled('start')), `ciclo zona vazia: ${none10}`);
await shot('escolher-ciclo-zona-vazia');
await noScroll('zona vazia');
await click('#notice-fix');
check(!(await visible('notice')) && !(await disabled('start')) && (await value('to')) === '22', 'ciclo o botão alarga a zona');
await setZone(0, 12);
// Zona que só tira alguns tons do ciclo.
await pick('ciclo');
await setZone(3, 5);
const partial = await noticeText();
check(/dos 12 tons/.test(partial) && /trastos 3 e 5/.test(partial) && !(await disabled('start')), `ciclo com falhas pela zona: ${partial}`);
await shot('escolher-ciclo-zona-falhas');
await click('#notice-fix');
check(!(await visible('notice')), 'ciclo o botão resolve as falhas');
await setZone(0, 12);

// Voltar, avançar, Escape, recarregar.
await start();
await page.goBack();
await until('choose');
check((await inChoose()) && page.url() === URL_, 'voltar do browser sai para Escolher');
await page.goForward();
await until('play');
check((await inPlay()) && (await dots()) === 0, 'avançar volta a praticar');
await page.keyboard.press('Escape');
await until('choose');
check((await inChoose()) && page.url() === URL_, 'Escape sai');
await start();
await page.evaluate(() => {
  const b = /** @type {HTMLElement} */ (document.getElementById('exit'));
  b.click();
  b.click();
});
await until('choose');
await sleep(200); // negativa: um segundo recuo teria tempo de chegar

check((await inChoose()) && page.url() === URL_, 'toque duplo em Terminar não sai da app');
await select('#to', '22');
await start();
await click('#forward');
await page.reload({ waitUntil: 'networkidle0' });
check((await inChoose()) && (await page.evaluate(() => history.state)) === null, 'recarregar abre em Escolher');
check((await value('to')) === '12', 'recarregar repõe o trasto 12');
await start();
await page.goBack();
await until('choose');
check((await inChoose()) && page.url() === URL_, 'depois de recarregar, começar e voltar continua a funcionar');

// Deslizar no cartão, Ouvir, Intervalos.
await pick('ciclo');
await start();
if (mobile) {
  const box = /** @type {import('puppeteer-core').BoundingBox} */ (await (await page.$('#card'))?.boundingBox());
  const swipe = async (/** @type {number} */ dx) => {
    const _t = await page.touchscreen.touchStart(box.x + box.width / 2, box.y + 20);
    await page.touchscreen.touchMove(box.x + box.width / 2 + dx, box.y + 22);
    await page.touchscreen.touchEnd();
    await settle();
  };
  const c = await card();
  await swipe(-120);
  const c2 = await card();
  await swipe(120);
  check(c2 !== c && (await card()) === c, `deslizar no acorde avança e recua`);
}
await page.evaluate(() => {
  /** @type {Contadores} */ (window).__plucks = 0;
});
await click('#listen');
check(
  (await page.evaluate(() => /** @type {Contadores} */ (window).__plucks)) === 6 && (await dots()) === 0,
  'ouvir escondido: 3 ordens x 2 cordas, sem mostrar',
);
await exit();
await click('summary');
check((await small()).length === 0, `Definições: alvos >= 44 px ${await small()}`);
await shot('escolher-definicoes');
await noScroll('definições');
await click('#dots [data-value="intervalo"]');
await start();
await click('#reveal');
check(
  (await page.$$eval('#board-wrap .dot text', (t) =>
    t
      .map((e) => e.textContent)
      .sort()
      .join(),
  )) === '1,3,5',
  'Intervalos',
);
await exit();
await click('#dots [data-value="nota"]');
check(await page.evaluate(() => !(/** @type {Contadores} */ (window).__osc) && !(/** @type {Contadores} */ (window).__locks)), 'sem cliques nem Wake Lock');

// ---------- Treino livre ----------
await pick('livre');
await setZone(0, 22);
const state = async () => {
  await shape();
  return `${await card()} | ${await label()}`;
};
await start();
check(await disabled('prev'), 'treino livre início: anterior desativado');
const seen = [await state()],
  promised = [];
for (let i = 0; i < 15; i++) {
  promised.push(await text('next'));
  await click('#forward');
  seen.push(await state());
}
check(
  promised.every((p, i) => p.includes(seen[i + 1].split(' | ')[0])),
  'treino livre "A seguir" diz o que vem',
);
check(
  seen.every((s, i) => !i || s.split(' | ')[0] !== seen[i - 1].split(' | ')[0]),
  'treino livre não repete o acorde seguido',
);
let back = true;
for (let i = 14; i >= 0; i--) {
  await click('#prev');
  back &&= (await state()) === seen[i];
}
check(back && (await disabled('prev')), 'treino livre anterior volta pelos mesmos e pára no primeiro');
let same = true;
for (let i = 1; i <= 15; i++) {
  await click('#forward');
  same &&= (await state()) === seen[i];
}
check(same, 'treino livre avançar outra vez dá os mesmos');
await exit();
await setZone(0, 12);

const press = (/** @type {string} */ p, /** @type {string | number} */ v) => click(`#p-${p} [data-value="${v}"]`);
const none = (/** @type {string} */ p) => click(`#p-${p} [data-all="nao"]`);
const all = (/** @type {string} */ p) => click(`#p-${p} [data-all="sim"]`);
await press('types', 'maj7');
check((await value('limit3')) === '4' && (await value('limit4')) === '4', 'treino livre limites 4 e 4');
const spans = await page.$$eval('#limit, #limit3, #limit4', (l) =>
  l.map((s) => [.../** @type {HTMLSelectElement} */ (s).options].map((o) => o.textContent).join()),
);
check(
  spans.every((s) => s === '3 trastos,4 trastos,5 trastos (esticado)'),
  `aberturas 3, 4 e 5 (esticado): ${spans[0]}`,
);
await none('types');
await press('types', 'maj7');
await start();
let ok = true;
for (let i = 0; i < 6; i++) {
  await shape();
  ok &&= (await dots()) === 4;
  await key('ArrowRight');
}
check(ok, 'treino livre só tétrades: 4 marcas');
await exit();
await none('types');
await press('types', 'maj');
/** @type {[string, () => Promise<unknown>][]} */
const causes = [
  ['tons', () => none('roots')],
  ['tipos', () => none('types')],
  ['grupos', () => none('groups')],
  ['inversões', () => none('inversions')],
  ['zona', () => setZone(10, 10)],
  [
    'limite',
    async () => {
      await none('types');
      await press('types', 'maj7');
      await none('roots');
      await press('roots', '1');
      await none('groups');
      await press('groups', '4321');
      await select('#limit4', '3');
      await setZone(1, 9);
    },
  ],
];
for (const [name, make] of causes) {
  await make();
  const msg = await noticeText();
  if (name === 'zona') {
    await shot('escolher-livre-zona-vazia');
    await noScroll('treino livre vazio');
  }
  check((await visible('notice')) && (await disabled('start')), `treino livre 0 desenhos (${name}): ${msg}`);
  await click('#notice-fix');
  check(!(await visible('notice')) && !(await disabled('start')), `treino livre 0 desenhos (${name}) resolvido`);
  for (const p of ['roots', 'groups', 'inversions']) await all(p);
  await none('types');
  await press('types', 'maj');
  await setZone(0, 12);
  await select('#limit3', '4');
  await select('#limit4', '4');
}
// 1 desenho
await none('roots');
await press('roots', '0');
await none('groups');
await press('groups', '321');
await none('inversions');
await press('inversions', '2');
await setZone(0, 5);
await start();
check(
  (await dots()) === 0 && (await disabled('forward')) && (await disabled('prev')) && !(await text('next')),
  'treino livre 1 só desenho: escondido, não avança nem recua',
);
await key('ArrowRight');
await click('#reveal');
check((await dots()) === 3 && (await shape()) === '3-3-5', 'treino livre 1 desenho: Mostrar');
await exit();
await all('roots');
await all('groups');
await all('inversions');
await setZone(0, 12);

// Um só tom, um só tipo de acorde ou um só grupo de cordas.
/** @type {[string, () => Promise<unknown>, (cards: string[]) => boolean][]} */
const only = [
  [
    'um tom',
    async () => {
      await none('roots');
      await press('roots', '7');
    },
    (/** @type {string[]} */ c) => c.every((/** @type {string} */ x) => x.startsWith('Sol ')) && new Set(c).size > 1,
  ],
  [
    'um acorde',
    async () => {
      await none('types');
      await press('types', 'min');
    },
    (/** @type {string[]} */ c) =>
      c.every((/** @type {string} */ x) => x.includes(' menor |')) && new Set(c.map((/** @type {string} */ x) => x.split(' |')[0])).size > 5,
  ],
  [
    'um grupo',
    async () => {
      await none('groups');
      await press('groups', '432');
    },
    (/** @type {string[]} */ c) =>
      c.every((/** @type {string} */ x) => x.includes('cordas 4\u20113\u20112')) && new Set(c.map((/** @type {string} */ x) => x.split(' |')[0])).size > 5,
  ],
];
await none('types');
await press('types', 'maj');
await press('types', 'min');
for (const [name, make, ok] of only) {
  await make();
  check(!(await visible('notice')) && !(await disabled('start')), `treino livre só ${name}: sem aviso`);
  await start();
  const cards = [];
  for (let i = 0; i < 20; i++) {
    cards.push(await card());
    await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('forward')).click());
  }
  check(ok(cards), `treino livre só ${name}: ${[...new Set(cards)].slice(0, 3).join(' / ')}`);
  await exit();
  await all('roots');
  await all('groups');
  await none('types');
  await press('types', 'maj');
  await press('types', 'min');
}

// Sem inversões no ciclo.
for (const ex of ['ciclo']) {
  await pick(ex);
  for (const b of await page.$$('#inversions input')) await b.click();
  await settle();
  await guard('sem inversões');
  check((await visible('notice')) && (await disabled('start')), `${ex} sem inversões: ${await noticeText()}`);
  await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('start')).click());
  check(await inChoose(), `${ex} vazio não começa`);
  if (ex === 'ciclo') {
    await shot('escolher-ciclo-sem-inversoes');
    await noScroll('vazio');
  }
  await click('#notice-fix');
  check(!(await visible('notice')) && !(await disabled('start')), `${ex} botão do aviso repõe`);
}
// Abertura que não chega.
await pick('ciclo');
await select('#type', 'maj7');
await select('#limit', '3');
for (const i of [1, 2, 3]) await click(`#inversions input[value="${i}"]`);
const narrow = await noticeText();
check((await visible('notice')) && /abertura/.test(narrow), `limite sem desenhos: ${narrow}`);
await click('#notice-fix');
check(!(await visible('notice')), 'o botão resolve');
await start();
await click('#reveal');
check((await dots()) === 4, 'depois do botão há desenho de 4 notas');
await exit();
// C com tons sem desenho por causa da abertura.
await setZone(0, 12);
await pick('ciclo');
await select('#type', 'maj');
await select('#type', 'maj7');
await click('#inversions input[value="1"]');
await click('#inversions input[value="2"]');
await click('#inversions input[value="3"]');
await select('#limit', '5');
check(!(await visible('notice')), `ciclo tétrades com 5 e todas as inversões: ${await noticeText()}`);
await select('#cmode', 'fixa');
await select('#cinv', '1');
await select('#limit', '4');
const gaps = await noticeText();
check(
  /dos 12 tons/.test(gaps) && /abertura de 4/.test(gaps) && /Aumentar o limite/.test(gaps) && !(await disabled('start')),
  `ciclo com falhas avisa e deixa começar: ${gaps}`,
);
await shot('escolher-ciclo-falhas');
await noScroll('C falhas');
await start();
for (let i = 0; i < 12 && (await text('detail')) !== 'Sem desenho nesta abertura'; i++) await click('#forward');
check(
  (await text('detail')) === 'Sem desenho nesta abertura' && (await disabled('listen')) && !(await visible('reveal')),
  `ciclo tom sem desenho: ${await text('chord')}`,
);
await shot('ciclo-sem-desenho');
await exit();
await click('#notice-fix');
check(
  !(await visible('notice')) && (await value('limit')) === '5',
  `ciclo o botão resolve as falhas (limite ${await value('limit')}, até ${await value('to')})`,
);
// Inversão fixa que nem com 5 chega: o botão passa para a mais próxima.
await setZone(0, 12);
await select('#group', '1');
const stuck = await noticeText();
check(/Usar a inversão mais próxima/.test(stuck), `ciclo inversão fixa sem solução a 5: ${stuck}`);
await click('#notice-fix');
check(!(await visible('notice')) && (await value('cmode')) === 'proxima', 'o botão passa para a mais próxima');
await select('#type', 'maj7');
await select('#group', '2');
await select('#type', 'maj');
await select('#limit', '4');
await setZone(0, 12);
if (!(await visible('tuning'))) await click('summary');
await select('#tuning', 'coimbra');
await select('#names', 'letras');
await start();
await exit();
check((await value('tuning')) === 'coimbra' && (await value('names')) === 'letras', 'afinação e nomes mantidos');
await select('#tuning', 'lisboa');
await select('#names', 'solfejo');

const fonts = await page.evaluate(() => [
  ...new Set(
    [...document.querySelectorAll('body, body *')].filter((e) => !e.closest('head, script, input')).map((e) => getComputedStyle(e).fontFamily.split(',')[0]),
  ),
]);
check(fonts.length === 1, `uma só família: ${fonts}`);
await pick('livre');
await all('types');
await start();
for (let i = 0; i < 25; i++) {
  await click('#reveal');
  await click('#forward');
}
await exit();
await none('types');
await press('types', 'maj');
await pick('ciclo');
check(!broken.size, `sem sobreposições nem marcas cortadas em ${states} estados ${[...broken].slice(0, 6).join(' | ')}`);
check(!errors.length, `consola sem erros ${errors.join(' | ')}`);

// ---------- Notas e Acordes ----------
const OPEN = { lisboa: [71, 69, 64, 59, 57, 50], coimbra: [69, 67, 62, 57, 55, 48] };
const SOL = ['Dó', 'Dó♯/Ré♭', 'Ré', 'Ré♯/Mi♭', 'Mi', 'Fá', 'Fá♯/Sol♭', 'Sol', 'Sol♯/Lá♭', 'Lá', 'Lá♯/Si♭', 'Si'];
const LET = ['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'];
const pitch = (/** @type {Afinacao} */ tuning, /** @type {string} */ cell) => {
  const [s, f] = cell.split(':').map(Number);
  return (OPEN[tuning][s - 1] + f) % 12;
};
const asked = async () => /** @type {RegExpMatchArray} */ ((await label()).match(/\d+/g)).join(':');
const answer = (/** @type {string} */ field, /** @type {string | number} */ v) => click(`#answers [data-field="${field}"][data-value="${v}"]`);
const classes = (/** @type {string} */ field, /** @type {string | number} */ v) =>
  page.$eval(`#answers [data-field="${field}"][data-value="${v}"]`, (b) => b.className);
// Tudo o que se vê ou se lê na prática, menos os botões de resposta.
const exposed = () =>
  page.evaluate(() => {
    const play = /** @type {HTMLElement} */ (document.getElementById('play'));
    const seen = [...play.querySelectorAll('#card p, #board-wrap text, #announce')].filter((e) => e.checkVisibility()).map((e) => e.textContent);
    const aria = [...play.querySelectorAll('[aria-label], [title]')]
      .filter((e) => !e.closest('#answers'))
      .map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('title')}`);
    return {
      text: [...seen, /** @type {HTMLElement} */ (document.getElementById('announce')).textContent],
      aria,
      titles: play.querySelectorAll('title, desc').length,
    };
  });
const hasNote = (/** @type {string} */ x) => /(^|[^\p{L}])(Dó|Ré|Mi|Fá|Sol|Lá|Si)(?![\p{L}])/u.test(x);
const neutral = () =>
  page.$$eval('#board-wrap .dot', (d) =>
    d.every((g) => g.classList.contains('blank') && g.children.length === 1 && g.firstElementChild?.tagName === 'circle' && !g.textContent),
  );
const fits = async (/** @type {string} */ where) => {
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll('#play button')]
      .filter((b) => b.checkVisibility())
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return (
          r.width < 43.9 || r.height < 43.9 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5 || r.top < 0 || b.scrollWidth > b.clientWidth + 1
        );
      })
      .map((b) => b.textContent || b.id),
  );
  const scroll = await page.evaluate(() =>
    ['answers', 'card']
      .filter((id) => {
        const e = /** @type {HTMLElement} */ (document.getElementById(id));
        return e.checkVisibility() && e.scrollHeight > e.clientHeight + 1;
      })
      .concat([...document.querySelectorAll('main')].filter((m) => m.scrollHeight > m.clientHeight + 1).map(() => 'main')),
  );
  check(!bad.length && !scroll.length, `${where}: botões >= 44 px, dentro do ecrã, sem cortes nem scroll ${bad} ${scroll}`);
};
const reload = () => page.reload({ waitUntil: 'networkidle0' });

await reload();
check(
  await page.$$eval('#exercises button', (b) =>
    b.every((e) => e.scrollWidth <= e.clientWidth && getComputedStyle(e).fontSize === '16px' && e.getBoundingClientRect().height >= 44),
  ),
  'quatro separadores sem cortar nem encolher texto',
);
await pick('notas');
check(
  (await value('from')) === '0' && (await value('to')) === '12' && (await visible('notes')) && !(await visible('random')),
  'Notas: parâmetros próprios e trastos partilhados 0 a 12',
);
check(
  (await page.$$eval('#ask [aria-pressed="true"], #noteset [aria-pressed="true"]', (b) =>
    b.map((e) => /** @type {HTMLElement} */ (e).dataset.value).join(),
  )) === 'nome,todas',
  'Notas: por defeito "Que nota é esta?" e todas',
);
check((await small()).length === 0, `Notas escolher: alvos ${await small()}`);
await noScroll('Notas escolher');
await click('#p-strings [data-all="nao"]');
check((await disabled('start')) && /Nenhuma corda/.test(await noticeText()), `sem cordas: ${await noticeText()}`);
await click('#notice-fix');
check(!(await disabled('start')), 'o botão escolhe todas as cordas');

await start();
check((await text('chord')) === 'Que nota é esta?' && (await dots()) === 1 && (await neutral()), 'nota: uma marca sem texto, igual');
check((await page.$$('#answers button')).length === 12 && (await text('score')) === '0/0 à primeira', '12 botões, contador a zero');
check(await disabled('listen'), 'Ouvir indisponível antes de responder');
let seenX = await exposed();
check(
  !seenX.text.some(hasNote) && !seenX.aria.some(hasNote) && !seenX.titles && !(await page.$('#answers .right, #answers [aria-pressed="true"]')),
  `nota: a resposta não está à vista nem em aria ${JSON.stringify(seenX.text)}`,
);
await fits('nota pergunta');
const cell = await asked();
let pc = pitch('lisboa', cell);
const other = (pc + 1) % 12;
await answer('note', other);
check(
  (await text('detail')) === `✗ Errado: não é ${SOL[other]}.` &&
    /wrong/.test(await classes('note', other)) &&
    (await neutral()) &&
    (await text('score')) === '0/1 à primeira',
  `nota errada: ${await text('detail')}`,
);
check(/Errado/.test(await text('announce')) && (await disabled('listen')), 'errado anunciado; Ouvir continua indisponível');
await answer('note', pc);
check(
  (await text('detail')) === `✓ Certo: ${SOL[pc]}` && /right/.test(await classes('note', pc)) && (await text('score')) === '0/1 à primeira',
  `nota certa à segunda: ${await text('detail')}`,
);
check(!(await visible('reveal')) && (await page.$eval('#board-wrap .dot text', (t) => t.textContent)) === SOL[pc].replace('/', ''), 'marca normal com o nome');
await page.evaluate(() => {
  /** @type {Contadores} */ (window).__plucks = 0;
});
await click('#listen');
check((await page.evaluate(() => /** @type {Contadores} */ (window).__plucks)) === 2, 'Ouvir a nota: uma ordem, duas cordas');
await click('#forward');
check((await asked()) !== cell && (await neutral()) && (await text('detail')) === '' && /Nova pergunta/.test(await text('announce')), 'Seguinte: outra casa');
pc = pitch('lisboa', await asked());
await answer('note', pc);
check((await text('score')) === '1/2 à primeira', `certa à primeira conta: ${await text('score')}`);
await click('#forward');
await click('#reveal');
pc = pitch('lisboa', await asked());
check((await text('detail')) === SOL[pc] && (await text('score')) === '1/3 à primeira', `Mostrar: ${await text('detail')} ${await text('score')}`);
let repeats = 0;
let last = await asked();
for (let i = 0; i < 80; i++) {
  await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('forward')).click());
  const now = await asked();
  if (now === last) repeats++;
  last = now;
}
check(!repeats, 'nunca a mesma casa duas vezes seguidas (80)');
await page.goBack();
await until('choose');
check((await inChoose()) && page.url() === URL_, 'nota: voltar sai da prática');
await click('#noteset [data-value="naturais"]');
await start();
check((await page.$$('#answers button')).length === 7 && (await text('score')) === '0/0 à primeira', '7 botões com só naturais, contador novo');
let naturals = true;
for (let i = 0; i < 30; i++) {
  naturals &&= ![1, 3, 6, 8, 10].includes(pitch('lisboa', await asked()));
  await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('forward')).click());
}
check(naturals, 'só naturais nas perguntas');
await exit();
await click('#noteset [data-value="todas"]');

// Onde está?
await click('#ask [data-value="onde"]');
await start();
let wantedName;
const target = async () => {
  wantedName = (await text('chord')).replace('Onde está ', '').replace('?', '');
  return SOL.indexOf(wantedName);
};
const cells = () => page.$$eval('[data-cell]', (c) => c.map((e) => /** @type {string} */ (/** @type {HTMLElement} */ (e).dataset.cell)));
const tapCell = async (/** @type {string} */ c) => {
  await page.$eval(`[data-cell="${c}"]`, (e) => e.scrollIntoView({ inline: 'center', block: 'nearest' }));
  await page.click(`[data-cell="${c}"]`);
  await settle();
  await guard(`casa ${c}`);
};
pc = await target();
const every = await cells();
const goal = every.filter((c) => pitch('lisboa', c) === pc);
check(
  pc >= 0 && every.length === 6 * 13 && (await text('detail')) === `0 de ${goal.length}` && (await dots()) === 0,
  `onde: "${await text('chord')}" ${every.length} casas, contador ${await text('detail')}`,
);
seenX = await exposed();
check(!seenX.aria.some(hasNote) && !(await page.$('.cell[aria-label*="certa"]')), 'onde: as casas não dizem o nome');
const sizes = await page.$$eval('.cell', (c) => [
  Math.min(...c.map((e) => e.getBoundingClientRect().width)),
  Math.min(...c.map((e) => e.getBoundingClientRect().height)),
]);
check(sizes[0] >= 43.9 && sizes[1] >= 43.9, `onde: casas com ${sizes.map(Math.round).join('x')} px`);
await fits('onde pergunta');
if (mobile) {
  // Arrastar a escala não pode contar como toque.
  const box = /** @type {import('puppeteer-core').BoundingBox} */ (await (await page.$('#board-scroll'))?.boundingBox());
  const can = await page.$eval('#board-scroll', (e) => e.scrollWidth > e.clientWidth);
  const t = await page.touchscreen.touchStart(box.x + box.width - 20, box.y + box.height / 2);
  for (let i = 1; i <= 8; i++) {
    await t.move(box.x + box.width - 20 - i * 20, box.y + box.height / 2);
    await sleep(20);
  }
  await t.end();
  await still();
  const moved = await page.$eval('#board-scroll', (e) => e.scrollLeft);
  check((await dots()) === 0 && (await text('detail')) === `0 de ${goal.length}` && (!can || moved > 0), `rolar não toca (desliza: ${can}, ${moved} px)`);
  const tp = await page.$eval(`[data-cell="${goal[0]}"]`, (e) => {
    e.scrollIntoView({ inline: 'center', block: 'nearest' });
    const r = e.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  });
  await page.touchscreen.tap(tp[0], tp[1]);
  await settle();
} else await tapCell(goal[0]);
check((await dots()) === 1 && (await text('detail')) === `1 de ${goal.length} · ✓ Certo.`, `casa certa fica marcada: ${await text('detail')}`);
const bad = /** @type {string} */ (every.find((c) => pitch('lisboa', c) !== pc));
await tapCell(bad);
check(
  (await page.$$('#board-wrap .miss')).length === 1 &&
    /Errado: aí é/.test(await text('detail')) &&
    (await text('score')) === '0/1 à primeira' &&
    /errada/.test(await page.$eval(`[data-cell="${bad}"]`, (e) => String(e.getAttribute('aria-label')))),
  `casa errada assinalada: ${await text('detail')}`,
);
check(await disabled('listen'), 'onde: Ouvir só no fim');
for (const c of goal.slice(1)) await tapCell(c);
check(
  (await text('detail')).startsWith(`${goal.length} de ${goal.length} · ✓ Certo`) && !(await visible('reveal')) && !(await disabled('listen')),
  `onde completo: ${await text('detail')}`,
);
await click('#forward');
const pc2 = await target();
check(pc2 !== pc && (await dots()) === 0, `onde seguinte: ${await text('chord')}`);
for (const c of (await cells()).filter((c) => pitch('lisboa', c) === pc2)) await tapCell(c);
check((await text('score')) === '1/2 à primeira', `onde sem erros conta à primeira: ${await text('score')}`);
await click('#forward');
const pc3 = await target();
await click('#reveal');
check(
  (await dots()) === (await cells()).filter((c) => pitch('lisboa', c) === pc3).length &&
    (await text('score')) === '1/3 à primeira' &&
    /todas/.test(await text('detail')),
  `onde Mostrar: ${await text('detail')}`,
);
await click('#forward');
const first = (await cells())[0];
await page.$eval(`[data-cell="${first}"]`, (e) => /** @type {HTMLElement} */ (e).focus());
await page.keyboard.press('Space');
await settle();
check(
  (await visible('reveal')) &&
    (await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).dataset.cell)) === first &&
    /de/.test(await text('detail')) &&
    (await page.$$('#board-wrap .dot')).length === 1,
  'teclado: espaço toca na casa e o foco fica',
);
await page.keyboard.press('Escape');
await until('choose');
check(await inChoose(), 'onde: Escape sai');
await setZone(1, 12);
await start();
check(!(await cells()).some((c) => c.endsWith(':0')), '"Do trasto" 1: sem cordas soltas');
await exit();
await setZone(0, 12);
await click('#ask [data-value="nome"]');

// Acordes
await pick('acordes');
check((await visible('random')) && !(await visible('notes')) && (await page.$$('#p-roots')).length === 1, 'Acordes reutiliza os controlos do treino livre');
await reload();
await pick('acordes');
await start();
check((await text('chord')) === 'Que acorde é este?' && (await dots()) === 3 && (await neutral()), 'acorde: 3 marcas iguais, sem texto');
const fieldCount = () => page.$$eval('#answers [role="group"]', (g) => g.map((e) => `${e.getAttribute('aria-label')}:${e.children.length}`).join());
check((await fieldCount()) === 'Fundamental:12,Tipo:2,Inversão:3', `campos: ${await fieldCount()}`);
seenX = await exposed();
check(
  !seenX.text.some((x) => /maior|menor|inversão/.test(x)) &&
    !seenX.aria.some((x) => /maior|menor|inversão|Dó|Sol|Fá/.test(x)) &&
    (await disabled('listen')) &&
    !(await page.$('#answers .right, #answers [aria-pressed="true"]')),
  'acorde: a resposta não está à vista nem em aria',
);
await fits('acorde pergunta');
// A resposta sai das casas desenhadas: notas do grave para o agudo.
/** @type {Record<string, number[]>} */
const CH = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  maj7: [0, 4, 7, 11],
  dom7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
};
const solutions = async (/** @type {number[]} */ tuning, /** @type {string[]} */ types) => {
  const pcs = (await label()).split('; ').map((x) => {
    const [s, f] = /** @type {RegExpMatchArray} */ (x.match(/\d+/g)).map(Number);
    return (tuning[s - 1] + f) % 12;
  });
  const list = [];
  for (const type of types)
    for (let root = 0; root < 12; root++)
      for (let inv = 0; inv < CH[type].length; inv++) {
        // As notas do acorde, com a da inversão na mais grave.
        if (
          CH[type].length === pcs.length &&
          pcs[0] === (root + CH[type][inv]) % 12 &&
          CH[type].every((/** @type {number} */ n) => pcs.includes((root + n) % 12))
        )
          list.push({ root, type, inv });
      }
  return list;
};
let [s] = await solutions(OPEN.lisboa, ['maj', 'min']);
await answer('root', (s.root + 1) % 12);
await answer('type', s.type);
check((await text('detail')) === '' && (await text('score')) === '0/0 à primeira', 'só corrige quando os três campos estão escolhidos');
await answer('inv', s.inv);
check(
  (await text('detail')) === '✗ Errado: a fundamental.' &&
    /wrong/.test(await classes('root', (s.root + 1) % 12)) &&
    (await neutral()) &&
    (await text('score')) === '0/1 à primeira',
  `acorde errado: ${await text('detail')}`,
);
await answer('root', s.root);
check(
  /^✓ Certo: .* (maior|menor) · /.test(await text('detail')) &&
    (await page.$$eval('#board-wrap .dot text', (t) => t.length)) === 3 &&
    !(await visible('reveal')),
  `acorde certo: ${await text('detail')}`,
);
await page.evaluate(() => {
  /** @type {Contadores} */ (window).__plucks = 0;
});
await click('#listen');
check((await page.evaluate(() => /** @type {Contadores} */ (window).__plucks)) === 6, 'Ouvir o acorde depois de responder');
await click('#forward');
check((await neutral()) && (await text('detail')) === '', 'acorde seguinte');
[s] = await solutions(OPEN.lisboa, ['maj', 'min']);
await answer('root', s.root);
await answer('type', s.type);
await answer('inv', s.inv);
check((await text('score')) === '1/2 à primeira', `contador: ${await text('score')}`);
await click('#forward');
await click('#reveal');
check((await dots()) === 3 && (await text('score')) === '1/3 à primeira' && !/Certo/.test(await text('detail')), `acorde Mostrar: ${await text('detail')}`);
await page.goBack();
await until('choose');
check(await inChoose(), 'acorde: voltar sai');

// Um só tipo e uma só inversão: esses campos não se perguntam.
await click('#p-types [data-value="min"]');
await click('#p-inversions [data-value="1"]');
await click('#p-inversions [data-value="2"]');
await start();
check((await fieldCount()) === 'Fundamental:12', `um só campo: ${await fieldCount()}`);
[s] = (await solutions(OPEN.lisboa, ['maj'])).filter((x) => x.inv === 0);
await answer('root', s.root);
check(/Certo/.test(await text('detail')), `um toque chega: ${await text('detail')}`);
await exit();

// Simétricos: qualquer nome certo, com a inversão relativa à fundamental escolhida.
await click('#p-inversions [data-all="sim"]');
for (const [type, names] of /** @type {[string, number][]} */ ([
  ['aug', 3],
  ['dim7', 4],
])) {
  await click('#p-types [data-all="nao"]');
  await click(`#p-types [data-value="${type}"]`);
  await start();
  let good = true;
  for (let k = 0; k < names; k++) {
    const list = await solutions(OPEN.lisboa, [type]);
    const pickOne = list[k];
    await answer('root', pickOne.root);
    await answer('inv', pickOne.inv);
    good &&= list.length === names && /^✓ Certo/.test(await text('detail')) && /Também certo/.test(await text('next'));
    if (k === 1) {
      await fits(`${type} certo`);
      await shot(`${type}-certo`);
    }
    await click('#forward');
  }
  const list = await solutions(OPEN.lisboa, [type]);
  await answer('root', list[0].root);
  await answer('inv', list[1].inv);
  check(good && /Errado: a inversão/.test(await text('detail')), `${type}: os ${names} nomes certos; inversão trocada dá errado`);
  await exit();
}

// Todos os tipos: a pergunta cabe e a correção aceita o que as notas dizem.
await click('#p-types [data-all="sim"]');
await setZone(0, 22);
await start();
check((await fieldCount()) === 'Fundamental:12,Tipo:9,Inversão:4', `todos os tipos: ${await fieldCount()}`);
await fits('todos os tipos');
let allRight = true;
for (let i = 0; i < 25; i++) {
  const [x] = await solutions(OPEN.lisboa, Object.keys(CH));
  await answer('root', x.root);
  await answer('type', x.type);
  await answer('inv', x.inv);
  allRight &&= /Certo/.test(await text('detail'));
  await click('#forward');
}
check(allRight && (await text('score')) === '25/25 à primeira', `25 acordes à primeira: ${await text('score')}`);
await exit();
await setZone(0, 12);
await click('#p-groups [data-all="nao"]');
check((await disabled('start')) && (await visible('notice')), `Acordes sem desenhos avisa: ${await noticeText()}`);
await click('#notice-fix');
check(!(await disabled('start')), 'o botão resolve');

// Acordes só com desenhos tocáveis, mesmo com a abertura do treino livre no máximo.
await pick('livre');
await click('#p-types [data-all="sim"]');
await select('#limit3', '5');
await select('#limit4', '5');
await pick('acordes');
check(!(await visible('p-limit')) && !(await visible('limit3')) && !(await visible('limit4')), 'Acordes sem o controlo "Abertura"');
for (const [from, to, tuning] of /** @type {[number, number, Afinacao][]} */ ([
  [0, 12, 'lisboa'],
  [0, 22, 'lisboa'],
  [0, 12, 'coimbra'],
])) {
  await setZone(from, to);
  if (tuning === 'coimbra') {
    await click('summary');
    await select('#tuning', 'coimbra');
  }
  await start();
  const open = OPEN[/** @type {Afinacao} */ (tuning)];
  // Cada pergunta é também respondida, com um nome certo calculado aqui a partir das casas.
  const { list: seen, right } = await page.evaluate(
    (n, open, CH) => {
      const list = [];
      let right = 0;
      for (let i = 0; i < n; i++) {
        const where = String(document.getElementById('board')?.getAttribute('aria-label'));
        const cells = where.split('; ').map((x) => /** @type {RegExpMatchArray} */ (x.match(/\d+/g)).map(Number));
        list.push(cells);
        const pcs = cells.map(([s, f]) => (open[s - 1] + f) % 12);
        let answer;
        for (const [type, intervals] of Object.entries(CH)) {
          if (intervals.length !== pcs.length) continue;
          for (let root = 0; root < 12; root++) {
            if (intervals.every((/** @type {number} */ x) => pcs.includes((root + x) % 12)))
              answer = { root, type, inv: intervals.indexOf((pcs[0] - root + 12) % 12) };
          }
        }
        for (const [field, value] of Object.entries(answer ?? {})) {
          const button = /** @type {HTMLElement | null} */ (document.querySelector(`#answers [data-field="${field}"][data-value="${value}"]`));
          button?.click();
        }
        if (document.getElementById('detail')?.textContent?.includes('Certo')) right++;
        /** @type {HTMLElement} */ (document.getElementById('forward')).click();
      }
      return { list, right };
    },
    1500,
    open,
    CH,
  );
  check(
    right === seen.length && (await text('score')) === `${seen.length}/${seen.length} à primeira`,
    `Acordes ${tuning} ${from}-${to}: ${right} de ${seen.length} respostas certas aceites`,
  );
  const types = new Set();
  const bad = [];
  for (const cells of seen) {
    const frets = cells.map((c) => c[1]);
    const stopped = frets.filter((f) => f > 0);
    const midis = cells.map(([s, f]) => open[s - 1] + f);
    const pcs = midis.map((m) => m % 12);
    const names = Object.keys(CH).filter(
      (t) =>
        CH[t].length === pcs.length &&
        Array.from({ length: 12 }, (_, r) => r).some((r) => CH[t].every((/** @type {number} */ i) => pcs.includes((r + i) % 12))),
    );
    for (const t of names) types.add(t);
    const ok =
      Math.max(...stopped) - Math.min(...stopped) + 1 <= 4 &&
      (!frets.includes(0) || Math.max(...frets) <= 5) &&
      frets.every((f) => f >= from && f <= to) &&
      names.length === 1 &&
      midis.every((m, i) => !i || m > midis[i - 1]) &&
      cells.every((c, i) => !i || c[0] === cells[i - 1][0] - 1);
    if (!ok) bad.push(frets.join('-'));
  }
  check(
    !bad.length && types.size === 9,
    `Acordes ${tuning} ${from}-${to}: ${seen.length} perguntas tocáveis, ${types.size} tipos, ${new Set(seen.map(String)).size} desenhos ${bad.slice(0, 5)}`,
  );
  await exit();
}
await select('#tuning', 'lisboa');
await setZone(0, 12);
await click('summary');
// A correção em Acordes mexe noutra escolha e não toca na abertura do treino livre.
await click('#p-groups [data-all="nao"]');
await click('#notice-fix');
await pick('livre');
check((await value('limit3')) === '5' && (await value('limit4')) === '5', 'o botão de Acordes não muda a abertura do treino livre');
await select('#limit3', '4');
await select('#limit4', '4');
await pick('acordes');

// Um desenho de cada tipo de tétrade (capturas).
await click('#p-types [data-all="nao"]');
for (const type of ['maj7', 'dom7', 'm7', 'm7b5', 'dim7']) {
  await click(`#p-types [data-value="${type}"]`);
  await start();
  await click('#reveal');
  await still();
  check((await dots()) === 4 && (await shapeVisible()), `${type}: desenho de 4 notas inteiro no ecrã (${await label()})`);
  await shot(`acorde-${type}`);
  await fits(`${type} mostrado`);
  await exit();
  await click(`#p-types [data-value="${type}"]`);
}
await click('#p-types [data-value="maj"]');
await click('#p-types [data-value="min"]');

// Coimbra, letras, intervalos.
await click('summary');
await select('#tuning', 'coimbra');
await select('#names', 'letras');
await pick('notas');
await start();
pc = pitch('coimbra', await asked());
await answer('note', pc);
check((await text('detail')) === `✓ Certo: ${LET[pc]}`, `Coimbra e letras: ${await text('detail')}`);
await shot('coimbra-nota');
await exit();
await click('#dots [data-value="intervalo"]');
await pick('acordes');
await click('#p-types [data-all="nao"]');
await click('#p-types [data-value="maj"]');
await start();
[s] = await solutions(OPEN.coimbra, ['maj']);
await answer('root', s.root);
await answer('inv', s.inv);
check(
  /^✓ Certo: [A-G]/.test(await text('detail')) &&
    (await page.$$eval('#board-wrap .dot text', (t) =>
      t
        .map((e) => e.textContent)
        .sort()
        .join(),
    )) === '1,3,5',
  `Coimbra, letras, intervalos: ${await text('detail')}`,
);
await exit();
check(!(await page.evaluate(() => localStorage.length + sessionStorage.length)), 'nada guardado');
await reload();

// ---------- Uma sessão seguida com toques (rato no computador), sem usar o código da app ----------
const hit = async (/** @type {string} */ sel) => {
  if (mobile) await page.tap(sel);
  else await page.click(sel);
  await settle();
};
const home = async () => {
  await hit('#exit');
  await until('choose');
};
await hit('#exercises [data-value="notas"]');
await hit('#start');
await shot('toques-nota');
let rightNotes = 0;
for (let i = 0; i < 25; i++) {
  await hit(`#answers [data-value="${pitch('lisboa', await asked())}"]`);
  if ((await text('detail')).includes('Certo')) rightNotes++;
  await hit('#forward');
}
check(rightNotes === 25 && (await text('score')) === '25/25 à primeira', `toques, "Que nota é esta?": ${rightNotes} certas, ${await text('score')}`);
await home();
await hit('#ask [data-value="onde"]');
await hit('#start');
const note = await target();
const places = (await cells()).filter((c) => pitch('lisboa', c) === note);
for (const c of places) {
  await page.$eval(`[data-cell="${c}"]`, (e) => e.scrollIntoView({ inline: 'center', block: 'nearest' }));
  await hit(`[data-cell="${c}"]`);
}
check((await text('detail')).startsWith(`${places.length} de ${places.length} · ✓ Certo`), `toques, "Onde está?": ${await text('detail')}`);
await home();
await hit('#exercises [data-value="acordes"]');
await hit('#start');
let rightChords = 0;
for (let i = 0; i < 25; i++) {
  const [x] = await solutions(OPEN.lisboa, ['maj', 'min']);
  for (const field of ['root', 'type', 'inv']) await hit(`#answers [data-field="${field}"][data-value="${x[/** @type {'root' | 'type' | 'inv'} */ (field)]}"]`);
  if ((await text('detail')).includes('Certo')) rightChords++;
  await hit('#forward');
}
check(rightChords === 25 && (await text('score')) === '25/25 à primeira', `toques, "Que acorde é este?": ${rightChords} certos`);
await shot('toques-acorde');
await home();
await reload();

// Offline: servidor (ou proxy) desligado.
await stop();
errors.length = 0;
await page.reload({ waitUntil: 'load' });
const down = await page.evaluate(() =>
  fetch(`sem-cache-${Date.now()}`, { cache: 'no-store' }).then(
    (r) => r.status >= 500,
    () => true,
  ),
);
check(down && (await inChoose()) && (await page.evaluate(() => !!navigator.serviceWorker.controller)), 'offline: recarrega sem rede');
errors.length = 0; // a sonda acima falha de propósito
await start();
await click('#reveal');
check((await dots()) === 3, 'offline: começa e mostra');
await click('#forward');
await shot('offline');
await page.goBack();
await until('choose');
check(await inChoose(), 'offline: voltar sai do exercício');
await pick('notas');
await start();
await click('#reveal');
check((await dots()) === 1, 'offline: Notas');
await exit();
await pick('acordes');
await start();
await click('#reveal');
check((await dots()) === 3, 'offline: Acordes');
await exit();
check(!errors.length, `offline sem erros ${errors.join(' | ')}`);
await browser.close();
console.log('falhas:', fails);
process.exit(fails ? 1 : 0);
