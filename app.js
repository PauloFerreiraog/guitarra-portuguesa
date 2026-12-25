import {
  CHORDS, ROOTS, TUNINGS, MAX_FRET, INTERVAL_NAMES, groups, chordSize, defaultLimit,
  spell, noteName, rootName, sequenceA, sequenceB, sequenceC,
} from './music.js';

const $ = (id) => document.getElementById(id);
const INVERSIONS = ['Fundamental', '1.ª inversão', '2.ª inversão', '3.ª inversão'];
const DEGREES = ['Fundamental', '3.ª', '5.ª', '7.ª'];

const state = {
  exercise: 'A', practice: 'ver', root: 0, type: 'maj', tuning: 'lisboa',
  group: { 3: 3, 4: 2 }, // índice em groups(); por defeito as cordas mais agudas
  limit: { 3: defaultLimit('maj'), 4: defaultLimit('maj7') },
  inversions: { 3: [0, 1, 2], 4: [0, 1, 2, 3] },
  zone: 0, direction: 5, cmode: 'proxima', cinv: 0,
  names: 'solfejo', dots: 'nota', bpm: 80, bars: 2,
};

let steps = [];
let index = 0;
let revealed = false;
let zones = 0;
let missing = [];
let scrolledTo = '';
let scrollFallback = 0;
let metro = null;

const size = () => chordSize(state.type);
const current = () => steps[index] ?? null;
const hidden = () => state.practice === 'adivinhar' && !revealed;
const chordName = (s) => rootName(s.root, state.names) + CHORDS[s.type].suffix;
// Hífen inseparável: "3-2-1" nunca parte a meio.
const stringsText = (group) => `cordas ${group.join('\u2011')}`;

// ---------- Sequência ----------

function rebuild() {
  if (metro) metro.fresh = true; // uma sequência nova começa com a duração completa
  const n = size();
  const options = {
    root: state.root,
    type: state.type,
    group: groups(n)[state.group[n]],
    tuning: state.tuning,
    limit: state.limit[n],
    inversions: state.inversions[n],
    zone: state.zone,
    direction: state.direction,
    mode: state.cmode,
    inversion: Math.min(state.cinv, n - 1),
  };
  missing = [];
  if (state.exercise === 'A') steps = sequenceA(options);
  else if (state.exercise === 'B') {
    const result = sequenceB(options);
    steps = result.steps;
    zones = result.zones;
    missing = result.missing;
    state.zone = result.zone;
  } else {
    steps = sequenceC(options);
    if (steps.every((s) => !s.v)) steps = [];
  }
  goTo(0);
}

function goTo(i) {
  index = steps.length ? (i + steps.length) % steps.length : 0;
  revealed = false;
  render();
}

function move(delta) {
  if (metro) metro.fresh = true; // o acorde escolhido à mão dura o tempo completo
  goTo(index + delta);
}

function reveal() {
  if (state.practice !== 'adivinhar' || revealed) return;
  revealed = true;
  render();
}

// ---------- Desenho ----------

const NUT = 76;
const FRET = 54;
const WIDTH = NUT + MAX_FRET * FRET + 12;
const HEIGHT = 262;
const stringY = (s) => 28 + (s - 1) * 36;
const fretX = (f) => (f === 0 ? NUT - 24 : NUT + (f - 0.5) * FRET);
const MARKED = [3, 5, 7, 9, 12, 15, 17, 19, 21];

function board(step) {
  const group = step?.v?.group ?? (state.exercise === 'B' ? [] : groups(size())[state.group[size()]]);
  let svg = `<rect x="${NUT}" y="10" width="${MAX_FRET * FRET}" height="216" fill="#43261b"/>`;
  for (const f of MARKED) {
    const ys = f === 12 ? [82, 154] : [118];
    for (const y of ys) svg += `<circle cx="${fretX(f)}" cy="${y}" r="7" fill="#d9c8b4" opacity=".3"/>`;
  }
  for (let f = 0; f <= MAX_FRET; f++) {
    const x = NUT + f * FRET;
    svg += f === 0
      ? `<rect x="${x - 5}" y="10" width="7" height="216" fill="#f3ead3"/>`
      : `<rect x="${x - 1}" y="10" width="3" height="216" fill="#c4a262"/>`;
    if (f) svg += `<text class="number${MARKED.includes(f) ? ' marked' : ''}" x="${fretX(f)}" y="244">${f}</text>`;
  }
  svg += `<text class="number" x="${fretX(0)}" y="244">0</text>`;
  for (let s = 1; s <= 6; s++) {
    const y = stringY(s);
    const width = 0.9 + s * 0.22;
    const opacity = group.length && !group.includes(s) ? 0.3 : 0.95;
    // Ordens duplas: duas cordas por linha.
    for (const offset of [-2.5, 2.5]) {
      svg += `<line x1="26" x2="${WIDTH - 12}" y1="${y + offset}" y2="${y + offset}" stroke="#e9e3d3" stroke-width="${width}" opacity="${opacity}"/>`;
    }
    const open = TUNINGS[state.tuning][s - 1] % 12;
    svg += `<text class="string-name" x="14" y="${y}">${openName(open)}</text>`;
  }
  if (step?.v && !hidden()) {
    const tones = spell(step.root, step.type);
    step.v.frets.forEach((fret, i) => {
      const tone = step.v.tones[i];
      const label = state.dots === 'nota'
        ? noteName(tones[tone], state.names)
        : INTERVAL_NAMES[CHORDS[step.type].intervals[tone]];
      const x = fretX(fret);
      const y = stringY(step.v.group[i]);
      svg += `<g class="dot"><circle class="degree-${tone}" cx="${x}" cy="${y}" r="17"/><text x="${x}" y="${y + 1}">${label}</text></g>`;
    });
  }
  return svg;
}

