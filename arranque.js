// Arranque: os dois ecrãs (entrar e sair da prática), os eventos e o primeiro desenho.
import './instalar.js';
import { registerServiceWorker, reloadIfOutdated } from './atualizar.js';
import { drawBoard, forgetScroll, scrollToShape, stopScroll } from './escala.js';
import { notice } from './escolha.js';
import { $, $button, $select, chords, current, finding, notes, pooled, sessao, size, state } from './estado.js';
import { CHORDS, chordSize, MAX_FRET, STRINGS } from './music.js';
import { buildRandom, fillChordControls, fillRoots, PARAMS, visibleValues } from './parametros.js';
import { answerChord, answerNote, tapCell } from './perguntas.js';
import { render } from './pratica.js';
import { listen, stopSound } from './som.js';
import { move, rebuild, reveal } from './treino.js';

/** @typedef {import('./music.js').ChordType} ChordType */
/** @typedef {import('./music.js').Tuning} Tuning */
/** @typedef {import('./music.js').NameStyle} NameStyle */
/** @typedef {import('./perguntas.js').Field} Field */
/** @typedef {import('./parametros.js').Param} Param */

// ---------- Os dois ecrãs ----------

/** @type {Record<string, string>} */
const EXERCISES = { livre: 'Treino livre', ciclo: 'Ciclo de quintas', notas: 'Notas', acordes: 'Acordes' };
let chooseScroll = [0, 0];
const scrollers = () => [/** @type {HTMLElement} */ (document.querySelector('.choose-body')), $('settings')];

// Sempre uma sessão nova, desde o primeiro acorde. Uma escolha vazia não começa.
function enter() {
  if (!$('play').hidden || !sessao.steps.length) return;
  chooseScroll = scrollers().map((el) => el.scrollTop);
  $('choose').hidden = true;
  $('play').hidden = false;
  forgetScroll();
  sessao.score = { ok: 0, total: 0 };
  rebuild();
  $('card').focus({ preventScroll: true });
  $('announce').textContent = `A praticar: ${EXERCISES[state.exercise]}.`;
}

function leave() {
  if ($('play').hidden) return;
  stopScroll();
  stopSound();
  $('play').hidden = true;
  $('choose').hidden = false;
  render();
  scrollers().forEach((el, i) => {
    el.scrollTop = chooseScroll[i];
  });
  $('start').focus({ preventScroll: true });
  $('announce').textContent = 'Escolher o modo.';
}

// O voltar do telemóvel sai da prática: a prática tem a sua entrada no historial.
function start() {
  enter();
  if (!$('play').hidden && !history.state?.play) history.pushState({ play: true }, '');
}

function finish() {
  if ($('play').hidden) return; // um segundo toque não pode recuar para fora da app
  leave();
  if (history.state?.play) history.back();
  else reloadIfOutdated();
}

addEventListener('popstate', (e) => {
  if (e.state?.play) return enter();
  leave();
  reloadIfOutdated();
});

for (const key of /** @type {Param[]} */ (Object.keys(PARAMS))) {
  $(`p-${key}`).addEventListener('click', (e) => {
    const button = /** @type {Element} */ (e.target).closest('button');
    if (!button) return;
    let chosen = /** @type {(string | number)[]} */ (state.random[key]);
    if (button.dataset.all) {
      // "Todos" e "Nenhum" só mexem no que está à vista.
      const visible = visibleValues(key);
      chosen = chosen.filter((v) => !visible.includes(v));
      if (button.dataset.all === 'sim') chosen = chosen.concat(visible);
    } else {
      const value = /** @type {string | number} */ (PARAMS[key].find((v) => String(v) === button.dataset.value));
      chosen = chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
    }
    /** @type {Record<Param, (string | number)[]>} */ (state.random)[key] = PARAMS[key].filter((v) => chosen.includes(v));
    rebuild();
  });
}

// ---------- Eventos ----------

