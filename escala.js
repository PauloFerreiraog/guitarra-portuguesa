// O desenho da escala e o deslize até ao desenho.
import { $, asking, chords, currentWhere, finding, notes, pooled, poolLimit, sessao, size, state } from './estado.js';
import { CHORDS, COMFORT_SPAN, chordSize, groups, INTERVAL_NAMES, MAX_FRET, noteName, pitchNames, renamed, spell, TUNINGS } from './music.js';

/** @typedef {import('./music.js').PlayedStep} PlayedStep */
/** @typedef {import('./music.js').Step} Step */
/** @typedef {import('./music.js').Cell} Cell */
/** @typedef {import('./music.js').Where} Where */
/** @typedef {import('./music.js').Answer} Answer */

/** @typedef {{ gap: number, fret: number, r: number, last: number, height: number, width: number }} Metrics */
/** @typedef {(x: number, y: number, m: Metrics) => string} Draw */
/** @typedef {{ string: number, fret: number, draw: Draw }} Mark */

// ---------- Desenho ----------

let scrolledTo = '';
/** @type {ReturnType<typeof setTimeout> | undefined} */
let scrollFallback;

const MARKED = [3, 5, 7, 9, 12, 15, 17, 19, 21];
const OPEN_WIDTH = 42; // coluna fixa: nomes das cordas e cordas soltas
const FOOT = 28; // números dos trastos
const EDGE = 4; // folga acima da 1.ª corda e abaixo da 6.ª, para as marcas não tocarem na borda

// Forma por grau (a cor não é a única pista): quadrado, círculo, losango, hexágono.
/**
 * @param {number} tone
 * @param {number} x
 * @param {number} y
 * @param {number} r
 */
function mark(tone, x, y, r) {
  const cls = `class="degree-${tone}"`;
  if (tone === 0) return `<rect ${cls} x="${x - r * 0.9}" y="${y - r * 0.9}" width="${r * 1.8}" height="${r * 1.8}" rx="${r * 0.22}"/>`;
  if (tone === 1) return `<circle ${cls} cx="${x}" cy="${y}" r="${r}"/>`;
  const points =
    tone === 2
      ? [
          [0, -1.12],
          [1.12, 0],
          [0, 1.12],
          [-1.12, 0],
        ]
      : [
          [-0.55, -0.96],
          [0.55, -0.96],
          [1.1, 0],
          [0.55, 0.96],
          [-0.55, 0.96],
          [-1.1, 0],
        ];
  return `<polygon ${cls} points="${points.map(([px, py]) => `${x + px * r},${y + py * r}`).join(' ')}"/>`;
}

// Com a zona até ao 12, o braço acaba no 12 e as casas crescem.
const lastFret = () => (state.frets.to <= 12 ? 12 : MAX_FRET);

// Medidas em píxeis reais. Só dependem do espaço e das escolhas, nunca do desenho atual:
// assim o tamanho não muda de acorde para acorde nem denuncia a posição.
/** @returns {Metrics} */
function metrics() {
  const scroller = $('board-scroll');
  const width = scroller.clientWidth || 300;
  // clientHeight já desconta a barra de deslize, quando o browser lhe reserva espaço.
  const gap = Math.max(22, Math.min(56, (scroller.clientHeight - FOOT - 2 * EDGE) / 6));
  // Deitado cabe o máximo de trastos (o braço inteiro, se der); em pé as marcas são maiores.
  // Nunca tão grandes que o desenho mais aberto não caiba no ecrã.
  const sizes = pooled() ? state.random.types.map(chordSize) : [size()];
  const limits = pooled() ? poolLimit() : state.cycleLimit;
  const reach = notes() ? COMFORT_SPAN : Math.max(COMFORT_SPAN, ...sizes.map((n) => limits[n]));
  // "Onde está?": cada casa é um alvo para o polegar.
  const smallest = finding() ? 44 : innerWidth > innerHeight ? 34 : Math.min(44, width / (reach + 0.3));
  const last = lastFret();
  const fret = Math.max(smallest, Math.min(last === MAX_FRET ? 72 : 110, (width - 8) / last));
  const r = Math.min(fret * 0.44, gap * 0.45, 26); // 0.44: o losango cabe inteiro no 1.º trasto
  return { gap, fret, r, last, height: gap * 6 + 2 * EDGE + FOOT, width: fret * last + 8 };
}