function openName(pc) {
  return noteName(spell(pc, 'maj')[0], state.names);
}

function scrollToShape(step) {
  if (!step?.v || hidden()) return;
  const key = `${step.v.group}|${step.v.frets}|${$('board-scroll').clientWidth}`;
  if (key === scrolledTo) return;
  scrolledTo = key;
  const xs = step.v.frets.map(fretX);
  const scale = $('board').clientWidth / WIDTH;
  const scroller = $('board-scroll');
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const left = ((Math.min(...xs) + Math.max(...xs)) / 2) * scale - scroller.clientWidth / 2;
  scroller.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  // Com mudanças muito seguidas o browser pode perder um deslize suave: confirmar no fim.
  clearTimeout(scrollFallback);
  scrollFallback = setTimeout(() => scroller.scrollTo({ left, behavior: 'auto' }), 700);
}

function emptyFix() {
  const n = size();
  const fixed = state.exercise === 'C' && state.cmode === 'fixa';
  if (!fixed && !state.inversions[n].length) return { label: 'Ativar todas as inversões', reason: 'Nenhuma inversão está escolhida.' };
  const reason = `Nenhum desenho cabe numa abertura de ${state.limit[n]} trastos com estas escolhas.`;
  if (state.limit[n] < 7) return { label: `Aumentar o limite para ${state.limit[n] + 1}`, reason, limit: state.limit[n] + 1 };
  return { label: 'Ativar todas as inversões', reason };
}

function render() {
  const step = current();
  const n = size();
  const next = steps.length ? steps[(index + 1) % steps.length] : null;
  const shown = step ?? { root: state.root, type: state.type, v: null };

  $('chord').textContent = chordName(shown);
  $('counter').textContent = steps.length ? `${index + 1} / ${steps.length}` : '';
  $('detail').textContent = step?.v ? `${INVERSIONS[step.v.inv]} · ${stringsText(step.v.group)}` : 'Sem desenho';
  $('next').textContent = next?.v
    ? `A seguir: ${chordName(next)} · ${INVERSIONS[next.v.inv]} · ${stringsText(next.v.group)}`
    : next ? `A seguir: ${chordName(next)}` : '';

  const empty = !step?.v;
  $('empty').hidden = !empty;
  if (empty) {
    const fix = emptyFix();
    $('empty-text').textContent = fix.reason;
    $('empty-fix').textContent = fix.label;
  }
  $('missing').hidden = !(missing.length && steps.length);
  $('missing').textContent = `Sem desenho com este limite nas ${missing.map(stringsText).join(' e nas ')}.`;

  $('board').setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
  $('board').innerHTML = board(step);
  $('board').setAttribute('aria-label', step?.v && !hidden()
    ? step.v.frets.map((f, i) => `corda ${step.v.group[i]}, trasto ${f}`).join('; ')
    : 'Desenho escondido');

  const intervals = CHORDS[shown.type].intervals;
  $('legend').innerHTML = intervals
    .map((interval, i) => `<li class="degree-${i}">${DEGREES[i]} (${INTERVAL_NAMES[interval]})</li>`)
    .join('');
  $('dots').textContent = state.dots === 'nota' ? 'Bolinhas: notas' : 'Bolinhas: intervalos';

  for (const [id, value] of [['exercises', state.exercise], ['practice', state.practice]]) {
    for (const button of $(id).querySelectorAll('button')) {
      button.setAttribute('aria-pressed', button.dataset.value === value);
    }
  }
  $('root-label').textContent = state.exercise === 'C' ? 'Tom inicial' : 'Tom';
  $('group-field').hidden = state.exercise === 'B';
  $('zone-field').hidden = state.exercise !== 'B';
  $('zone-label').textContent = zones ? `Zona ${state.zone + 1} de ${zones}` : 'Sem zonas';
  $('zone-down').disabled = state.zone <= 0;
  $('zone-up').disabled = state.zone >= zones - 1;
  for (const el of document.querySelectorAll('[data-only="C"]')) el.hidden = state.exercise !== 'C';
  const fixed = state.exercise === 'C' && state.cmode === 'fixa';
  $('cinv-field').hidden = !fixed;
  $('inversions').hidden = fixed;

  $('reveal').hidden = state.practice !== 'adivinhar';
  $('reveal').disabled = revealed || empty;
  $('listen').disabled = empty;
  $('prev').disabled = $('forward').disabled = steps.length < 2;

  scrollToShape(step);
}

