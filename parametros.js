// Os controlos dos parâmetros: acorde, tons, tipos, cordas e inversões.
import { $, $select, chords, INVERSIONS, size, state } from './estado.js';
import { CHORDS, chordSize, groups, ROOTS, rootName } from './music.js';

/** @typedef {import('./music.js').ChordType} ChordType */

/** @typedef {'roots' | 'types' | 'groups' | 'inversions'} Param */

// Controlos que dependem do número de notas do acorde.
export function fillChordControls() {
  const n = size();
  $('group').innerHTML = groups(n)
    .map((g, i) => `<option value="${i}">${g.join('-')}</option>`)
    .join('');
  $select('group').value = String(state.group[n]);
  $select('limit').value = String(state.cycleLimit[n]);
  $('cinv').innerHTML = INVERSIONS.slice(0, n)
    .map((label, i) => `<option value="${i}">${label}</option>`)
    .join('');
  state.cinv = Math.min(state.cinv, n - 1);
  $select('cinv').value = String(state.cinv);
  $('inversions').innerHTML =
    '<legend>Inversões que entram</legend>' +
    INVERSIONS.slice(0, n)
      .map((label, i) => `<label class="check"><input type="checkbox" value="${i}"${state.inversions[n].includes(i) ? ' checked' : ''}>${label}</label>`)
      .join('');
}

// ---------- Parâmetros do treino livre ----------

// Que botões existem em cada parâmetro; só aparecem os que servem os tipos escolhidos.
/** @type {Record<Param, (string | number)[]>} */
export const PARAMS = {
  roots: ROOTS.map((_, i) => i),
  types: Object.keys(CHORDS),
  groups: [...groups(3), ...groups(4)].map((g) => g.join('')),
  inversions: [0, 1, 2, 3],
};
const chosenSizes = () => [...new Set(state.random.types.map(chordSize))].sort();

/**
 * @param {Param} key
 * @returns {(string | number)[]}
 */
export function visibleValues(key) {
  const sizes = chosenSizes();
  if (key === 'groups') return PARAMS.groups.filter((g) => sizes.includes(/** @type {string} */ (g).length));
  if (key === 'inversions') return PARAMS.inversions.filter((i) => !sizes.length || /** @type {number} */ (i) < Math.max(...sizes));
  return PARAMS[key];
}

/**
 * @param {Param} key
 * @param {string | number} value
 */
function paramLabel(key, value) {
  if (key === 'roots') return rootName(/** @type {number} */ (value), state.names);
  if (key === 'types') return CHORDS[/** @type {ChordType} */ (value)].label;
  if (key === 'groups') return /** @type {string} */ (value).split('').join('\u2011');
  return INVERSIONS[/** @type {number} */ (value)];
}

export function buildRandom() {
  for (const key of /** @type {Param[]} */ (Object.keys(PARAMS))) {
    /** @type {HTMLElement} */ ($(`p-${key}`).querySelector('.chips')).innerHTML = PARAMS[key]
      .map((value) => `<button type="button" data-value="${value}"></button>`)
      .join('');
  }
  for (const n of [3, 4]) $(`limit${n}`).innerHTML = $('limit').innerHTML;
}

export function renderRandom() {
  for (const key of /** @type {Param[]} */ (Object.keys(PARAMS))) {
    const visible = visibleValues(key);
    for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ ($(`p-${key}`).querySelectorAll('.chips button'))) {
      const value = key === 'roots' || key === 'inversions' ? Number(button.dataset.value) : String(button.dataset.value);
      button.hidden = !visible.includes(value);
      button.textContent = paramLabel(key, value);
      button.setAttribute('aria-pressed', String(/** @type {(string | number)[]} */ (state.random[key]).includes(value)));
    }
  }
  $('no-groups').hidden = state.random.types.length > 0;
  for (const n of [3, 4]) {
    $select(`limit${n}`).value = String(state.limit[n]);
    $(`limit${n}-field`).hidden = !chosenSizes().includes(n);
  }
  $('p-limit').hidden = chords();
}

export function fillRoots() {
  $('root').innerHTML = ROOTS.map((_, i) => `<option value="${i}">${rootName(i, state.names)}</option>`).join('');
  $select('root').value = String(state.root);
}