const stringY = (/** @type {number} */ s, /** @type {Metrics} */ m) => EDGE + m.gap * (s - 0.5);
const fretX = (/** @type {number} */ f, /** @type {Metrics} */ m) => (f - 0.5) * m.fret; // trasto 0 é desenhado na coluna fixa

// Ordens duplas: 1 a 3 de aço em uníssono; 4 a 6 um bordão de bronze e a corda fina à oitava.
/**
 * @param {number} s
 * @param {number} x1
 * @param {number} x2
 * @param {Metrics} m
 * @param {boolean} dim
 */
function course(s, x1, x2, m, dim) {
  const y = stringY(s, m);
  const wires = /** @type {[number, number, string][]} */ (
    s >= 4
      ? [
          [-2.5, 1 + (s - 3) * 0.5, '#555'],
          [2.5, 0.8, '#999'],
        ]
      : [
          [-2, 0.8, '#777'],
          [2, 0.8, '#777'],
        ]
  );
  return wires
    .map(
      ([offset, w, color]) =>
        `<line x1="${x1}" x2="${x2}" y1="${y + offset}" y2="${y + offset}" stroke="${color}" stroke-width="${w}" opacity="${dim ? 0.25 : 0.95}"/>`,
    )
    .join('');
}

/**
 * @param {PlayedStep} step
 * @param {number} i
 * @param {number} x
 * @param {number} y
 * @param {Metrics} m
 */
function dot(step, i, x, y, m) {
  const tone = step.v.tones[i];
  const label = state.dots === 'nota' ? noteName(spell(step.root, step.type)[tone], state.names) : INTERVAL_NAMES[CHORDS[step.type].intervals[tone]];
  const font = Math.max(12, m.r * (label.length > 2 ? 0.78 : 0.98));
  return `<g class="dot">${mark(tone, x, y, m.r)}<text x="${x}" y="${y + 1}" style="font-size:${font}px">${label}</text></g>`;
}

// O que se desenha na escala: uma lista de { string, fret, draw(x, y, m) }.
/**
 * @param {Step | Cell | Where | null} step
 * @returns {Mark[]}
 */
function boardMarks(step) {
  if (!step) return [];
  const shapeMarks = (/** @type {PlayedStep} */ shown, /** @type {typeof dot} */ draw) =>
    shown.v.frets.map((fret, i) => ({
      string: shown.group[i],
      fret,
      draw: (/** @type {number} */ x, /** @type {number} */ y, /** @type {Metrics} */ m) => draw(shown, i, x, y, m),
    }));
  if (notes()) {
    const named = (/** @type {Cell} */ c) => ({
      ...c,
      draw: (/** @type {number} */ x, /** @type {number} */ y, /** @type {Metrics} */ m) => noteDot(c.pc, x, y, m),
    });
    if (!finding()) return [sessao.quiz.done ? named(/** @type {Cell} */ (step)) : { .../** @type {Cell} */ (step), draw: blankDot }];
    const found = /** @type {Where} */ (step).cells.filter((c) => sessao.quiz.done || sessao.quiz.found.has(cellKey(c))).map(named);
    const misses = [...sessao.quiz.misses].map((key) => {
      const [string, fret] = key.split(':').map(Number);
      return { string, fret, draw: missDot };
    });
    return /** @type {Mark[]} */ (found).concat(misses);
  }
  if (chords())
    return sessao.quiz.done
      ? shapeMarks(renamed(/** @type {PlayedStep} */ (step), /** @type {Answer} */ (sessao.quiz.answer)), dot)
      : shapeMarks(/** @type {PlayedStep} */ (step), (_, __, x, y, m) => blankDot(x, y, m));
  return sessao.revealed && /** @type {Step} */ (step).v ? shapeMarks(/** @type {PlayedStep} */ (step), dot) : [];
}

