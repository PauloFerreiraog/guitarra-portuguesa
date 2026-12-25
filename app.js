import {
  CHORDS, ROOTS, TUNINGS, MAX_FRET, INTERVAL_NAMES, groups, chordSize, defaultLimit,
  DEFAULT_ZONE, spell, noteName, rootName, sequenceA, sequenceB, sequenceC, sequenceFix,
  randomPool, randomStep, randomFix,
} from './music.js';

const $ = (id) => document.getElementById(id);
const INVERSIONS = ['Fundamental', '1.ª inversão', '2.ª inversão', '3.ª inversão'];

const state = {
  exercise: 'A', root: 0, type: 'maj', tuning: 'lisboa',
  group: { 3: 3, 4: 2 }, // índice em groups(); por defeito as cordas mais agudas
  limit: { 3: defaultLimit('maj'), 4: defaultLimit('maj7') },
  inversions: { 3: [0, 1, 2], 4: [0, 1, 2, 3] },
  zone: 0, direction: 5, cmode: 'proxima', cinv: 0,
  names: 'solfejo', dots: 'nota',
  frets: { ...DEFAULT_ZONE }, // "Do trasto" e "Ao trasto": um só valor para os quatro exercícios
  // Parâmetros do exercício D.
  random: {
    roots: ROOTS.map((_, i) => i),
    types: ['maj', 'min'],
    groups: [...groups(3), ...groups(4)].map((g) => g.join('')),
    inversions: [0, 1, 2, 3],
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
const chordName = (s) => rootName(s.root, state.names) + CHORDS[s.type].suffix;
// Hífen inseparável: "3-2-1" nunca parte a meio.
const stringsText = (group) => `cordas ${group.join('\u2011')}`;

// ---------- Sequência ----------

// Parâmetros dos exercícios A, B e C.
function options() {
  const n = size();
  return {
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
    ...state.frets,
  };
}

function rebuild() {
  missing = [];
  if (state.exercise === 'D') {
    pool = randomPool(randomParams());
    const first = randomStep(pool, null, Math.random);
    steps = first ? [first] : []; // goTo sorteia o resto
  } else if (state.exercise === 'A') steps = sequenceA(options());
  else if (state.exercise === 'B') {
    const result = sequenceB(options());
    steps = result.steps;
    zones = result.zones;
    missing = result.missing;
    state.zone = result.zone;
  } else {
    steps = sequenceC(options());
    if (steps.every((s) => !s.v)) steps = [];
  }
  goTo(0);
}

const randomParams = () => ({ ...state.random, ...state.frets, tuning: state.tuning, limit: state.limit });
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
  if (revealed) return;
  revealed = true;
  render();
}

// ---------- Desenho ----------

const MARKED = [3, 5, 7, 9, 12, 15, 17, 19, 21];
const OPEN_WIDTH = 42; // coluna fixa: nomes das cordas e cordas soltas
const FOOT = 28; // números dos trastos
const EDGE = 4; // folga acima da 1.ª corda e abaixo da 6.ª, para as marcas não tocarem na borda

// Forma por grau (a cor não é a única pista): quadrado, círculo, losango, hexágono.
function mark(tone, x, y, r) {
  const cls = `class="degree-${tone}"`;
  if (tone === 0) return `<rect ${cls} x="${x - r * 0.9}" y="${y - r * 0.9}" width="${r * 1.8}" height="${r * 1.8}" rx="${r * 0.22}"/>`;
  if (tone === 1) return `<circle ${cls} cx="${x}" cy="${y}" r="${r}"/>`;
  const points = tone === 2
    ? [[0, -1.12], [1.12, 0], [0, 1.12], [-1.12, 0]]
    : [[-0.55, -0.96], [0.55, -0.96], [1.1, 0], [0.55, 0.96], [-0.55, 0.96], [-1.1, 0]];
  return `<polygon ${cls} points="${points.map(([px, py]) => `${x + px * r},${y + py * r}`).join(' ')}"/>`;
}

// Com a zona até ao 12, o braço acaba no 12 e as casas crescem.
const lastFret = () => (state.frets.to <= 12 ? 12 : MAX_FRET);

// Medidas em píxeis reais. Só dependem do espaço e das escolhas, nunca do desenho atual:
// assim o tamanho não muda de acorde para acorde nem denuncia a posição.
function metrics() {
  const scroller = $('board-scroll');
  const width = scroller.clientWidth || 300;
  // clientHeight já desconta a barra de deslize, quando o browser lhe reserva espaço.
  const gap = Math.max(22, Math.min(56, (scroller.clientHeight - FOOT - 2 * EDGE) / 6));
  // Deitado cabe o máximo de trastos (o braço inteiro, se der); em pé as marcas são maiores.
  // Nunca tão grandes que o desenho mais aberto não caiba no ecrã.
  const sizes = state.exercise === 'D' ? state.random.types.map(chordSize) : [size()];
  const reach = Math.max(4, ...sizes.map((n) => state.limit[n]));
  const smallest = innerWidth > innerHeight ? 34 : Math.min(44, width / (reach + 0.3));
  const last = lastFret();
  const fret = Math.max(smallest, Math.min(last === MAX_FRET ? 72 : 110, (width - 8) / last));
  const r = Math.min(fret * 0.44, gap * 0.45, 26); // 0.44: o losango cabe inteiro no 1.º trasto
  return { gap, fret, r, last, height: gap * 6 + 2 * EDGE + FOOT, width: fret * last + 8 };
}

const stringY = (s, m) => EDGE + m.gap * (s - 0.5);
const fretX = (f, m) => (f - 0.5) * m.fret; // trasto 0 é desenhado na coluna fixa

// Ordens duplas: 1 a 3 de aço em uníssono; 4 a 6 um bordão de bronze e a corda fina à oitava.
function course(s, x1, x2, m, dim) {
  const y = stringY(s, m);
  const wires = s >= 4
    ? [[-2.5, 1 + (s - 3) * 0.5, '#555'], [2.5, 0.8, '#999']]
    : [[-2, 0.8, '#777'], [2, 0.8, '#777']];
  return wires.map(([offset, w, color]) =>
    `<line x1="${x1}" x2="${x2}" y1="${y + offset}" y2="${y + offset}" stroke="${color}" stroke-width="${w}" opacity="${dim ? 0.25 : 0.95}"/>`).join('');
}

function dot(step, i, x, y, m) {
  const tone = step.v.tones[i];
  const label = state.dots === 'nota'
    ? noteName(spell(step.root, step.type)[tone], state.names)
    : INTERVAL_NAMES[CHORDS[step.type].intervals[tone]];
  const font = Math.max(12, m.r * (label.length > 2 ? 0.78 : 0.98));
  return `<g class="dot">${mark(tone, x, y, m.r)}<text x="${x}" y="${y + 1}" style="font-size:${font}px">${label}</text></g>`;
}

function drawBoard(step) {
  const m = metrics();
  const group = step?.v?.group ?? ('BD'.includes(state.exercise) ? [] : groups(size())[state.group[size()]]);
  const dim = (s) => group.length > 0 && !group.includes(s);
  const shape = revealed ? step?.v : null;
  const bottom = m.gap * 6 + 2 * EDGE;
  let board = '';
  let open = '';
  for (const f of MARKED.filter((f) => f <= m.last)) {
    for (const y of f === 12 ? [2, 4] : [3]) board += `<circle cx="${fretX(f, m)}" cy="${EDGE + m.gap * y}" r="${Math.min(9, m.fret * 0.14)}" fill="#e3e3e3"/>`;
  }
  for (let f = 0; f <= m.last; f++) {
    if (f) board += `<rect x="${f * m.fret - 1}" y="${stringY(1, m)}" width="2" height="${m.gap * 5}" fill="#bbb"/>`;
    // Só os trastos marcados levam número.
    if (MARKED.includes(f)) board += `<text class="number" x="${fretX(f, m)}" y="${bottom + FOOT / 2}">${f}</text>`;
  }
  open += `<text class="number" x="${OPEN_WIDTH / 2 - 2}" y="${bottom + FOOT / 2}">0</text>`;
  board += `<rect x="0" y="${stringY(1, m)}" width="4" height="${m.gap * 5}" fill="#333"/>`;
  for (let s = 1; s <= 6; s++) {
    const y = stringY(s, m);
    board += course(s, 0, m.width, m, dim(s));
    const i = shape ? shape.group.indexOf(s) : -1;
    if (i >= 0 && shape.frets[i] === 0) {
      open += dot(step, i, OPEN_WIDTH / 2 - 2, y, { ...m, r: Math.min(m.r, 16.5) });
    } else {
      open += `<g opacity="${dim(s) ? 0.65 : 1}"><rect x="3" y="${y - 11}" width="32" height="22" fill="none"/>`
        + `<text class="string-name" x="19" y="${y + 1}">${openName(TUNINGS[state.tuning][s - 1] % 12)}</text></g>`;
    }
  }
  if (shape) {
    shape.frets.forEach((f, i) => {
      if (f > 0) board += dot(step, i, fretX(f, m), stringY(shape.group[i], m), m);
    });
  }
  for (const [id, width, content] of [['open', OPEN_WIDTH, open], ['board', m.width, board]]) {
    $(id).setAttribute('width', width);
    $(id).setAttribute('height', m.height);
    $(id).innerHTML = content;
  }
}

function openName(pc) {
  return noteName(spell(pc, 'maj')[0], state.names);
}

function scrollToShape(step) {
  const scroller = $('board-scroll');
  clearTimeout(scrollFallback);
  if (!scroller.clientWidth) return;
  // Escondido, a escala volta à pestana: a posição não pode dar pistas.
  if (!step?.v || !revealed) {
    scrolledTo = '';
    const home = () => scroller.scrollTo({ left: 0, behavior: 'auto' });
    home();
    scrollFallback = setTimeout(home, 100); // um deslize em curso pode sobrepor-se ao primeiro
    return;
  }
  const m = metrics();
  const key = `${step.v.group}|${step.v.frets}|${scroller.clientWidth}|${m.fret}`;
  const fretted = step.v.frets.filter((f) => f > 0);
  const xs = (fretted.length ? fretted : [1]).map((f) => fretX(f, m));
  const left = Math.max(0, Math.min((Math.min(...xs) + Math.max(...xs)) / 2 - scroller.clientWidth / 2, m.width - scroller.clientWidth));
  if (key === scrolledTo) return;
  scrolledTo = key;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  scroller.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  // Com mudanças muito seguidas o browser pode perder um deslize suave: confirmar no fim.
  scrollFallback = setTimeout(() => scroller.scrollTo({ left, behavior: 'auto' }), 500);
}

// Só o que muda em relação ao acorde atual.
function nextText(step, next) {
  if (!next) return '';
  const parts = [];
  if (!step || next.root !== step.root || next.type !== step.type) parts.push(chordName(next));
  if (next.v && next.v.inv !== step?.v?.inv) parts.push(INVERSIONS[next.v.inv]);
  if (next.v && String(next.v.group) !== String(step?.v?.group)) parts.push(stringsText(next.v.group));
  return `A seguir: ${parts.join(' · ') || 'outra posição'}`;
}

const FIXES = {
  roots: ['Nenhum tom está escolhido.', 'Escolher todos os tons'],
  types: ['Nenhum tipo de acorde está escolhido.', 'Escolher maior e menor'],
  groups: ['Nenhum grupo de cordas escolhido serve estes acordes.', 'Escolher todos os grupos'],
  inversions: ['As inversões escolhidas não dão nenhum desenho.', 'Ativar todas as inversões'],
  zone: ['', 'Usar toda a escala (0 a 22)'],
  limit: ['Nenhum desenho cabe nesta abertura com estas escolhas.', 'Aumentar a abertura'],
};

const zoneText = () => `entre os trastos ${state.frets.from} e ${state.frets.to}`;

// O aviso do ecrã de escolha: o que falta, porquê, e o botão que resolve. null se não faltar nada.
function notice() {
  if (state.exercise === 'D') {
    if (steps.length) return null;
    const { cause, patch } = randomFix(randomParams());
    let [reason, label] = FIXES[cause];
    if (cause === 'zone') reason = `Nenhum desenho cabe ${zoneText()}.`;
    if (cause === 'limit') {
      const values = [...new Set(state.random.types.map(chordSize))]
        .map((size) => `${patch.limit[size]} nas ${size === 3 ? 'tríades' : 'tétrades'}`);
      label = `Abertura: ${values.join(' e ')}${'from' in patch ? ', em toda a escala' : ''}`;
    }
    return { reason, label, patch };
  }
  const o = options();
  const fix = sequenceFix(state.exercise, o);
  if (!fix) return null;
  const { cause, patch } = fix;
  if (cause === 'inversions' && !o.inversions.length && !(state.exercise === 'C' && state.cmode === 'fixa')) {
    return { reason: 'Nenhuma inversão está escolhida.', label: FIXES.inversions[1], patch };
  }
  const gaps = steps.filter((s) => !s.v).length;
  const what = !steps.length ? 'Nenhum desenho cabe'
    : state.exercise === 'B' ? `Sem desenho nas ${missing.map(stringsText).join(' e nas ')}`
      : `${gaps} dos 12 tons ${gaps === 1 ? 'fica' : 'ficam'} sem desenho`;
  const opening = `numa abertura de ${o.limit} trastos`;
  const why = cause === 'zone' ? zoneText()
    : cause === 'inversions' ? 'com estas inversões'
      : 'from' in patch ? `${zoneText()} ${opening}` : opening;
  const label = cause === 'zone' ? FIXES.zone[1]
    : cause === 'inversions' ? FIXES.inversions[1]
      : `Aumentar o limite para ${patch.limit}${'from' in patch ? ', em toda a escala' : ''}`;
  return { reason: `${what} ${why}.`, label, patch };
}

function render() {
  if ($('play').hidden) renderChoose();
  else renderPlay();
}

function press(id, value) {
  for (const button of $(id).querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button.dataset.value === value);
  }
}

