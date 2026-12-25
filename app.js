import {
  CHORDS, ROOTS, TUNINGS, MAX_FRET, INTERVAL_NAMES, groups, chordSize, defaultLimit,
  spell, noteName, rootName, sequenceA, sequenceB, sequenceC, randomPool, randomStep, randomFix,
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
  names: 'solfejo', dots: 'nota',
  // Parâmetros do exercício D.
  random: {
    roots: ROOTS.map((_, i) => i),
    types: ['maj', 'min'],
    groups: [...groups(3), ...groups(4)].map((g) => g.join('')),
    inversions: [0, 1, 2, 3],
    from: 0,
    to: MAX_FRET,
  },
};

let steps = [];
let index = 0;
let revealed = false;
let zones = 0;
let missing = [];
let scrolledTo = '';
let scrollFallback = 0;
let pool = []; // D: acordes possíveis

const size = () => chordSize(state.type);
const current = () => steps[index] ?? null;
const hidden = () => state.practice === 'adivinhar' && !revealed;
const chordName = (s) => rootName(s.root, state.names) + CHORDS[s.type].suffix;
// Hífen inseparável: "3-2-1" nunca parte a meio.
const stringsText = (group) => `cordas ${group.join('\u2011')}`;

// ---------- Sequência ----------

function rebuild() {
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
  if (state.exercise === 'D') {
    pool = randomPool(randomParams());
    const first = randomStep(pool, null, Math.random);
    steps = first ? [first] : []; // goTo sorteia o resto
  } else if (state.exercise === 'A') steps = sequenceA(options);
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

const randomParams = () => ({ ...state.random, tuning: state.tuning, limit: state.limit });
const total = () => pool.reduce((sum, c) => sum + c.shapes.length, 0);

function goTo(i) {
  if (state.exercise === 'D') {
    // O historial não dá a volta nem acaba; o passo seguinte é sorteado já, para o "A seguir".
    index = total() > 1 ? Math.max(0, i) : 0;
    while (steps.length && steps.length < index + 2) steps.push(randomStep(pool, steps.at(-1), Math.random));
  } else {
    index = steps.length ? (i + steps.length) % steps.length : 0;
  }
  revealed = false;
  render();
}

function move(delta) {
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
  const group = step?.v?.group ?? ('BD'.includes(state.exercise) ? [] : groups(size())[state.group[size()]]);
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

const FIXES = {
  roots: ['Nenhum tom está escolhido.', 'Escolher todos os tons'],
  types: ['Nenhum tipo de acorde está escolhido.', 'Escolher maior e menor'],
  groups: ['Nenhum grupo de cordas escolhido serve estes acordes.', 'Escolher todos os grupos'],
  inversions: ['As inversões escolhidas não dão nenhum desenho.', 'Ativar todas as inversões'],
  zone: ['Nenhum desenho cabe nesta zona da escala.', 'Usar toda a escala (0 a 22)'],
  limit: ['Nenhum desenho cabe nesta abertura com estas escolhas.', 'Aumentar a abertura'],
};

function emptyFix() {
  if (state.exercise === 'D') {
    const { cause, patch } = randomFix(randomParams());
    let [reason, label] = FIXES[cause];
    if (cause === 'limit') {
      const values = [...new Set(state.random.types.map(chordSize))]
        .map((size) => `${patch.limit[size]} nas ${size === 3 ? 'tríades' : 'tétrades'}`);
      label = `Abertura: ${values.join(' e ')}${'from' in patch ? ', em toda a escala' : ''}`;
    }
    return { reason, label, patch };
  }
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
  const random = state.exercise === 'D';
  const count = random ? total() : steps.length;
  const next = count > (random ? 1 : 0) ? steps[(index + 1) % steps.length] : null;
  const shown = step ?? { root: state.root, type: state.type, v: null };

  $('chord').textContent = random && !step ? 'Sem acorde' : chordName(shown);
  $('counter').textContent = !count ? ''
    : random ? `Acorde ${index + 1} · ${count} ${count === 1 ? 'desenho' : 'desenhos'}`
      : `${index + 1} / ${count}`;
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
  $('legend').innerHTML = (random && !step ? [] : intervals)
    .map((interval, i) => `<li class="degree-${i}">${DEGREES[i]} (${INTERVAL_NAMES[interval]})</li>`)
    .join('');
  $('dots').textContent = state.dots === 'nota' ? 'Bolinhas: notas' : 'Bolinhas: intervalos';

  for (const [id, value] of [['exercises', state.exercise], ['practice', state.practice]]) {
    for (const button of $(id).querySelectorAll('button')) {
      button.setAttribute('aria-pressed', button.dataset.value === value);
    }
  }
  $('root-label').textContent = state.exercise === 'C' ? 'Tom inicial' : 'Tom';
  $('quick').hidden = random;
  $('random').hidden = !random;
  $('limit-field').hidden = random; // no D está nos parâmetros, um por tipo
  if (random) renderRandom();
  $('group-field').hidden = state.exercise === 'B';
  $('zone-field').hidden = state.exercise !== 'B';
  $('zone-label').textContent = zones ? `Zona ${state.zone + 1} de ${zones}` : 'Sem zonas';
  $('zone-down').disabled = state.zone <= 0;
  $('zone-up').disabled = state.zone >= zones - 1;
  for (const el of document.querySelectorAll('[data-only="C"]')) el.hidden = state.exercise !== 'C';
  const fixed = state.exercise === 'C' && state.cmode === 'fixa';
  $('cinv-field').hidden = !fixed;
  $('inversions').hidden = fixed || random;

  $('reveal').hidden = state.practice !== 'adivinhar';
  $('reveal').disabled = revealed || empty;
  $('listen').disabled = empty;
  $('prev').disabled = random ? index === 0 : count < 2;
  $('forward').disabled = count < 2;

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

// ---------- Parâmetros do D ----------

// Que botões existem em cada parâmetro; só aparecem os que servem os tipos escolhidos.
const PARAMS = {
  roots: ROOTS.map((_, i) => i),
  types: Object.keys(CHORDS),
  groups: [...groups(3), ...groups(4)].map((g) => g.join('')),
  inversions: [0, 1, 2, 3],
};
const chosenSizes = () => [...new Set(state.random.types.map(chordSize))].sort();

function visibleValues(key) {
  const sizes = chosenSizes();
  if (key === 'groups') return PARAMS.groups.filter((g) => sizes.includes(g.length));
  if (key === 'inversions') return PARAMS.inversions.filter((i) => !sizes.length || i < Math.max(...sizes));
  return PARAMS[key];
}

function paramLabel(key, value) {
  if (key === 'roots') return rootName(value, state.names);
  if (key === 'types') return CHORDS[value].label;
  if (key === 'groups') return value.split('').join('\u2011');
  return INVERSIONS[value];
}

function summary() {
  const { roots, types, from, to } = state.random;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const names = types.map((t) => CHORDS[t].label.replace(/^[MD]/, (c) => c.toLowerCase()));
  const picked = (key) => visibleValues(key).filter((v) => state.random[key].includes(v)).length;
  const parts = [
    roots.length === 1 ? rootName(roots[0], state.names) : plural(roots.length, 'tom', 'tons'),
    types.length && types.length <= 2 ? names.join(' e ') : plural(types.length, 'tipo', 'tipos'),
  ];
  if (types.length) parts.push(plural(picked('groups'), 'grupo', 'grupos'));
  if (picked('inversions') < visibleValues('inversions').length) parts.push(plural(picked('inversions'), 'inversão', 'inversões'));
  if (from > 0 || to < MAX_FRET) parts.push(`trastos ${from}–${to}`);
  return parts.join(', ');
}

function buildRandom() {
  for (const key of Object.keys(PARAMS)) {
    $(`p-${key}`).querySelector('.chips').innerHTML = PARAMS[key]
      .map((value) => `<button type="button" data-value="${value}"></button>`).join('');
  }
  const frets = Array.from({ length: MAX_FRET + 1 }, (_, f) => `<option value="${f}">${f}</option>`).join('');
  $('from').innerHTML = $('to').innerHTML = frets;
  for (const n of [3, 4]) $(`limit${n}`).innerHTML = $('limit').innerHTML;
}

function renderRandom() {
  for (const key of Object.keys(PARAMS)) {
    const visible = visibleValues(key);
    for (const button of $(`p-${key}`).querySelectorAll('.chips button')) {
      const value = key === 'roots' || key === 'inversions' ? +button.dataset.value : button.dataset.value;
      button.hidden = !visible.includes(value);
      button.textContent = paramLabel(key, value);
      button.setAttribute('aria-pressed', state.random[key].includes(value));
    }
  }
  $('no-groups').hidden = state.random.types.length > 0;
  $('from').value = state.random.from;
  $('to').value = state.random.to;
  for (const n of [3, 4]) {
    $(`limit${n}`).value = state.limit[n];
    $(`limit${n}-field`).hidden = !chosenSizes().includes(n);
  }
  $('summary').textContent = summary();
}

for (const key of Object.keys(PARAMS)) {
  $(`p-${key}`).addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    let chosen = state.random[key];
    if (button.dataset.all) {
      // "Todos" e "Nenhum" só mexem no que está à vista.
      const visible = visibleValues(key);
      chosen = chosen.filter((v) => !visible.includes(v));
      if (button.dataset.all === 'sim') chosen = chosen.concat(visible);
    } else {
      const value = PARAMS[key].find((v) => String(v) === button.dataset.value);
      chosen = chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
    }
    state.random[key] = PARAMS[key].filter((v) => chosen.includes(v));
    rebuild();
  });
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

// ---------- Eventos ----------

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
// A zona nunca fica ao contrário: o outro extremo acompanha.
option('from', (v) => { state.random.from = +v; state.random.to = Math.max(state.random.to, +v); });
option('to', (v) => { state.random.to = +v; state.random.from = Math.min(state.random.from, +v); });
option('limit3', (v) => { state.limit[3] = +v; fillChordControls(); });
option('limit4', (v) => { state.limit[4] = +v; fillChordControls(); });
option('direction', (v) => { state.direction = +v; });
option('cmode', (v) => { state.cmode = v; });
option('cinv', (v) => { state.cinv = +v; });
option('inversions', () => {
  state.inversions[size()] = [...$('inversions').querySelectorAll('input:checked')].map((el) => +el.value);
});

onChange('names', (value) => { state.names = value; fillRoots(); render(); });
onClick('dots', () => { state.dots = state.dots === 'nota' ? 'intervalo' : 'nota'; render(); });
onClick('zone-down', () => { state.zone--; rebuild(); });
onClick('zone-up', () => { state.zone++; rebuild(); });
onClick('prev', () => move(-1));
onClick('forward', () => move(1));
onClick('reveal', reveal);
onClick('listen', listen);
onClick('empty-fix', () => {
  const n = size();
  const fix = emptyFix();
  if (fix.patch) {
    const { limit, ...patch } = fix.patch;
    Object.assign(state.random, patch);
    Object.assign(state.limit, limit);
  } else if (fix.limit) state.limit[n] = fix.limit;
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
fillRoots();
fillChordControls();
buildRandom();
rebuild();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
    // Uma app instalada pode ficar aberta dias: procurar versão nova ao voltar.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    });
  });
}