// Na pergunta, todas as marcas são iguais: nem cor nem forma dizem o grau.
const blankDot = (/** @type {number} */ x, /** @type {number} */ y, /** @type {Metrics} */ m) =>
  `<g class="dot blank"><circle cx="${x}" cy="${y}" r="${m.r * 0.85}"/></g>`;

const missDot = (/** @type {number} */ x, /** @type {number} */ y, /** @type {Metrics} */ m) => {
  const a = m.r * 0.4;
  return `<g class="dot miss"><circle cx="${x}" cy="${y}" r="${m.r * 0.85}"/><path d="M${x - a} ${y - a}L${x + a} ${y + a}M${x + a} ${y - a}L${x - a} ${y + a}"/></g>`;
};

// A marca normal de uma nota; as alteradas levam os dois nomes, um por cima do outro.
/**
 * @param {number} pc
 * @param {number} x
 * @param {number} y
 * @param {Metrics} m
 */
function noteDot(pc, x, y, m) {
  const names = pitchNames(pc, state.names);
  const font = names.length > 1 ? Math.max(10, m.r * 0.6) : Math.max(12, m.r * 0.9);
  const lines = names.map((name, i) => `<tspan x="${x}" y="${y + 1 + (i - (names.length - 1) / 2) * font}">${name}</tspan>`).join('');
  return `<g class="dot">${mark(0, x, y, m.r)}<text style="font-size:${font}px">${lines}</text></g>`;
}

export const cellKey = (/** @type {{ string: number, fret: number }} */ c) => `${c.string}:${c.fret}`;