// Ecrã de escolha: só os parâmetros do exercício escolhido, e se dá algum desenho.
function renderChoose() {
  const random = state.exercise === 'D';
  press('exercises', state.exercise);
  press('dots', state.dots);
  $('root-label').textContent = state.exercise === 'C' ? 'Tom inicial' : 'Tom';
  $('quick').hidden = random;
  $('options').hidden = random;
  $('random').hidden = !random;
  if (random) renderRandom();
  $('from').value = state.frets.from;
  $('to').value = state.frets.to;
  $('group-field').hidden = state.exercise === 'B';
  $('zone-field').hidden = state.exercise !== 'B';
  $('zone-label').textContent = zones ? `Zona ${state.zone + 1} de ${zones}` : 'Sem zonas';
  $('zone-down').disabled = state.zone <= 0;
  $('zone-up').disabled = state.zone >= zones - 1;
  for (const el of document.querySelectorAll('[data-only="C"]')) el.hidden = state.exercise !== 'C';
  const fixed = state.exercise === 'C' && state.cmode === 'fixa';
  $('cinv-field').hidden = !fixed;
  $('inversions').hidden = fixed;

  // Sem nenhum desenho não se começa; com alguns em falta, começa-se e o aviso fica.
  const empty = !steps.length;
  const fix = notice();
  $('notice').hidden = !fix;
  if (fix) {
    $('notice-text').textContent = fix.reason;
    $('notice-fix').textContent = fix.label;
    $('notice-fix').classList.toggle('primary', empty);
  }
  $('start').disabled = empty;
}

