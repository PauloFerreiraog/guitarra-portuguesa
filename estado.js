// O estado da app e as perguntas que se lhe fazem. Não importa nenhum outro módulo da página.
import { CHORDS, COMFORT_SPAN, chordSize, cycleLimit, DEFAULT_ZONE, groups, pitchNames, ROOTS, rootName, STRINGS } from './music.js';

/** @typedef {import('./music.js').ChordType} ChordType */
/** @typedef {import('./music.js').Tuning} Tuning */
/** @typedef {import('./music.js').NameStyle} NameStyle */
/** @typedef {import('./music.js').PlayedStep} PlayedStep */
/** @typedef {import('./music.js').Step} Step */
/** @typedef {import('./music.js').PoolChord} PoolChord */
/** @typedef {import('./music.js').Cell} Cell */
/** @typedef {import('./music.js').Where} Where */
/** @typedef {import('./music.js').Answer} Answer */
/** @typedef {import('./perguntas.js').Field} Field */

// Os elementos vêm todos do index.html: se faltasse um, a app não arrancava.
export const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
export const $select = /** @type {(id: string) => HTMLSelectElement} */ ($);
export const $button = /** @type {(id: string) => HTMLButtonElement} */ ($);
export const INVERSIONS = ['Fundamental', '1.ª inversão', '2.ª inversão', '3.ª inversão'];

/**
 * @type {{
 *   exercise: string, root: number, type: ChordType, tuning: Tuning,
 *   group: Record<number, number>, limit: Record<number, number>, cycleLimit: Record<number, number>,
 *   inversions: Record<number, number[]>, direction: number, cmode: string, cinv: number,
 *   names: NameStyle, dots: string, frets: { from: number, to: number },
 *   ask: string, noteset: string, strings: number[],
 *   random: { roots: number[], types: ChordType[], groups: string[], inversions: number[] },
 * }}
 */
export const state = {
  exercise: 'livre',
  root: 0,
  type: 'maj',
  tuning: 'lisboa',
  group: { 3: 3, 4: 2 }, // índice em groups(); por defeito as cordas mais agudas
  limit: { 3: COMFORT_SPAN, 4: COMFORT_SPAN }, // abertura do treino livre
  cycleLimit: { 3: cycleLimit('maj'), 4: cycleLimit('maj7') },
  inversions: { 3: [0, 1, 2], 4: [0, 1, 2, 3] },
  direction: 7,
  cmode: 'proxima',
  cinv: 0,
  names: 'solfejo',
  dots: 'nota',
  frets: { ...DEFAULT_ZONE }, // "Do trasto" e "Ao trasto": um só valor para os dois modos
  // Modo Notas.
  ask: 'nome',
  noteset: 'todas',
  strings: [...STRINGS],
  // Parâmetros do treino livre e do modo Acordes.
  random: {
    roots: ROOTS.map((_, i) => i),
    types: ['maj', 'min'],
    groups: [...groups(3), ...groups(4)].map((g) => g.join('')),
    inversions: [0, 1, 2, 3],
  },
};

/**
 * @typedef {{ done: string | null, counted: boolean, picks: Partial<Record<Field, number | ChordType>>,
 *   wrong: Set<string>, found: Set<string>, misses: Set<string>, feedback: string, answer: Answer | null }} Quiz
 */
// O que muda durante o uso. É um objeto porque um módulo não pode reatribuir o que importa.
export const sessao = {
  steps: /** @type {(Step | Cell | Where)[]} */ ([]), // o modo em uso diz o que lá está
  index: 0,
  revealed: false,
  pool: /** @type {PoolChord[]} */ ([]), // treino livre e Acordes: acordes possíveis
  // Nulo só fora dos modos de resposta, onde ninguém o lê: newQuestion corre antes de qualquer leitura.
  quiz: /** @type {Quiz} */ (/** @type {unknown} */ (null)), // Notas e Acordes: o que já se respondeu à pergunta atual
  score: { ok: 0, total: 0 }, // certas à primeira / total, só nesta sessão
};

export const size = () => chordSize(state.type);
export const current = () => sessao.steps[sessao.index] ?? null;
// O mesmo passo, visto pelo modo em uso.
export const currentChord = () => /** @type {PlayedStep} */ (current());
export const currentCell = () => /** @type {Cell} */ (current());
export const currentWhere = () => /** @type {Where} */ (current());
export const free = () => state.exercise === 'livre';
export const notes = () => state.exercise === 'notas';
export const chords = () => state.exercise === 'acordes';
export const asking = () => notes() || chords(); // responde-se no ecrã
export const pooled = () => free() || chords(); // sorteiam dos mesmos parâmetros
export const finding = () => notes() && state.ask === 'onde';
export const chordName = (/** @type {{ root: number, type: ChordType }} */ s) => rootName(s.root, state.names) + CHORDS[s.type].suffix;
// Hífen inseparável: "3-2-1" nunca parte a meio.
export const stringsText = (/** @type {number[]} */ group) => `cordas ${group.join('\u2011')}`;

// ---------- Sequência ----------

// Parâmetros do ciclo.
export function options() {
  const n = size();
  return {
    root: state.root,
    type: state.type,
    group: groups(n)[state.group[n]],
    tuning: state.tuning,
    limit: state.cycleLimit[n],
    inversions: state.inversions[n],
    direction: state.direction,
    mode: state.cmode,
    inversion: Math.min(state.cinv, n - 1),
    ...state.frets,
  };
}

// No modo Acordes os desenhos são sempre confortáveis: a abertura não se escolhe.
/** @type {Record<number, number>} */
const STRICT_LIMIT = { 3: COMFORT_SPAN, 4: COMFORT_SPAN };
export const poolLimit = () => (chords() ? STRICT_LIMIT : state.limit);
export const randomParams = () => ({ ...state.random, ...state.frets, tuning: state.tuning, limit: poolLimit() });
export const total = () => sessao.pool.reduce((sum, c) => sum + c.shapes.length, 0);

// ---------- Notas e Acordes: responde-se no ecrã ----------

export const noteParams = () => ({
  tuning: state.tuning,
  strings: state.strings,
  naturals: state.noteset === 'naturais',
  ...state.frets,
});
export const noteText = (/** @type {number} */ pc) => pitchNames(pc, state.names).join('/');
export const SHORT_INVERSIONS = ['Fundamental', '1.ª inv.', '2.ª inv.', '3.ª inv.'];

export const questionText = (/** @type {Step | Cell | Where | null} */ step) =>
  chords() ? 'Que acorde é este?' : finding() ? `Onde está ${noteText(/** @type {Where} */ (step).pc)}?` : 'Que nota é esta?';
