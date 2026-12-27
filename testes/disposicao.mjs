// node testes/disposicao.mjs [URL | pasta] : a disposição do ecrã de prática em cada tamanho: bloco ao centro,
// acorde junto da escala, nome grande e inteiro, nada salta entre estados e nenhum botão sai cortado.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { chrome, RAIZ, servidor } from './comum.mjs';

const alvo = process.argv[2] ?? RAIZ;
const remote = /^https?:/.test(alvo);
const shots = join(RAIZ, 'capturas', remote ? 'disposicao-publico' : 'disposicao');
mkdirSync(shots, { recursive: true });
// "texto": o tamanho de letra do sistema a 150%. O nome tem um mínimo em píxeis por tamanho.
const TAMANHOS = [
  { nome: '320x568', minimo: 34 },
  { nome: '375x812', minimo: 40 },
  { nome: '375x812-texto', minimo: 40 },
  { nome: '390x844', minimo: 42 },
  { nome: '768x1024', minimo: 72 },
  { nome: '865x320', minimo: 40 },
  { nome: '1280x800', minimo: 72 },
];
const TIPOS = ['maj', 'min', 'dim', 'aug', 'maj7', 'dom7', 'm7', 'm7b5', 'dim7'];
const server = remote ? null : await servidor(alvo);
const browser = await puppeteer.launch({ executablePath: chrome() });
let fails = 0;

