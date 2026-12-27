// Treino livre, ciclo de quintas e o avanço entre perguntas.
import { forgetScroll } from './escala.js';
import {
  $,
  $button,
  asking,
  chords,
  current,
  currentCell,
  finding,
  free,
  noteParams,
  notes,
  options,
  questionText,
  randomParams,
  sessao,
  state,
  total,
} from './estado.js';
import { noteStep, randomPool, randomStep, sequenceC } from './music.js';
import { buildAnswers, giveUp } from './perguntas.js';
import { render } from './pratica.js';

/** @typedef {import('./music.js').PlayedStep} PlayedStep */
/** @typedef {import('./music.js').Step} Step */
/** @typedef {import('./music.js').Cell} Cell */
/** @typedef {import('./music.js').Where} Where */

export function rebuild() {
  if (asking()) {
    if (chords()) sessao.pool = randomPool(randomParams());
    newQuestion(null);
    return;
  }
  if (free()) {
    sessao.pool = randomPool(randomParams());
    const first = randomStep(sessao.pool, null, Math.random);
    sessao.steps = first ? [first] : []; // goTo sorteia o resto
  } else {
    sessao.steps = sequenceC(options());
    if (/** @type {Step[]} */ (sessao.steps).every((s) => !s.v)) sessao.steps = [];
  }
  goTo(0);
}

/** @param {number} i */
function goTo(i) {
  if (free()) {
    // O historial não dá a volta nem acaba; o passo seguinte é sorteado já, para o "A seguir".
    sessao.index = total() > 1 ? Math.max(0, i) : 0;
    while (sessao.steps.length && sessao.steps.length < sessao.index + 2)
      sessao.steps.push(/** @type {PlayedStep} */ (randomStep(sessao.pool, /** @type {PlayedStep} */ (sessao.steps.at(-1)), Math.random)));
  } else {
    sessao.index = sessao.steps.length ? (i + sessao.steps.length) % sessao.steps.length : 0;
  }
  sessao.revealed = false;
  render();
}

/** @param {number} delta */
export function move(delta) {
  if (!asking()) goTo(sessao.index + delta);
  else if (delta > 0 && !$button('forward').disabled) {
    newQuestion(current());
    $('announce').textContent = `Nova pergunta. ${questionText(current())}`;
    if (!finding() && notes()) $('announce').textContent += ` Corda ${currentCell().string}, trasto ${currentCell().fret}.`;
  }
}

export function reveal() {
  if (asking()) return giveUp();
  if (sessao.revealed) return;
  sessao.revealed = true;
  render();
}

/** @param {Step | Cell | Where | null} previous */
function newQuestion(previous) {
  const step = chords()
    ? randomStep(sessao.pool, /** @type {PlayedStep | null} */ (previous), Math.random)
    : noteStep(noteParams(), state.ask, /** @type {Cell | Where | null} */ (previous), Math.random);
  sessao.steps = step ? [step] : [];
  sessao.index = 0;
  sessao.quiz = { done: null, counted: false, picks: {}, wrong: new Set(), found: new Set(), misses: new Set(), feedback: '', answer: null };
  if (step) buildAnswers();
  if (finding()) $('board-scroll').scrollLeft = 0;
  forgetScroll();
  render();
}
