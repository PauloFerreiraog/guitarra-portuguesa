// O ecrã de prática (acorde ou pergunta) e o render comum aos dois ecrãs.
import { drawBoard, scrollToShape } from './escala.js';
import { renderChoose } from './escolha.js';
import {
  $,
  $button,
  asking,
  chordName,
  chords,
  current,
  finding,
  free,
  INVERSIONS,
  noteParams,
  notes,
  questionText,
  SHORT_INVERSIONS,
  sessao,
  state,
  stringsText,
  total,
} from './estado.js';
import { answersFor, noteCells, rootName } from './music.js';

/** @typedef {import('./music.js').Voicing} Voicing */
/** @typedef {import('./music.js').PlayedStep} PlayedStep */
/** @typedef {import('./music.js').Step} Step */
/** @typedef {import('./music.js').Cell} Cell */
/** @typedef {import('./music.js').Where} Where */
/** @typedef {import('./music.js').Answer} Answer */
/** @typedef {import('./perguntas.js').Field} Field */

// Só o que muda em relação ao acorde atual.
/**
 * @param {Step | null} step
 * @param {Step | null} next
 */
function nextText(step, next) {
  if (!next) return '';
  const parts = [];
  if (!step || next.root !== step.root || next.type !== step.type) parts.push(chordName(next));
  if (next.v && next.v.inv !== step?.v?.inv) parts.push(INVERSIONS[next.v.inv]);
  if (next.v && String(next.v.group) !== String(step?.v?.group)) parts.push(stringsText(next.v.group));
  return `A seguir: ${parts.join(' · ') || 'outra posição'}`;
}

// Em "Notas" e "Acordes" o detalhe é o resultado e fica junto das respostas, por baixo da escala;
// a tocar, é a inversão e fica colado ao nome.
function placeDetail() {
  const detail = $('detail');
  if (!asking()) {
    if (detail.parentElement !== $('card')) $('card').append(detail);
  } else if (detail.parentElement !== $('after')) $('next').before(detail);
}

// O CSS calcula o tamanho do nome pelo número de letras: o total numa linha, ou o da palavra maior em coluna.
/** @param {string} title */
function setTitle(title) {
  const chord = $('chord');
  chord.textContent = title;
  chord.style.setProperty('--letters', String(title.length));
  chord.style.setProperty('--word', String(Math.max(...title.split(' ').map((w) => w.length))));
}

export function render() {
  if ($('play').hidden) renderChoose();
  else renderPlay();
}

// Ecrã de prática: o acorde, a escala e o que se toca.
function renderPlay() {
  const step = /** @type {Step} */ (current());
  $('play').dataset.mode = !asking() ? '' : finding() ? 'onde' : state.exercise;
  $('card').setAttribute('aria-label', asking() ? 'Pergunta' : 'Acorde atual');
  $('answers').hidden = !asking() || finding();
  $('score').hidden = !asking();
  $('prev').hidden = asking();
  $('board').setAttribute('role', finding() ? 'group' : 'img');
  $('open').toggleAttribute('aria-hidden', !finding());
  placeDetail();
  if (asking()) return renderQuiz(current());
  const random = free();
  const count = random ? total() : sessao.steps.length;
  const next = count > 1 ? /** @type {Step} */ (sessao.steps[(sessao.index + 1) % sessao.steps.length]) : null;

  setTitle(chordName(step));
  // As cordas só se escrevem quando o desenho não as mostra.
  $('detail').textContent = !step.v ? 'Sem desenho nesta abertura' : INVERSIONS[step.v.inv] + (sessao.revealed ? '' : ` · ${stringsText(step.v.group)}`);
  $('next').textContent = nextText(step, next);

  $('board').setAttribute(
    'aria-label',
    step.v && sessao.revealed ? step.v.frets.map((f, i) => `corda ${/** @type {Voicing} */ (step.v).group[i]}, trasto ${f}`).join('; ') : 'Desenho escondido',
  );

  $('reveal').hidden = sessao.revealed || !step.v;
  $button('listen').disabled = !step.v;
  $button('prev').disabled = random ? sessao.index === 0 : count < 2;
  $button('forward').disabled = count < 2;

  // Por fim: os textos acima já definiram a altura que sobra para a escala.
  drawBoard(step);
  scrollToShape(step);
}

// Os outros nomes certos do mesmo desenho (aumentada e dim7).
/** @param {Step | Cell | Where | null} step */
function otherNames(step) {
  if (!chords() || !sessao.quiz.done) return '';
  const others = answersFor(/** @type {PlayedStep} */ (step).v).filter((a) => a.root !== sessao.quiz.answer?.root || a.type !== sessao.quiz.answer?.type);
  return others.length
    ? `Também certo: ${others.map((a) => `${rootName(a.root, state.names)} (${a.inv ? SHORT_INVERSIONS[a.inv] : 'fund.'})`).join(', ')}`
    : '';
}

/** @param {Step | Cell | Where | null} step */
function renderQuiz(step) {
  setTitle(questionText(step));
  const progress = finding()
    ? `${sessao.quiz.done ? /** @type {Where} */ (step).cells.length : sessao.quiz.found.size} de ${/** @type {Where} */ (step).cells.length}`
    : '';
  $('detail').textContent = [progress, sessao.quiz.feedback].filter(Boolean).join(' · ');
  $('next').textContent = otherNames(step);
  $('score').textContent = `${sessao.score.ok}/${sessao.score.total} à primeira`;

  for (const button of $('answers').querySelectorAll('button')) {
    const { field, value } = /** @type {{ field: Field | 'note', value: string }} */ (button.dataset);
    const v = field === 'type' ? value : +value;
    const right = !!sessao.quiz.done && (field === 'note' ? v === /** @type {Cell} */ (step).pc : /** @type {Answer} */ (sessao.quiz.answer)[field] === v);
    button.classList.toggle('right', right);
    button.classList.toggle('wrong', !right && sessao.quiz.wrong.has(`${field}:${value}`));
    button.setAttribute('aria-pressed', String(right || (!sessao.quiz.done && sessao.quiz.picks[/** @type {Field} */ (field)] === v)));
    button.setAttribute('aria-disabled', String(!!sessao.quiz.done));
  }

  // O leitor de ecrã ouve a posição, nunca o nome.
  $('board').setAttribute(
    'aria-label',
    finding()
      ? 'Escala: toca nas casas'
      : notes()
        ? `Marca na corda ${/** @type {Cell} */ (step).string}, trasto ${/** @type {Cell} */ (step).fret}`
        : /** @type {PlayedStep} */ (step).v.frets.map((f, i) => `corda ${/** @type {PlayedStep} */ (step).group[i]}, trasto ${f}`).join('; '),
  );

  $('reveal').hidden = !!sessao.quiz.done;
  $button('listen').disabled = !sessao.quiz.done; // antes de responder, o som daria a resposta
  $button('prev').disabled = true;
  const several = chords() ? total() > 1 : finding() ? new Set(noteStepPool().map((c) => c.pc)).size > 1 : noteStepPool().length > 1;
  $button('forward').disabled = !several;

  drawBoard(step);
  scrollToShape(step);
}

const noteStepPool = () => noteCells(noteParams());
