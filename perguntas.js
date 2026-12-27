// Notas e Acordes: os botões de resposta e o que acontece a cada resposta.
import { cellKey } from './escala.js';
import {
  $,
  chordName,
  chords,
  currentCell,
  currentChord,
  currentWhere,
  finding,
  INVERSIONS,
  notes,
  noteText,
  SHORT_INVERSIONS,
  sessao,
  state,
} from './estado.js';
import { CHORDS, noteAt, pitchNames, rootName, wrongFields } from './music.js';
import { visibleValues } from './parametros.js';
import { render } from './pratica.js';

/** @typedef {import('./music.js').ChordType} ChordType */
/** @typedef {import('./music.js').Answer} Answer */

/** @typedef {'root' | 'type' | 'inv'} Field */

/** @type {Record<string, string>} */
const FIELDS = { root: 'Fundamental', type: 'Tipo', inv: 'Inversão' };
const FIELD_NAMES = { root: 'a fundamental', type: 'o tipo', inv: 'a inversão' };

// As respostas possíveis em cada campo: só o que foi escolhido para o treino.
function chordOptions() {
  return {
    root: state.random.roots,
    type: state.random.types,
    inv: /** @type {number[]} */ (visibleValues('inversions')).filter((i) => state.random.inversions.includes(i)),
  };
}

export function buildAnswers() {
  const button = (/** @type {string} */ field, /** @type {string | number} */ value, /** @type {string} */ label) =>
    `<button type="button" data-field="${field}" data-value="${value}">${label}</button>`;
  const group = (/** @type {string} */ field, /** @type {string} */ label, /** @type {string[]} */ buttons) =>
    `<div class="answer-${field}" role="group" aria-label="${label}">${buttons.join('')}</div>`;
  if (notes()) {
    const pcs = Array.from({ length: 12 }, (_, pc) => pc).filter((pc) => state.noteset !== 'naturais' || pitchNames(pc).length === 1);
    $('answers').innerHTML = group(
      'note',
      'Notas',
      pcs.map((pc) => button('note', pc, noteText(pc))),
    );
    return;
  }
  /** @type {Record<string, (v: number | ChordType) => string>} */
  const label = {
    root: (v) => rootName(/** @type {number} */ (v), state.names),
    type: (v) => CHORDS[/** @type {ChordType} */ (v)].label,
    inv: (v) => SHORT_INVERSIONS[/** @type {number} */ (v)],
  };
  // Um campo com uma só opção não se pergunta.
  $('answers').innerHTML = Object.entries(chordOptions())
    .filter(([, values]) => values.length > 1)
    .map(([field, values]) =>
      group(
        field,
        FIELDS[field],
        values.map((v) => button(field, v, label[field](v))),
      ),
    )
    .join('');
}

// Conta a pergunta uma só vez, pela primeira resposta.
/** @param {boolean} right */
function count(right) {
  if (sessao.quiz.counted) return;
  sessao.quiz.counted = true;
  sessao.score.total++;
  if (right) sessao.score.ok++;
}

/** @param {string} feedback */
function respond(feedback) {
  sessao.quiz.feedback = feedback;
  render();
  $('announce').textContent = `${feedback} ${$('next').textContent}`.trim();
}

/**
 * @param {string} how
 * @param {Answer | null} answer a do acorde; nula no modo Notas
 */
function solve(how, answer) {
  sessao.quiz.done = how;
  sessao.quiz.answer = answer;
  const right = how === 'certo' ? '✓ Certo: ' : '';
  if (chords()) respond(`${right}${chordName(/** @type {Answer} */ (answer))} · ${INVERSIONS[/** @type {Answer} */ (answer).inv]}`);
  else if (finding()) respond(how === 'certo' ? '✓ Certo: todas encontradas.' : 'Aqui estão todas.');
  else respond(`${right}${noteText(currentCell().pc)}`);
}

export function giveUp() {
  const step = currentChord();
  if (sessao.quiz.done || !step) return;
  count(false);
  solve('mostrado', chords() ? { root: step.root, type: step.type, inv: step.v.inv } : null);
}

/** @param {number} pc */
export function answerNote(pc) {
  if (sessao.quiz.done) return;
  const right = pc === currentCell().pc;
  count(right);
  if (right) return solve('certo', null);
  sessao.quiz.wrong.add(`note:${pc}`);
  respond(`✗ Errado: não é ${noteText(pc)}.`);
}

/**
 * @param {Field} field
 * @param {number | ChordType} value
 */
export function answerChord(field, value) {
  if (sessao.quiz.done) return;
  sessao.quiz.picks[field] = value;
  const options = chordOptions();
  const asked = /** @type {Field[]} */ (Object.keys(options)).filter((f) => options[f].length > 1);
  if (!asked.every((f) => f in sessao.quiz.picks)) return render();
  const guess = /** @type {Answer} */ ({ root: options.root[0], type: options.type[0], inv: options.inv[0], ...sessao.quiz.picks });
  const wrong = wrongFields(currentChord().v, guess, options);
  count(!wrong.length);
  if (!wrong.length) return solve('certo', guess);
  // O que está certo fica escolhido; só se volta a responder ao que falhou.
  for (const f of wrong) {
    sessao.quiz.wrong.add(`${f}:${guess[f]}`);
    delete sessao.quiz.picks[f];
  }
  const names = wrong.map((f) => FIELD_NAMES[f]);
  respond(`✗ Errado: ${[names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' e ')}.`);
}

/** @param {string} key */
export function tapCell(key) {
  if (sessao.quiz.done || sessao.quiz.found.has(key) || sessao.quiz.misses.has(key)) return;
  const step = currentWhere();
  if (step.cells.some((c) => cellKey(c) === key)) {
    sessao.quiz.found.add(key);
    if (sessao.quiz.found.size === step.cells.length) {
      count(true);
      return solve('certo', null);
    }
    return respond('✓ Certo.');
  }
  sessao.quiz.misses.add(key);
  count(false);
  const [string, fret] = key.split(':').map(Number);
  respond(`✗ Errado: aí é ${noteText(noteAt(state.tuning, string, fret))}.`);
}