// Ecrã de prática: o acorde, a escala e o que se toca.
function renderPlay() {
  const step = current();
  const random = state.exercise === 'D';
  const count = random ? total() : steps.length;
  const next = count > 1 ? steps[(index + 1) % steps.length] : null;

  $('chord').textContent = chordName(step);
  // As cordas só se escrevem quando o desenho não as mostra.
  $('detail').textContent = !step.v ? 'Sem desenho nesta abertura'
    : INVERSIONS[step.v.inv] + (revealed ? '' : ` · ${stringsText(step.v.group)}`);
  $('next').textContent = nextText(step, next);

  $('board').setAttribute('aria-label', step.v && revealed
    ? step.v.frets.map((f, i) => `corda ${step.v.group[i]}, trasto ${f}`).join('; ')
    : 'Desenho escondido');

  $('reveal').hidden = revealed || !step.v;
  $('listen').disabled = !step.v;
  $('prev').disabled = random ? index === 0 : count < 2;
  $('forward').disabled = count < 2;

  // Por fim: os textos acima já definiram a altura que sobra para a escala.
  drawBoard(step);
  scrollToShape(step);
}

// ---------- Os dois ecrãs ----------

const EXERCISES = { A: 'Pela escala', B: 'Pelas cordas', C: 'Ciclo', D: 'Aleatório' };
let chooseScroll = [0, 0];
const scrollers = () => [document.querySelector('.choose-body'), $('settings')];