const onClick = (/** @type {string} */ id, /** @type {(e: Event) => void} */ handler) => $(id).addEventListener('click', handler);
const onChange = (/** @type {string} */ id, /** @type {(value: string) => void} */ handler) =>
  $(id).addEventListener('change', (e) => handler(/** @type {HTMLSelectElement} */ (e.target).value));

/** @type {[string, 'exercise' | 'dots' | 'ask' | 'noteset', () => void][]} */
const SWITCHES = [
  ['exercises', 'exercise', rebuild],
  ['dots', 'dots', render],
  ['ask', 'ask', rebuild],
  ['noteset', 'noteset', rebuild],
];
for (const [id, key, after] of SWITCHES) {
  $(id).addEventListener('click', (e) => {
    const button = /** @type {Element} */ (e.target).closest('button');
    if (!button || state[key] === button.dataset.value) return;
    state[key] = /** @type {string} */ (button.dataset.value);
    after();
  });
}

// Qualquer opção que mude a sequência.
/**
 * @param {string} id
 * @param {(value: string) => void} apply
 */
function option(id, apply) {
  onChange(id, (value) => {
    apply(value);
    rebuild();
  });
}

option('root', (v) => {
  state.root = +v;
});
option('type', (v) => {
  state.type = /** @type {ChordType} */ (v);
  fillChordControls();
});
option('group', (v) => {
  state.group[size()] = +v;
});
option('tuning', (v) => {
  state.tuning = /** @type {Tuning} */ (v);
});
option('limit', (v) => {
  state.cycleLimit[size()] = +v;
});
// A zona nunca fica ao contrário: o outro extremo acompanha.
option('from', (v) => {
  state.frets.from = +v;
  state.frets.to = Math.max(state.frets.to, +v);
});
option('to', (v) => {
  state.frets.to = +v;
  state.frets.from = Math.min(state.frets.from, +v);
});
option('limit3', (v) => {
  state.limit[3] = +v;
});
option('limit4', (v) => {
  state.limit[4] = +v;
});
option('direction', (v) => {
  state.direction = +v;
});
option('cmode', (v) => {
  state.cmode = v;
});
option('cinv', (v) => {
  state.cinv = +v;
});
option('inversions', () => {
  const checked = /** @type {NodeListOf<HTMLInputElement>} */ ($('inversions').querySelectorAll('input:checked'));
  state.inversions[size()] = [...checked].map((el) => +el.value);
});

onChange('names', (value) => {
  state.names = /** @type {NameStyle} */ (value);
  fillRoots();
  render();
});
onClick('prev', () => move(-1));
onClick('forward', () => move(1));
onClick('reveal', reveal);
onClick('listen', listen);
onClick('answers', (e) => {
  const button = /** @type {Element} */ (e.target).closest('button');
  if (!button) return;
  const { field, value } = /** @type {{ field: Field | 'note', value: string }} */ (button.dataset);
  if (field === 'note') answerNote(+value);
  else answerChord(field, field === 'type' ? /** @type {ChordType} */ (value) : +value);
});
for (const id of ['open', 'board']) {
  onClick(id, (e) => {
    const cell = finding() && /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-cell]'));
    if (cell) tapCell(/** @type {string} */ (cell.dataset.cell));
  });
  $(id).addEventListener('keydown', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    if (!target.dataset.cell || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    e.stopPropagation(); // o espaço aqui toca na casa, não é "Mostrar"
    tapCell(target.dataset.cell);
  });
}
$('p-strings').addEventListener('click', (e) => {
  const button = /** @type {Element} */ (e.target).closest('button');
  if (!button) return;
  const s = Number(button.dataset.value);
  if (button.dataset.all) state.strings = button.dataset.all === 'sim' ? [...STRINGS] : [];
  else state.strings = STRINGS.filter((n) => (n === s ? !state.strings.includes(n) : state.strings.includes(n)));
  rebuild();
});
onClick('start', start);
onClick('exit', finish);
onClick('notice-fix', () => {
  const n = size();
  // O botão só se vê quando há aviso.
  const { from, to, limit, inversions, mode, ...rest } = /** @type {Exclude<ReturnType<typeof notice>, null>} */ (notice()).patch;
  if (from !== undefined) state.frets = { from, to: /** @type {number} */ (to) };
  if (notes()) {
    if (rest.strings) state.strings = rest.strings;
  } else if (pooled()) {
    // No treino livre a abertura vem por número de notas e o resto são parâmetros do sorteio.
    if (!chords()) Object.assign(state.limit, /** @type {Record<number, number> | undefined} */ (limit));
    Object.assign(state.random, rest, inversions && { inversions });
  } else {
    if (limit) state.cycleLimit[n] = /** @type {number} */ (limit);
    if (inversions) state.inversions[n] = inversions;
    if (mode) $select('cmode').value = state.cmode = mode;
  }
  fillChordControls();
  rebuild();
});