// Controlos que dependem do número de notas do acorde.
function fillChordControls() {
  const n = size();
  $('group').innerHTML = groups(n)
    .map((g, i) => `<option value="${i}">${g.join('-')}</option>`).join('');
  $('group').value = state.group[n];
  $('limit').value = state.limit[n];
  $('cinv').innerHTML = INVERSIONS.slice(0, n)
    .map((label, i) => `<option value="${i}">${label}</option>`).join('');
  $('cinv').value = state.cinv = Math.min(state.cinv, n - 1);
  $('inversions').innerHTML = '<legend>Inversões que entram</legend>' + INVERSIONS.slice(0, n)
    .map((label, i) => `<label class="check"><input type="checkbox" value="${i}"${state.inversions[n].includes(i) ? ' checked' : ''}>${label}</label>`)
    .join('');
}

function fillRoots() {
  $('root').innerHTML = ROOTS.map((_, i) => `<option value="${i}">${rootName(i, state.names)}</option>`).join('');
  $('root').value = state.root;
}

// ---------- Som ----------

let audioContext = null;
let listenGain = null;

// Só chamada a partir de um toque ou tecla (exigência do iPhone).
function audio() {
  if (!audioContext) {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state !== 'running') audioContext.resume();
  return audioContext;
}

// Corda beliscada (Karplus-Strong).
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

function listen() {
  const v = current()?.v;
  if (!v) return;
  const context = audio();
  listenGain?.disconnect();
  listenGain = context.createGain();
  listenGain.connect(context.destination);
  v.midis.forEach((midi, i) => {
    const when = context.currentTime + 0.05 + i * 0.07;
    pluck(context, listenGain, midi, when);
    // Ordens 4 a 6 têm a segunda corda à oitava; 1 a 3 em uníssono.
    pluck(context, listenGain, v.group[i] >= 4 ? midi + 12 : midi, when + 0.006, 3);
  });
}

// ---------- Metrónomo ----------

function click(when, accent) {
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.frequency.value = accent ? 1760 : 1100;
  gain.gain.setValueAtTime(accent ? 0.6 : 0.35, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
  oscillator.connect(gain).connect(metro.gain);
  oscillator.start(when);
  oscillator.stop(when + 0.06);
}

// Agenda os cliques no relógio do AudioContext; o temporizador só os vai pondo na fila.
function schedule() {
  const now = audioContext.currentTime;
  const ahead = document.hidden ? 1.5 : 0.12;
  if (metro.next < now) metro.next = now + 0.05;
  while (metro.next < now + ahead) {
    click(metro.next, metro.beat % 4 === 0);
    metro.queue.push({ time: metro.next, beat: metro.beat });
    metro.beat++;
    metro.next += 60 / state.bpm;
  }
}

// A parte visual segue o mesmo relógio.
function frame() {
  const now = audioContext.currentTime - (audioContext.outputLatency || 0);
  while (metro.queue.length && metro.queue[0].time <= now) onBeat(metro.queue.shift().beat);
  metro.frame = requestAnimationFrame(frame);
}

function showBeat(position, text) {
  [...$('beats').children].forEach((dot, i) => dot.classList.toggle('on', i === position));
  $('beat-text').textContent = text;
}

function onBeat(beat) {
  const position = beat % 4;
  if (beat < 4) return showBeat(position, `Contagem: ${position + 1}`);
  showBeat(position, `Tempo ${position + 1}`);
  if (position === 0) {
    if (beat === 4 || metro.fresh) metro.barsLeft = state.bars;
    else if (--metro.barsLeft <= 0) {
      metro.barsLeft = state.bars;
      goTo(index + 1);
    }
    metro.fresh = false;
    metro.barsLeft = Math.min(metro.barsLeft, state.bars);
  }
  if (position === 3 && metro.barsLeft === 1 && !metro.fresh) reveal();
}

async function keepAwake(session) {
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  if (!lock) return;
  if (metro === session) session.lock = lock;
  else lock.release();
}

function startMetronome() {
  const context = audio();
  const gain = context.createGain();
  gain.connect(context.destination);
  metro = { gain, next: context.currentTime + 0.1, beat: 0, queue: [], barsLeft: state.bars, fresh: false };
  revealed = false;
  render();
  schedule();
  metro.timer = setInterval(schedule, 25);
  metro.frame = requestAnimationFrame(frame);
  keepAwake(metro);
}

function stopMetronome() {
  clearInterval(metro.timer);
  cancelAnimationFrame(metro.frame);
  metro.gain.disconnect();
  metro.lock?.release();
  metro = null;
  showBeat(-1, '');
}

function toggleMetronome() {
  if (metro) stopMetronome();
  else startMetronome();
  $('metronome').setAttribute('aria-pressed', !!metro);
  $('metronome').textContent = metro ? 'Metrónomo ■' : 'Metrónomo ▶';
}

document.addEventListener('visibilitychange', () => {
  if (!metro) return;
  if (!document.hidden) {
    audio();
    keepAwake(metro);
  }
  schedule();
});

// ---------- Eventos ----------

function setBpm(value) {
  state.bpm = Math.max(40, Math.min(200, value));
  $('bpm').value = state.bpm;
  $('bpm-value').textContent = state.bpm;
}

const onClick = (id, handler) => $(id).addEventListener('click', handler);
const onChange = (id, handler) => $(id).addEventListener('change', (e) => handler(e.target.value, e.target));

for (const [id, key, after] of [['exercises', 'exercise', rebuild], ['practice', 'practice', () => { revealed = false; render(); }]]) {
  $(id).addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || state[key] === button.dataset.value) return;
    state[key] = button.dataset.value;
    after();
  });
}