// Sempre uma sessão nova, desde o primeiro acorde. Uma escolha vazia não começa.
function enter() {
  if (!$('play').hidden || !steps.length) return;
  $('install-help').close(); // o avançar do browser pode chegar com as instruções abertas
  chooseScroll = scrollers().map((el) => el.scrollTop);
  $('choose').hidden = true;
  $('play').hidden = false;
  scrolledTo = '';
  rebuild();
  $('card').focus({ preventScroll: true });
  $('announce').textContent = `A praticar: exercício ${state.exercise}, ${EXERCISES[state.exercise]}.`;
}

function leave() {
  if ($('play').hidden) return;
  clearTimeout(scrollFallback);
  listenGain?.disconnect();
  $('play').hidden = true;
  $('choose').hidden = false;
  render();
  scrollers().forEach((el, i) => { el.scrollTop = chooseScroll[i]; });
  $('start').focus({ preventScroll: true });
  $('announce').textContent = 'Escolher o exercício.';
}

// O voltar do telemóvel sai do exercício: a prática tem a sua entrada no historial.
function start() {
  enter();
  if (!$('play').hidden && !history.state?.play) history.pushState({ play: true }, '');
}

function finish() {
  if ($('play').hidden) return; // um segundo toque não pode recuar para fora da app
  leave();
  if (history.state?.play) history.back();
}