// "Onde está?": uma zona de toque por casa escolhida, por cima de tudo. Não diz a nota.
/**
 * @param {number} string
 * @param {number} fret
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 */
function hitCell(string, fret, x, y, width, height) {
  const key = `${string}:${fret}`;
  const found = sessao.quiz.found.has(key) || (sessao.quiz.done && currentWhere().cells.some((c) => cellKey(c) === key));
  const status = found ? ', certa' : sessao.quiz.misses.has(key) ? ', errada' : '';
  return `<rect class="cell" data-cell="${key}" role="button" tabindex="0" aria-label="corda ${string}, ${fret ? `trasto ${fret}` : 'solta'}${status}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;
}

/** @param {Step | Cell | Where | null} step */
export function drawBoard(step) {
  const m = metrics();
  const shown = /** @type {Step | null} */ (step);
  const group = notes() ? state.strings : (shown?.v?.group ?? (pooled() ? [] : groups(size())[state.group[size()]]));
  const dim = (/** @type {number} */ s) => group.length > 0 && !group.includes(s);
  const marks = boardMarks(step);
  const openWidth = finding() ? 48 : OPEN_WIDTH;
  const center = openWidth / 2 - 2;
  const bottom = m.gap * 6 + 2 * EDGE;
  let board = '';
  let open = '';
  // Fora da zona não se toca: fica sombreado.
  if (finding()) {
    const { from, to } = state.frets;
    for (const [a, b] of [
      [0, from - 1],
      [to, m.last],
    ]) {
      if (b > a) board += `<rect class="outside" x="${a * m.fret}" y="0" width="${(b - a) * m.fret}" height="${bottom}"/>`;
    }
  }
  for (const f of MARKED.filter((f) => f <= m.last)) {
    for (const y of f === 12 ? [2, 4] : [3]) board += `<circle cx="${fretX(f, m)}" cy="${EDGE + m.gap * y}" r="${Math.min(9, m.fret * 0.14)}" fill="#e3e3e3"/>`;
  }
  for (let f = 0; f <= m.last; f++) {
    if (f) board += `<rect x="${f * m.fret - 1}" y="${stringY(1, m)}" width="2" height="${m.gap * 5}" fill="#bbb"/>`;
    // Só os trastos marcados levam número.
    if (MARKED.includes(f)) board += `<text class="number" x="${fretX(f, m)}" y="${bottom + FOOT / 2}">${f}</text>`;
  }
  open += `<text class="number" x="${center}" y="${bottom + FOOT / 2}">0</text>`;
  board += `<rect x="0" y="${stringY(1, m)}" width="4" height="${m.gap * 5}" fill="#333"/>`;
  for (let s = 1; s <= 6; s++) {
    board += course(s, 0, m.width, m, dim(s));
    if (!marks.some((c) => c.string === s && c.fret === 0)) {
      const y = stringY(s, m);
      // No modo Notas o nome da corda solta seria a resposta: fica o número da corda.
      const name = notes() ? s : openName(TUNINGS[state.tuning][s - 1] % 12);
      open +=
        `<g opacity="${dim(s) ? 0.65 : 1}"><rect x="3" y="${y - 11}" width="32" height="22" fill="none"/>` +
        `<text class="string-name" x="${center}" y="${y + 1}">${name}</text></g>`;
    }
  }
  for (const c of marks) {
    const y = stringY(c.string, m);
    if (c.fret === 0) open += c.draw(center, y, { ...m, r: Math.min(m.r, 16.5) });
    else board += c.draw(fretX(c.fret, m), y, m);
  }
  if (finding() && step) {
    for (const s of state.strings) {
      for (let f = state.frets.from; f <= state.frets.to; f++) {
        const y = stringY(s, m) - m.gap / 2;
        if (f === 0) open += hitCell(s, f, 0, y, openWidth, m.gap);
        else board += hitCell(s, f, (f - 1) * m.fret, y, m.fret, m.gap);
      }
    }
  }
  // Um redesenho não pode tirar o foco de quem joga com o teclado.
  const focused = /** @type {HTMLElement | null} */ (document.activeElement)?.dataset?.cell;
  for (const [id, width, content] of /** @type {[string, number, string][]} */ ([
    ['open', openWidth, open],
    ['board', m.width, board],
  ])) {
    $(id).setAttribute('width', String(width));
    $(id).setAttribute('height', String(m.height));
    $(id).innerHTML = content;
  }
  if (focused) /** @type {SVGElement | null} */ (document.querySelector(`[data-cell="${focused}"]`))?.focus({ preventScroll: true });
}

/** @param {number} pc */
export function openName(pc) {
  return noteName(spell(pc, 'maj')[0], state.names);
}

/** @param {Step | Cell | Where | null} step */
export function scrollToShape(step) {
  const scroller = $('board-scroll');
  if (finding()) return; // em "Onde está?" quem desliza é a pessoa
  clearTimeout(scrollFallback);
  if (!scroller.clientWidth) return;
  // Com o desenho à vista (mostrado, ou na pergunta) a escala vai até ele.
  const shape = /** @type {Step | null} */ (step)?.v;
  const frets = !step ? null : notes() ? [/** @type {Cell} */ (step).fret] : asking() || sessao.revealed ? shape?.frets : null;
  // Escondido, a escala volta à pestana: a posição não pode dar pistas.
  if (!frets) {
    scrolledTo = '';
    const home = () => scroller.scrollTo({ left: 0, behavior: 'auto' });
    home();
    scrollFallback = setTimeout(home, 100); // um deslize em curso pode sobrepor-se ao primeiro
    return;
  }
  const m = metrics();
  const key = `${shape?.group}|${frets}|${scroller.clientWidth}|${m.fret}`;
  const fretted = frets.filter((f) => f > 0);
  const xs = (fretted.length ? fretted : [1]).map((f) => fretX(f, m));
  const left = Math.max(0, Math.min((Math.min(...xs) + Math.max(...xs)) / 2 - scroller.clientWidth / 2, m.width - scroller.clientWidth));
  if (key === scrolledTo) return;
  scrolledTo = key;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  scroller.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  // Com mudanças muito seguidas o browser pode perder um deslize suave: confirmar no fim.
  scrollFallback = setTimeout(() => scroller.scrollTo({ left, behavior: 'auto' }), 500);
}

export function forgetScroll() {
  scrolledTo = '';
}

export function stopScroll() {
  clearTimeout(scrollFallback);
}