/** @param {typeof TAMANHOS[number]} tamanho */
async function run({ nome, minimo }) {
  const [w, h] = nome.split('-')[0].split('x').map(Number);
  const deitado = h <= 500 && w > h;
  const check = (/** @type {unknown} */ ok, /** @type {string} */ msg) => {
    if (!ok) fails++;
    console.log(`${ok ? 'ok   ' : 'FAIL '}${nome} ${msg}`);
  };
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: w, height: h, isMobile: w < 1000, hasTouch: w < 1000 });
  if (nome.endsWith('texto')) await (await page.createCDPSession()).send('Page.setFontSizes', { fontSizes: { standard: 24 } });
  // Os mesmos sorteios em todas as execuções.
  await page.evaluateOnNewDocument(() => {
    let seed = 7;
    Math.random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
  });
  const load = () => page.goto(server ? server.url : alvo, { waitUntil: 'networkidle0' });
  const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const click = async (/** @type {string} */ sel) => {
    await page.evaluate((sel) => /** @type {HTMLElement} */ (document.querySelector(sel)).click(), sel);
    await settle();
  };
  const exit = async () => {
    await click('#exit');
    await page.waitForFunction(() => !(/** @type {HTMLElement} */ (document.getElementById('choose')).hidden) && !history.state?.play);
  };

  // As medidas de um estado.
  const measure = () =>
    page.evaluate(() => {
      const get = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
      const box = (/** @type {Element} */ e) => {
        const r = e.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
      };
      // A caixa do texto em si: o que transbordasse de um elemento centrado não aparecia no scrollWidth.
      const textBox = (/** @type {Element} */ e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return box(/** @type {Element} */ (/** @type {unknown} */ (range)));
      };
      const chord = get('#chord');
      const sizes = [...document.querySelectorAll('#play p, #play button')]
        .filter((e) => e.id !== 'chord' && e.checkVisibility())
        .map((e) => Number.parseFloat(getComputedStyle(e).fontSize));
      const wrap = get('#board-wrap');
      const buttons = [...document.querySelectorAll('#play button')].filter((b) => b.checkVisibility());
      return {
        play: box(get('#play')),
        card: box(get('#card')),
        main: box(get('main')),
        wrap: box(wrap),
        nav: box(get('.nav')),
        after: box(get('#after')),
        answers: get('#answers').checkVisibility() ? box(get('#answers')) : null,
        detail: box(get('#detail')),
        next: get('#next').checkVisibility() ? String(get('#next').textContent) : '',
        chord: box(chord),
        text: textBox(chord),
        name: String(chord.textContent),
        font: Number.parseFloat(getComputedStyle(chord).fontSize),
        other: Math.max(0, ...sizes),
        // O que não pode mexer: a escala e os botões (o principal muda de largura, mas acaba no mesmo sítio).
        still: JSON.stringify([
          box(wrap),
          ...buttons.filter((b) => !['reveal', 'forward'].includes(b.id)).map((b) => [b.textContent || b.id, box(b)]),
          box(get('#forward')).right,
        ]),
        // Cortados: texto maior do que o botão, ou botão fora do ecrã.
        cut: buttons
          .filter((b) => {
            const r = b.getBoundingClientRect();
            const t = b.textContent ? textBox(b) : r;
            const scrollable = !!b.closest('#answers');
            return t.left < r.left - 0.5 || t.right > r.right + 0.5 || r.right > innerWidth + 0.5 || (!scrollable && r.bottom > innerHeight + 0.5);
          })
          .map((b) => b.textContent || b.id),
        small: buttons.filter((b) => b.getBoundingClientRect().height < 43.9 || b.getBoundingClientRect().width < 43.9).length,
        sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
  /** @typedef {Awaited<ReturnType<typeof measure>>} Medidas */

  const whole = (/** @type {Medidas} */ m) =>
    m.text.left >= m.card.left - 0.5 && m.text.right <= m.card.right + 0.5 && m.text.top >= m.chord.top - 2 && m.text.bottom <= m.chord.bottom + 2;

  /** O que vale em qualquer estado. */
  const layout = (/** @type {Medidas} */ m, /** @type {string} */ state) => {
    const playing = !m.name.endsWith('?');
    if (deitado) {
      if (playing) {
        const middle = (m.card.top + m.after.bottom) / 2 - (m.main.top + m.main.bottom) / 2;
        check(Math.abs(middle) <= 2, `${state}: acorde ao meio da altura da escala (${middle.toFixed(1)} px)`);
        const gap = m.wrap.left - m.card.right;
        check(gap >= -0.5 && gap <= 12, `${state}: acorde junto da escala (${gap.toFixed(1)} px)`);
        check(m.wrap.height >= 240, `${state}: a escala fica com a altura toda (${Math.round(m.wrap.height)} px)`);
      } else if (m.answers) {
        const gap = m.answers.top - m.after.bottom;
        check(gap >= -0.5 && gap <= 4, `${state}: resultado junto das respostas (${gap.toFixed(1)} px)`);
      }
    } else {
      const bottom = m.answers ?? m.after;
      const above = m.card.top - m.play.top;
      const below = m.nav.top - bottom.bottom;
      check(Math.abs(above - below) <= 2, `${state}: bloco ao centro (${Math.round(above)} px acima, ${Math.round(below)} px abaixo)`);
      const gap = m.wrap.top - m.card.bottom;
      check(gap >= -0.5 && gap <= 4, `${state}: ${playing ? 'acorde' : 'pergunta'} junto da escala (${gap.toFixed(1)} px)`);
      if (m.answers) check(m.answers.top - m.after.bottom <= 4, `${state}: resultado junto das respostas`);
    }
    if (playing) check(m.font >= minimo && m.font > 1.5 * m.other, `${state}: nome é o maior (${Math.round(m.font)} px; o resto até ${m.other} px)`);
    check(whole(m), `${state}: "${m.name}" inteiro`);
    check(!m.cut.length && !m.small && !m.sideways, `${state}: botões inteiros, >= 44 px, sem deslize ${m.cut} ${m.small || ''}`);
    check(m.wrap.height >= 160 && m.wrap.bottom <= m.main.bottom + 1, `${state}: escala inteira (${Math.round(m.wrap.height)} px)`);
  };

  /**
   * Percorre estados do mesmo exercício: cada um bem disposto e nenhum a mexer na escala ou nos botões.
   * @param {string} exercise
   * @param {[string, (() => Promise<unknown>)?][]} states
   */
  const session = async (exercise, states) => {
    let first = '';
    const moved = [];
    for (const [state, act] of states) {
      await act?.();
      const m = await measure();
      layout(m, `${exercise} ${state}`);
      first ||= m.still;
      if (m.still !== first) moved.push(state);
      if (state === 'escondido') check(/^A seguir: /.test(m.next), `${exercise}: "A seguir" à vista (${m.next})`);
      await page.screenshot({ path: `${shots}/${nome}-${exercise}-${state}.png` });
    }
    check(!moved.length, `${exercise}: nada salta em ${states.length} estados ${moved}`);
    await exit();
  };

  // Os textos mais compridos que o ecrã pode ter, escritos por cima: o sorteio pode não os dar.
  const longest = async (/** @type {Record<string, string>} */ texts) => {
    await page.evaluate((texts) => {
      for (const [id, text] of Object.entries(texts)) /** @type {HTMLElement} */ (document.getElementById(id)).textContent = text;
    }, texts);
    await settle();
  };
  const PLAYING = { detail: '3.ª inversão · cordas 4\u20113\u20112\u20111', next: 'A seguir: Lá♭ aumentado · 2.ª inversão · cordas 4\u20113\u20112\u20111' };
  const NOTES = { detail: '12 de 12 · ✗ Errado: aí é Sol♯/Lá♭.' };
  const CHORDS = { detail: '✗ Errado: a fundamental, o tipo e a inversão.', next: 'Também certo: Sol♯ (3.ª inv.), Lá♯ (2.ª inv.), Ré♭ (1.ª inv.)' };

  await load();
  for (const exercise of ['livre', 'ciclo']) {
    await click(`#exercises [data-value="${exercise}"]`);
    await click('#start');
    await session(exercise, [
      ['escondido'],
      ['mostrado', () => click('#reveal')],
      ['seguinte', () => click('#forward')],
      ['mostrado-2', () => click('#reveal')],
      ['anterior', () => click('#prev')],
      ['textos-compridos', () => longest(PLAYING)],
    ]);
  }

  // A resposta certa, calculada a partir das casas (afinação de Lisboa).
  const answer = async (/** @type {boolean} */ right) => {
    await page.evaluate((right) => {
      const open = [71, 69, 64, 59, 57, 50];
      const cells = String(document.getElementById('board')?.getAttribute('aria-label'))
        .split('; ')
        .map((x) => /** @type {RegExpMatchArray} */ (x.match(/\d+/g)).map(Number));
      const pcs = cells.map(([s, f]) => (open[s - 1] + f) % 12);
      const press = (/** @type {string} */ sel) => /** @type {HTMLElement | null} */ (document.querySelector(`#answers ${sel}`))?.click();
      if (document.querySelector('#answers [data-field="note"]')) return press(`[data-value="${(pcs[0] + (right ? 0 : 1)) % 12}"]`);
      // Só aumentada e dim7: bastam a fundamental (a nota mais grave, na fundamental) e a inversão.
      if (!right) press(`[data-field="root"][data-value="${(pcs[0] + 1) % 12}"]`);
      else press(`[data-field="root"][data-value="${pcs[0]}"]`);
      press('[data-field="inv"][data-value="0"]');
    }, right);
    await settle();
  };
  await load();
  await click('#exercises [data-value="notas"]');
  await click('#start');
  await session('notas', [
    ['pergunta'],
    ['errado', () => answer(false)],
    ['certo', () => answer(true)],
    ['seguinte', () => click('#forward')],
    ['mostrado', () => click('#reveal')],
    ['textos-compridos', () => longest(NOTES)],
  ]);
  await click('#ask [data-value="onde"]');
  await click('#start');
  await session('onde', [
    ['pergunta'],
    ['mostrado', () => click('#reveal')],
    ['seguinte', () => click('#forward')],
    ['textos-compridos', () => longest(NOTES)],
  ]);
  // Aumentada e dim7: a correção mais comprida, com "Também certo".
  await click('#exercises [data-value="acordes"]');
  for (const sel of ['#p-types [data-all="nao"]', '#p-types [data-value="aug"]', '#p-types [data-value="dim7"]']) await click(sel);
  await click('#start');
  await session('acordes', [
    ['pergunta'],
    ['errado', () => answer(false)],
    ['certo', () => answer(true)],
    ['seguinte', () => click('#forward')],
    ['mostrado', () => click('#reveal')],
    ['textos-compridos', () => longest(CHORDS)],
  ]);
  // Todos os tipos: o maior número de botões.
  await click('#p-types [data-all="sim"]');
  await click('#start');
  await session('todos', [['pergunta'], ['mostrado', () => click('#reveal')], ['seguinte', () => click('#forward')]]);

  // Todos os nomes, em letras e em solfejo: os 12 tons de cada tipo, pelo ciclo.
  await click('#exercises [data-value="ciclo"]');
  for (const names of ['solfejo', 'letras']) {
    await page.select('#names', names);
    const bad = new Set();
    const seen = new Set();
    for (const type of TIPOS) {
      await page.select('#type', type);
      await click('#start');
      for (let i = 0; i < 12; i++) {
        const m = await measure();
        seen.add(m.name);
        if (!whole(m) || m.wrap.height < 160) bad.add(m.name);
        await click('#forward');
      }
      await exit();
    }
    check(!bad.size && seen.size === 12 * TIPOS.length, `${names}: ${seen.size} nomes sem cortes ${[...bad].slice(0, 6)}`);
  }
  await context.close();
}

// Três de cada vez, para não sobrecarregar a máquina.
const queue = [...TAMANHOS];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift())
      await run(next).catch((error) => {
        fails++;
        console.log(`FAIL ${next?.nome} ${error.stack}`);
      });
  }),
);
await browser.close();
await server?.stop();
console.log('falhas:', fails);
process.exit(fails ? 1 : 0);