addEventListener('popstate', (e) => (e.state?.play ? enter() : leave()));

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

function buildRandom() {
  for (const key of Object.keys(PARAMS)) {
    $(`p-${key}`).querySelector('.chips').innerHTML = PARAMS[key]
      .map((value) => `<button type="button" data-value="${value}"></button>`).join('');
  }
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
  for (const n of [3, 4]) {
    $(`limit${n}`).value = state.limit[n];
    $(`limit${n}-field`).hidden = !chosenSizes().includes(n);
  }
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

// ---------- Instalar ----------

// Chrome, Edge e Samsung avisam com beforeinstallprompt. No iPhone e no iPad não há aviso:
// o botão explica o caminho, só nos browsers que o têm (nos outros não fazia nada).
const ua = navigator.userAgent;
// O iPad apresenta-se como um Mac com ecrã tátil.
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
// Safari, ou Chrome, Edge e Firefox a partir do iOS 16.4; as janelas dentro de outras apps não.
const [, major = 99, minor = 0] = ua.match(/ OS (\d+)_(\d+)/) ?? [];
const iosCanAdd = ios && (/Version\/.+Safari\//.test(ua)
  || (/CriOS|EdgiOS|FxiOS/.test(ua) && (major > 16 || (major == 16 && minor >= 4))));
let installEvent = null;
let installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function offerInstall() {
  $('install').hidden = installed || !(installEvent || iosCanAdd);
}

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // o convite passa a ser o nosso botão
  installEvent = e;
  offerInstall();
});
addEventListener('appinstalled', () => {
  installed = true;
  installEvent = null;
  offerInstall();
});
$('install').addEventListener('click', () => {
  if (!installEvent) return $('install-help').showModal();
  // O evento só serve uma vez: aceite ou recusado, o botão sai até chegar outro.
  installEvent.prompt();
  installEvent = null;
  offerInstall();
});
offerInstall();

