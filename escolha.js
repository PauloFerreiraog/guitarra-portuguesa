// O ecrã de escolha e o aviso de quando falta alguma coisa.
import { openName } from './escala.js';
import { $, $button, $select, chords, noteParams, notes, options, pooled, randomParams, sessao, state } from './estado.js';
import { COMFORT_SPAN, chordSize, noteFix, randomFix, STRETCH_SPAN, sequenceFix, TUNINGS } from './music.js';
import { renderRandom } from './parametros.js';

/** @typedef {import('./music.js').Step} Step */
/** @typedef {import('./music.js').SequencePatch} SequencePatch */
/** @typedef {import('./music.js').PoolPatch} PoolPatch */

/**
 * O que o botão do aviso muda. limit: um número no ciclo, um por tamanho de acorde no treino livre.
 * @typedef {Omit<PoolPatch, 'limit'> & Omit<SequencePatch, 'limit'> & { strings?: number[], limit?: number | Record<number, number> }} NoticePatch
 */

/** @type {Record<string, [string, string]>} */
const FIXES = {
  roots: ['Nenhum tom está escolhido.', 'Escolher todos os tons'],
  types: ['Nenhum tipo de acorde está escolhido.', 'Escolher maior e menor'],
  groups: ['Nenhum grupo de cordas escolhido serve estes acordes.', 'Escolher todos os grupos'],
  inversions: ['As inversões escolhidas não dão nenhum desenho.', 'Ativar todas as inversões'],
  zone: ['', 'Usar toda a escala (0 a 22)'],
  limit: ['Nenhum desenho cabe nesta abertura com estas escolhas.', 'Aumentar a abertura'],
  strings: ['Nenhuma corda está escolhida.', 'Escolher todas as cordas'],
};

const zoneText = () => `entre os trastos ${state.frets.from} e ${state.frets.to}`;
const limitText = (/** @type {number} */ limit) => `${limit}${limit === STRETCH_SPAN ? ' (esticado)' : ''}`;

// O aviso do ecrã de escolha: o que falta, porquê, e o botão que resolve. null se não faltar nada.
/** @returns {{ reason: string, label: string, patch: NoticePatch } | null} */
export function notice() {
  if (notes()) {
    const fix = noteFix(noteParams());
    if (!fix) return null;
    let [reason, label] = FIXES[fix.cause];
    if (fix.cause === 'zone') reason = `Nenhuma nota escolhida ${zoneText()}.`;
    return { reason, label, patch: /** @type {{ strings?: number[] }} */ (fix.patch) };
  }
  if (pooled()) {
    if (sessao.steps.length) return null;
    const { cause, patch } = randomFix(randomParams(), chords() ? COMFORT_SPAN : STRETCH_SPAN);
    let [reason, label] = FIXES[cause];
    if (cause === 'zone') reason = `Nenhum desenho cabe ${zoneText()}.`;
    if (cause === 'limit') {
      const values = [...new Set(state.random.types.map(chordSize))].map(
        (size) => `${limitText(/** @type {Record<number, number>} */ (patch.limit)[size])} nas ${size === 3 ? 'tríades' : 'tétrades'}`,
      );
      label = `Abertura: ${values.join(' e ')}${'from' in patch ? ', em toda a escala' : ''}`;
    }
    return { reason, label, patch: /** @type {NoticePatch} */ (patch) };
  }
  const o = options();
  const fix = sequenceFix(o);
  if (!fix) return null;
  const { cause, patch } = fix;
  if (cause === 'inversions' && !o.inversions.length && state.cmode !== 'fixa') {
    return {
      reason: 'Nenhuma inversão está escolhida.',
      label: FIXES.inversions[1],
      patch: /** @type {NoticePatch} */ (patch),
    };
  }
  const gaps = /** @type {Step[]} */ (sessao.steps).filter((s) => !s.v).length;
  const what = !sessao.steps.length ? 'Nenhum desenho cabe' : `${gaps} dos 12 tons ${gaps === 1 ? 'fica' : 'ficam'} sem desenho`;
  const opening = `numa abertura de ${o.limit} trastos`;
  const why = cause === 'zone' ? zoneText() : cause === 'inversions' ? 'com estas inversões' : 'from' in patch ? `${zoneText()} ${opening}` : opening;
  const everywhere = 'from' in patch ? ', em toda a escala' : '';
  let label = `Aumentar o limite para ${limitText(/** @type {number} */ (patch.limit))}${everywhere}`;
  if (cause === 'zone') label = FIXES.zone[1];
  if (cause === 'inversions') {
    label = patch.mode && state.cmode === 'fixa' ? 'Usar a inversão mais próxima' : FIXES.inversions[1];
    if (/** @type {number} */ (patch.limit) > /** @type {number} */ (o.limit)) label += `, abertura ${limitText(/** @type {number} */ (patch.limit))}`;
    label += everywhere;
  }
  return { reason: `${what} ${why}.`, label, patch: /** @type {NoticePatch} */ (patch) };
}

/**
 * @param {string} id
 * @param {string} value
 */
function press(id, value) {
  for (const button of $(id).querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.value === value));
  }
}

// Ecrã de escolha: só os parâmetros do modo escolhido, e se dá algum desenho.
export function renderChoose() {
  const random = pooled();
  press('exercises', state.exercise);
  press('dots', state.dots);
  $('quick').hidden = random || notes();
  $('options').hidden = random || notes();
  $('random').hidden = !random;
  $('notes').hidden = !notes();
  if (random) renderRandom();
  if (notes()) renderNotes();
  $select('from').value = String(state.frets.from);
  $select('to').value = String(state.frets.to);
  const fixed = state.cmode === 'fixa';
  $('cinv-field').hidden = !fixed;
  $('inversions').hidden = fixed;

  // Sem nenhum desenho não se começa; com alguns em falta, começa-se e o aviso fica.
  const empty = !sessao.steps.length;
  const fix = notice();
  $('notice').hidden = !fix;
  if (fix) {
    $('notice-text').textContent = fix.reason;
    $('notice-fix').textContent = fix.label;
    $('notice-fix').classList.toggle('primary', empty);
  }
  $button('start').disabled = empty;
}

function renderNotes() {
  press('ask', state.ask);
  press('noteset', state.noteset);
  for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ ($('p-strings').querySelectorAll('.chips button'))) {
    const s = Number(button.dataset.value);
    button.textContent = `${s} · ${openName(TUNINGS[state.tuning][s - 1] % 12)}`;
    button.setAttribute('aria-pressed', String(state.strings.includes(s)));
  }
}
