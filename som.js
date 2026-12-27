// O som: corda beliscada em ordens duplas.
import { current, currentCell, currentWhere, finding, notes, state } from './estado.js';
import { TUNINGS } from './music.js';

/** @typedef {import('./music.js').Step} Step */
/** @typedef {import('./music.js').Cell} Cell */

// ---------- Som ----------

/** @type {AudioContext | null} */
let audioContext = null;
/** @type {GainNode | null} */
let listenGain = null;

// Só chamada a partir de um toque ou tecla (exigência do iPhone).
function audio() {
  if (!audioContext) {
    // Só existem no Safari: não estão nos tipos do DOM.
    const { audioSession } = /** @type {Navigator & { audioSession?: { type: string } }} */ (navigator);
    if (audioSession) audioSession.type = 'playback';
    const webkit = /** @type {Window & { webkitAudioContext?: typeof AudioContext }} */ (window).webkitAudioContext;
    audioContext = new (window.AudioContext || webkit)();
  }
  if (audioContext.state !== 'running') audioContext.resume();
  return audioContext;
}

// Corda beliscada (Karplus-Strong).
/**
 * @param {AudioContext} context
 * @param {AudioNode} out
 * @param {number} midi
 * @param {number} when
 */
function pluck(context, out, midi, when, cents = 0) {
  const rate = context.sampleRate;
  const frequency = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
  const period = Math.round(rate / frequency);
  const buffer = context.createBuffer(1, Math.floor(rate * 2), rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = i < period ? Math.random() * 2 - 1 : 0.498 * (data[i - period] + data[i - period + 1]);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = (frequency * (period - 0.5)) / rate; // corrige o arredondamento do período
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.16, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 1.9);
  source.connect(gain).connect(out);
  source.start(when);
}

// O que há para ouvir: o desenho do acorde, ou a nota (em "Onde está?", a casa mais grave).
function sound() {
  const step = current();
  if (!notes()) return /** @type {Step | null} */ (step)?.v;
  const midi = (/** @type {Cell} */ c) => TUNINGS[state.tuning][c.string - 1] + c.fret;
  const cell = finding() ? [...currentWhere().cells].sort((a, b) => midi(a) - midi(b))[0] : currentCell();
  return { group: [cell.string], midis: [midi(cell)] };
}

export function listen() {
  const v = sound();
  if (!v) return;
  const context = audio();
  listenGain?.disconnect();
  listenGain = context.createGain();
  listenGain.connect(context.destination);
  v.midis.forEach((midi, i) => {
    const when = context.currentTime + 0.05 + i * 0.07;
    pluck(context, /** @type {GainNode} */ (listenGain), midi, when);
    // Ordens 4 a 6 têm a segunda corda à oitava; 1 a 3 em uníssono.
    pluck(context, /** @type {GainNode} */ (listenGain), v.group[i] >= 4 ? midi + 12 : midi, when + 0.006, 3);
  });
}

export function stopSound() {
  listenGain?.disconnect();
}