// ---------- Eventos ----------

const onClick = (id, handler) => $(id).addEventListener('click', handler);
const onChange = (id, handler) => $(id).addEventListener('change', (e) => handler(e.target.value, e.target));

const SWITCHES = [
  ['exercises', 'exercise', rebuild],
  ['dots', 'dots', render],
];
for (const [id, key, after] of SWITCHES) {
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
option('from', (v) => { state.frets.from = +v; state.frets.to = Math.max(state.frets.to, +v); });
option('to', (v) => { state.frets.to = +v; state.frets.from = Math.min(state.frets.from, +v); });
option('limit3', (v) => { state.limit[3] = +v; fillChordControls(); });
option('limit4', (v) => { state.limit[4] = +v; fillChordControls(); });
option('direction', (v) => { state.direction = +v; });
option('cmode', (v) => { state.cmode = v; });
option('cinv', (v) => { state.cinv = +v; });
option('inversions', () => {
  state.inversions[size()] = [...$('inversions').querySelectorAll('input:checked')].map((el) => +el.value);
});

onChange('names', (value) => { state.names = value; fillRoots(); render(); });
onClick('zone-down', () => { state.zone--; rebuild(); });
onClick('zone-up', () => { state.zone++; rebuild(); });
onClick('prev', () => move(-1));
onClick('forward', () => move(1));
onClick('reveal', reveal);
onClick('listen', listen);
onClick('start', start);
onClick('exit', finish);
onClick('notice-fix', () => {
  const n = size();
  const { from, to, limit, inversions, ...rest } = notice().patch;
  if (from !== undefined) state.frets = { from, to };
  if (state.exercise === 'D') {
    // No D a abertura vem por número de notas e o resto são parâmetros do sorteio.
    Object.assign(state.limit, limit);
    Object.assign(state.random, rest, inversions && { inversions });
  } else {
    if (limit) state.limit[n] = limit;
    if (inversions) state.inversions[n] = inversions;
  }
  fillChordControls();
  rebuild();
});

// Um clique com rato ou dedo não deixa o foco preso no botão: o espaço continua a ser "Mostrar".
document.addEventListener('click', (e) => {
  if (e.detail) e.target.closest('button')?.blur();
});

document.addEventListener('keydown', (e) => {
  if ($('play').hidden) return;
  if (e.key === 'Escape') { finish(); return; }
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('select, input:not([type="checkbox"])')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (e.target.id === 'board-scroll') return; // as setas deslizam a escala
    e.preventDefault();
    move(e.key === 'ArrowLeft' ? -1 : 1);
  } else if (e.key === ' ') {
    // Com foco por teclado num controlo, o espaço continua a ativá-lo.
    if (e.target.matches('button:focus-visible, input:focus-visible')) return;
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
let touch = null;
$('card').addEventListener('pointerdown', (e) => { touch = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; });
$('card').addEventListener('pointerup', (e) => {
  if (!touch) return;
  const dx = e.clientX - touch[0];
  const dy = e.clientY - touch[1];
  touch = null;
  const button = $(dx < 0 ? 'forward' : 'prev');
  if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy) && !button.disabled) move(dx < 0 ? 1 : -1);
});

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
$('from').innerHTML = $('to').innerHTML = Array.from({ length: MAX_FRET + 1 }, (_, f) => `<option value="${f}">${f}</option>`).join('');
rebuild();
// Recarregar abre sempre na escolha.
if (history.state?.play) history.back();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
    // Uma app instalada pode ficar aberta dias: procurar versão nova ao voltar.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    });
  });
}