// Um clique com rato ou dedo não deixa o foco preso no botão: o espaço continua a ser "Mostrar".
document.addEventListener('click', (e) => {
  if (e.detail) /** @type {Element} */ (e.target).closest('button')?.blur();
});

document.addEventListener('keydown', (e) => {
  if ($('play').hidden) return;
  if (e.key === 'Escape') {
    finish();
    return;
  }
  const target = /** @type {Element} */ (e.target);
  if (e.altKey || e.ctrlKey || e.metaKey || target.matches('select, input:not([type="checkbox"])')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (target.closest('#board-scroll')) return; // as setas deslizam a escala
    e.preventDefault();
    move(e.key === 'ArrowLeft' ? -1 : 1);
  } else if (e.key === ' ') {
    // Com foco por teclado num controlo, o espaço continua a ativá-lo.
    if (target.matches('button:focus-visible, input:focus-visible')) return;
    e.preventDefault();
    reveal();
  }
});

// A escala é desenhada à medida do espaço que tem.
const resized = new ResizeObserver(() => {
  if ($('play').hidden) return;
  drawBoard(current());
  scrollToShape(current());
});
resized.observe($('board-wrap'));
resized.observe($('board-scroll')); // a barra de deslize também muda o espaço

// Deslizar o dedo no acorde também avança e recua (sempre a par dos botões).
/** @type {[number, number] | null} */
let touch = null;
$('card').addEventListener('pointerdown', (e) => {
  touch = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY];
});
$('card').addEventListener('pointerup', (e) => {
  if (!touch) return;
  const dx = e.clientX - touch[0];
  const dy = e.clientY - touch[1];
  touch = null;
  const button = $button(dx < 0 ? 'forward' : 'prev');
  if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy) && !button.disabled) move(dx < 0 ? 1 : -1);
});

$('type').innerHTML = [
  [3, 'Tríades'],
  [4, 'Tétrades'],
]
  .map(
    ([n, label]) =>
      `<optgroup label="${label}">${Object.entries(CHORDS)
        .filter(([key]) => chordSize(/** @type {ChordType} */ (key)) === n)
        .map(([key, chord]) => `<option value="${key}">${chord.label}</option>`)
        .join('')}</optgroup>`,
  )
  .join('');
// O browser pode repor valores antigos nos formulários; o estado manda.
$select('type').value = state.type;
$select('tuning').value = state.tuning;
$select('names').value = state.names;
$select('direction').value = String(state.direction);
$select('cmode').value = state.cmode;
fillRoots();
fillChordControls();
buildRandom();
/** @type {HTMLElement} */ ($('p-strings').querySelector('.chips')).innerHTML = STRINGS.map((s) => `<button type="button" data-value="${s}"></button>`).join(
  '',
);
$('from').innerHTML = $('to').innerHTML = Array.from({ length: MAX_FRET + 1 }, (_, f) => `<option value="${f}">${f}</option>`).join('');
rebuild();
// Recarregar abre sempre na escolha.
if (history.state?.play) history.back();
registerServiceWorker();