// Qualquer opção que mude a sequência.
function option(id, apply) {
  onChange(id, (value, el) => {
    apply(value, el);
    rebuild();
  });
}

option('root', (v) => { state.root = +v; });
option('type', (v) => { state.type = v; fillChordControls(); });
option('group', (v) => { state.group[size()] = +v; });
option('tuning', (v) => { state.tuning = v; });
option('limit', (v) => { state.limit[size()] = +v; });
option('direction', (v) => { state.direction = +v; });
option('cmode', (v) => { state.cmode = v; });
option('cinv', (v) => { state.cinv = +v; });
option('inversions', () => {
  state.inversions[size()] = [...$('inversions').querySelectorAll('input:checked')].map((el) => +el.value);
});

onChange('names', (value) => { state.names = value; fillRoots(); render(); });
onChange('bars', (value) => { state.bars = +value; });
$('bpm').addEventListener('input', (e) => setBpm(+e.target.value));
onClick('bpm-down', () => setBpm(state.bpm - 5));
onClick('bpm-up', () => setBpm(state.bpm + 5));
onClick('dots', () => { state.dots = state.dots === 'nota' ? 'intervalo' : 'nota'; render(); });
onClick('zone-down', () => { state.zone--; rebuild(); });
onClick('zone-up', () => { state.zone++; rebuild(); });
onClick('prev', () => move(-1));
onClick('forward', () => move(1));
onClick('reveal', reveal);
onClick('listen', listen);
onClick('metronome', toggleMetronome);
onClick('empty-fix', () => {
  const n = size();
  const fix = emptyFix();
  if (fix.limit) state.limit[n] = fix.limit;
  else state.inversions[n] = Array.from({ length: n }, (_, i) => i);
  fillChordControls();
  rebuild();
});

// Um clique com rato ou dedo não deixa o foco preso no botão: o espaço continua a ser "Mostrar".
document.addEventListener('click', (e) => {
  if (e.detail) e.target.closest('button')?.blur();
});

document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('select, input:not([type="checkbox"])')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (e.target.id === 'board-scroll') return; // as setas deslizam a escala
    e.preventDefault();
    move(e.key === 'ArrowLeft' ? -1 : 1);
  } else if (e.key === ' ' && state.practice === 'adivinhar') {
    // Com foco por teclado num controlo, o espaço continua a ativá-lo.
    if (e.target.matches('button:focus-visible, summary:focus-visible, input:focus-visible')) return;
    e.preventDefault();
    reveal();
  }
});

addEventListener('resize', () => scrollToShape(current()));

$('type').innerHTML = [[3, 'Tríades'], [4, 'Tétrades']]
  .map(([n, label]) => `<optgroup label="${label}">${Object.entries(CHORDS)
    .filter(([key]) => chordSize(key) === n)
    .map(([key, chord]) => `<option value="${key}">${chord.label}</option>`).join('')}</optgroup>`)
  .join('');
// O browser pode repor valores antigos nos formulários; o estado manda.
$('type').value = state.type;
$('tuning').value = state.tuning;
$('names').value = state.names;
$('direction').value = state.direction;
$('cmode').value = state.cmode;
$('bars').value = state.bars;
setBpm(state.bpm);
fillRoots();
fillChordControls();
rebuild();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
    // Uma app instalada pode ficar aberta dias: procurar versão nova ao voltar.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    });
  });
}
