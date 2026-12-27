import {
  answersFor,
  CHORDS,
  COMFORT_SPAN,
  chordSize,
  cycleLimit,
  DEFAULT_ZONE,
  groups,
  INTERVAL_NAMES,
  MAX_FRET,
  noteAt,
  noteCells,
  noteFix,
  noteName,
  noteStep,
  pitchNames,
  ROOTS,
  randomFix,
  randomPool,
  randomStep,
  renamed,
  rootName,
  STRETCH_SPAN,
  STRINGS,
  sequenceC,
  sequenceFix,
  spell,
  TUNINGS,
  wrongFields,
} from './music.js';

const $ = (id) => document.getElementById(id);
const INVERSIONS = ['Fundamental', '1.ª inversão', '2.ª inversão', '3.ª inversão'];

const state = {
  exercise: 'livre',
  root: 0,
  type: 'maj',
  tuning: 'lisboa',
  group: { 3: 3, 4: 2 }, // índice em groups(); por defeito as cordas mais agudas
  limit: { 3: COMFORT_SPAN, 4: COMFORT_SPAN }, // abertura do treino livre
  cycleLimit: { 3: cycleLimit('maj'), 4: cycleLimit('maj7') },
  inversions: { 3: [0, 1, 2], 4: [0, 1, 2, 3] },
  direction: 7,
  cmode: 'proxima',
  cinv: 0,
  names: 'solfejo',
  dots: 'nota',
  frets: { ...DEFAULT_ZONE }, // "Do trasto" e "Ao trasto": um só valor para os dois modos
  // Modo Notas.
  ask: 'nome',
  noteset: 'todas',
  strings: [...STRINGS],
  // Parâmetros do treino livre e do modo Acordes.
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
let scrolledTo = '';
let scrollFallback = 0;
let pool = []; // treino livre e Acordes: acordes possíveis
let quiz = null; // Notas e Acordes: o que já se respondeu à pergunta atual
let score = { ok: 0, total: 0 }; // certas à primeira / total, só nesta sessão

const size = () => chordSize(state.type);
const current = () => steps[index] ?? null;
const free = () => state.exercise === 'livre';
const notes = () => state.exercise === 'notas';
const chords = () => state.exercise === 'acordes';
const asking = () => notes() || chords(); // responde-se no ecrã
const pooled = () => free() || chords(); // sorteiam dos mesmos parâmetros
const finding = () => notes() && state.ask === 'onde';
const chordName = (s) => rootName(s.root, state.names) + CHORDS[s.type].suffix;
// Hífen inseparável: "3-2-1" nunca parte a meio.
const stringsText = (group) => `cordas ${group.join('\u2011')}`;

// ---------- Sequência ----------

// Parâmetros do ciclo.
function options() {
  const n = size();
  return {
    root: state.root,
    type: state.type,
    group: groups(n)[state.group[n]],
    tuning: state.tuning,
    limit: state.cycleLimit[n],
    inversions: state.inversions[n],
    direction: state.direction,
    mode: state.cmode,
    inversion: Math.min(state.cinv, n - 1),
    ...state.frets,
  };
}

function rebuild() {
  if (asking()) {
    if (chords()) pool = randomPool(randomParams());
    newQuestion(null);
    return;
  }
  if (free()) {
    pool = randomPool(randomParams());
    const first = randomStep(pool, null, Math.random);
    steps = first ? [first] : []; // goTo sorteia o resto
  } else {
    steps = sequenceC(options());
    if (steps.every((s) => !s.v)) steps = [];
  }
  goTo(0);
}

// No modo Acordes os desenhos são sempre confortáveis: a abertura não se escolhe.
const STRICT_LIMIT = { 3: COMFORT_SPAN, 4: COMFORT_SPAN };
const poolLimit = () => (chords() ? STRICT_LIMIT : state.limit);
const randomParams = () => ({ ...state.random, ...state.frets, tuning: state.tuning, limit: poolLimit() });
const total = () => pool.reduce((sum, c) => sum + c.shapes.length, 0);

function goTo(i) {
  if (free()) {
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
  if (!asking()) goTo(index + delta);
  else if (delta > 0 && !$('forward').disabled) {
    newQuestion(current());
    $('announce').textContent = `Nova pergunta. ${questionText(current())}`;
    if (!finding() && notes()) $('announce').textContent += ` Corda ${current().string}, trasto ${current().fret}.`;
  }
}

function reveal() {
  if (asking()) return giveUp();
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
  const points =
    tone === 2
      ? [
          [0, -1.12],
          [1.12, 0],
          [0, 1.12],
          [-1.12, 0],
        ]
      : [
          [-0.55, -0.96],
          [0.55, -0.96],
          [1.1, 0],
          [0.55, 0.96],
          [-0.55, 0.96],
          [-1.1, 0],
        ];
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
  const sizes = pooled() ? state.random.types.map(chordSize) : [size()];
  const limits = pooled() ? poolLimit() : state.cycleLimit;
  const reach = notes() ? COMFORT_SPAN : Math.max(COMFORT_SPAN, ...sizes.map((n) => limits[n]));
  // "Onde está?": cada casa é um alvo para o polegar.
  const smallest = finding() ? 44 : innerWidth > innerHeight ? 34 : Math.min(44, width / (reach + 0.3));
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
  const wires =
    s >= 4
      ? [
          [-2.5, 1 + (s - 3) * 0.5, '#555'],
          [2.5, 0.8, '#999'],
        ]
      : [
          [-2, 0.8, '#777'],
          [2, 0.8, '#777'],
        ];
  return wires
    .map(
      ([offset, w, color]) =>
        `<line x1="${x1}" x2="${x2}" y1="${y + offset}" y2="${y + offset}" stroke="${color}" stroke-width="${w}" opacity="${dim ? 0.25 : 0.95}"/>`,
    )
    .join('');
}

function dot(step, i, x, y, m) {
  const tone = step.v.tones[i];
  const label = state.dots === 'nota' ? noteName(spell(step.root, step.type)[tone], state.names) : INTERVAL_NAMES[CHORDS[step.type].intervals[tone]];
  const font = Math.max(12, m.r * (label.length > 2 ? 0.78 : 0.98));
  return `<g class="dot">${mark(tone, x, y, m.r)}<text x="${x}" y="${y + 1}" style="font-size:${font}px">${label}</text></g>`;
}

// O que se desenha na escala: uma lista de { string, fret, draw(x, y, m) }.
function boardMarks(step) {
  if (!step) return [];
  const shapeMarks = (shown, draw) => shown.v.frets.map((fret, i) => ({ string: shown.group[i], fret, draw: (x, y, m) => draw(shown, i, x, y, m) }));
  if (notes()) {
    const named = (c) => ({ ...c, draw: (x, y, m) => noteDot(c.pc, x, y, m) });
    if (!finding()) return [quiz.done ? named(step) : { ...step, draw: blankDot }];
    const found = step.cells.filter((c) => quiz.done || quiz.found.has(cellKey(c))).map(named);
    const misses = [...quiz.misses].map((key) => {
      const [string, fret] = key.split(':').map(Number);
      return { string, fret, draw: missDot };
    });
    return found.concat(misses);
  }
  if (chords()) return quiz.done ? shapeMarks(renamed(step, quiz.answer), dot) : shapeMarks(step, (_, __, x, y, m) => blankDot(x, y, m));
  return revealed && step.v ? shapeMarks(step, dot) : [];
}

// Na pergunta, todas as marcas são iguais: nem cor nem forma dizem o grau.
const blankDot = (x, y, m) => `<g class="dot blank"><circle cx="${x}" cy="${y}" r="${m.r * 0.85}"/></g>`;

const missDot = (x, y, m) => {
  const a = m.r * 0.4;
  return `<g class="dot miss"><circle cx="${x}" cy="${y}" r="${m.r * 0.85}"/><path d="M${x - a} ${y - a}L${x + a} ${y + a}M${x + a} ${y - a}L${x - a} ${y + a}"/></g>`;
};

// A marca normal de uma nota; as alteradas levam os dois nomes, um por cima do outro.
function noteDot(pc, x, y, m) {
  const names = pitchNames(pc, state.names);
  const font = names.length > 1 ? Math.max(10, m.r * 0.6) : Math.max(12, m.r * 0.9);
  const lines = names.map((name, i) => `<tspan x="${x}" y="${y + 1 + (i - (names.length - 1) / 2) * font}">${name}</tspan>`).join('');
  return `<g class="dot">${mark(0, x, y, m.r)}<text style="font-size:${font}px">${lines}</text></g>`;
}

const cellKey = (c) => `${c.string}:${c.fret}`;

// "Onde está?": uma zona de toque por casa escolhida, por cima de tudo. Não diz a nota.
function hitCell(string, fret, x, y, width, height) {
  const key = `${string}:${fret}`;
  const found = quiz.found.has(key) || (quiz.done && current().cells.some((c) => cellKey(c) === key));
  const status = found ? ', certa' : quiz.misses.has(key) ? ', errada' : '';
  return `<rect class="cell" data-cell="${key}" role="button" tabindex="0" aria-label="corda ${string}, ${fret ? `trasto ${fret}` : 'solta'}${status}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;
}

function drawBoard(step) {
  const m = metrics();
  const group = notes() ? state.strings : (step?.v?.group ?? (pooled() ? [] : groups(size())[state.group[size()]]));
  const dim = (s) => group.length > 0 && !group.includes(s);
  const marks = boardMarks(step);
  const openWidth = finding() ? 48 : OPEN_WIDTH;
  const center = openWidth / 2 - 2;
  const bottom = m.gap * 6 + 2 * EDGE;
  let board = '';
  let open = '';
  // Fora da zona não se toca: fica sombreado.
  if (finding()) {
    const { from, to } = state.frets;
    for (const [a, b] of [
      [0, from - 1],
      [to, m.last],
    ]) {
      if (b > a) board += `<rect class="outside" x="${a * m.fret}" y="0" width="${(b - a) * m.fret}" height="${bottom}"/>`;
    }
  }
  for (const f of MARKED.filter((f) => f <= m.last)) {
    for (const y of f === 12 ? [2, 4] : [3]) board += `<circle cx="${fretX(f, m)}" cy="${EDGE + m.gap * y}" r="${Math.min(9, m.fret * 0.14)}" fill="#e3e3e3"/>`;
  }
  for (let f = 0; f <= m.last; f++) {
    if (f) board += `<rect x="${f * m.fret - 1}" y="${stringY(1, m)}" width="2" height="${m.gap * 5}" fill="#bbb"/>`;
    // Só os trastos marcados levam número.
    if (MARKED.includes(f)) board += `<text class="number" x="${fretX(f, m)}" y="${bottom + FOOT / 2}">${f}</text>`;
  }
  open += `<text class="number" x="${center}" y="${bottom + FOOT / 2}">0</text>`;
  board += `<rect x="0" y="${stringY(1, m)}" width="4" height="${m.gap * 5}" fill="#333"/>`;
  for (let s = 1; s <= 6; s++) {
    board += course(s, 0, m.width, m, dim(s));
    if (!marks.some((c) => c.string === s && c.fret === 0)) {
      const y = stringY(s, m);
      // No modo Notas o nome da corda solta seria a resposta: fica o número da corda.
      const name = notes() ? s : openName(TUNINGS[state.tuning][s - 1] % 12);
      open +=
        `<g opacity="${dim(s) ? 0.65 : 1}"><rect x="3" y="${y - 11}" width="32" height="22" fill="none"/>` +
        `<text class="string-name" x="${center}" y="${y + 1}">${name}</text></g>`;
    }
  }
  for (const c of marks) {
    const y = stringY(c.string, m);
    if (c.fret === 0) open += c.draw(center, y, { ...m, r: Math.min(m.r, 16.5) });
    else board += c.draw(fretX(c.fret, m), y, m);
  }
  if (finding() && step) {
    for (const s of state.strings) {
      for (let f = state.frets.from; f <= state.frets.to; f++) {
        const y = stringY(s, m) - m.gap / 2;
        if (f === 0) open += hitCell(s, f, 0, y, openWidth, m.gap);
        else board += hitCell(s, f, (f - 1) * m.fret, y, m.fret, m.gap);
      }
    }
  }
  // Um redesenho não pode tirar o foco de quem joga com o teclado.
  const focused = document.activeElement?.dataset?.cell;
  for (const [id, width, content] of [
    ['open', openWidth, open],
    ['board', m.width, board],
  ]) {
    $(id).setAttribute('width', width);
    $(id).setAttribute('height', m.height);
    $(id).innerHTML = content;
  }
  if (focused) document.querySelector(`[data-cell="${focused}"]`)?.focus({ preventScroll: true });
}

function openName(pc) {
  return noteName(spell(pc, 'maj')[0], state.names);
}

function scrollToShape(step) {
  const scroller = $('board-scroll');
  if (finding()) return; // em "Onde está?" quem desliza é a pessoa
  clearTimeout(scrollFallback);
  if (!scroller.clientWidth) return;
  // Com o desenho à vista (mostrado, ou na pergunta) a escala vai até ele.
  const frets = !step ? null : notes() ? [step.fret] : asking() || revealed ? step.v?.frets : null;
  // Escondido, a escala volta à pestana: a posição não pode dar pistas.
  if (!frets) {
    scrolledTo = '';
    const home = () => scroller.scrollTo({ left: 0, behavior: 'auto' });
    home();
    scrollFallback = setTimeout(home, 100); // um deslize em curso pode sobrepor-se ao primeiro
    return;
  }
  const m = metrics();
  const key = `${step.v?.group}|${frets}|${scroller.clientWidth}|${m.fret}`;
  const fretted = frets.filter((f) => f > 0);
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
  strings: ['Nenhuma corda está escolhida.', 'Escolher todas as cordas'],
};

const zoneText = () => `entre os trastos ${state.frets.from} e ${state.frets.to}`;
const limitText = (limit) => `${limit}${limit === STRETCH_SPAN ? ' (esticado)' : ''}`;

// O aviso do ecrã de escolha: o que falta, porquê, e o botão que resolve. null se não faltar nada.
function notice() {
  if (notes()) {
    const fix = noteFix(noteParams());
    if (!fix) return null;
    let [reason, label] = FIXES[fix.cause];
    if (fix.cause === 'zone') reason = `Nenhuma nota escolhida ${zoneText()}.`;
    return { reason, label, patch: fix.patch };
  }
  if (pooled()) {
    if (steps.length) return null;
    const { cause, patch } = randomFix(randomParams(), chords() ? COMFORT_SPAN : STRETCH_SPAN);
    let [reason, label] = FIXES[cause];
    if (cause === 'zone') reason = `Nenhum desenho cabe ${zoneText()}.`;
    if (cause === 'limit') {
      const values = [...new Set(state.random.types.map(chordSize))].map(
        (size) => `${limitText(patch.limit[size])} nas ${size === 3 ? 'tríades' : 'tétrades'}`,
      );
      label = `Abertura: ${values.join(' e ')}${'from' in patch ? ', em toda a escala' : ''}`;
    }
    return { reason, label, patch };
  }
  const o = options();
  const fix = sequenceFix(o);
  if (!fix) return null;
  const { cause, patch } = fix;
  if (cause === 'inversions' && !o.inversions.length && state.cmode !== 'fixa') {
    return { reason: 'Nenhuma inversão está escolhida.', label: FIXES.inversions[1], patch };
  }
  const gaps = steps.filter((s) => !s.v).length;
  const what = !steps.length ? 'Nenhum desenho cabe' : `${gaps} dos 12 tons ${gaps === 1 ? 'fica' : 'ficam'} sem desenho`;
  const opening = `numa abertura de ${o.limit} trastos`;
  const why = cause === 'zone' ? zoneText() : cause === 'inversions' ? 'com estas inversões' : 'from' in patch ? `${zoneText()} ${opening}` : opening;
  const everywhere = 'from' in patch ? ', em toda a escala' : '';
  let label = `Aumentar o limite para ${limitText(patch.limit)}${everywhere}`;
  if (cause === 'zone') label = FIXES.zone[1];
  if (cause === 'inversions') {
    label = patch.mode && state.cmode === 'fixa' ? 'Usar a inversão mais próxima' : FIXES.inversions[1];
    if (patch.limit > o.limit) label += `, abertura ${limitText(patch.limit)}`;
    label += everywhere;
  }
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

// Ecrã de escolha: só os parâmetros do modo escolhido, e se dá algum desenho.
function renderChoose() {
  const random = pooled();
  press('exercises', state.exercise);
  press('dots', state.dots);
  $('quick').hidden = random || notes();
  $('options').hidden = random || notes();
  $('random').hidden = !random;
  $('notes').hidden = !notes();
  if (random) renderRandom();
  if (notes()) renderNotes();
  $('from').value = state.frets.from;
  $('to').value = state.frets.to;
  const fixed = state.cmode === 'fixa';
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
  $('play').dataset.mode = !asking() ? '' : finding() ? 'onde' : state.exercise;
  $('card').setAttribute('aria-label', asking() ? 'Pergunta' : 'Acorde atual');
  $('answers').hidden = !asking() || finding();
  $('score').hidden = !asking();
  $('prev').hidden = asking();
  $('board').setAttribute('role', finding() ? 'group' : 'img');
  $('open').toggleAttribute('aria-hidden', !finding());
  if (asking()) return renderQuiz(step);
  const random = free();
  const count = random ? total() : steps.length;
  const next = count > 1 ? steps[(index + 1) % steps.length] : null;

  $('chord').textContent = chordName(step);
  // As cordas só se escrevem quando o desenho não as mostra.
  $('detail').textContent = !step.v ? 'Sem desenho nesta abertura' : INVERSIONS[step.v.inv] + (revealed ? '' : ` · ${stringsText(step.v.group)}`);
  $('next').textContent = nextText(step, next);

  $('board').setAttribute(
    'aria-label',
    step.v && revealed ? step.v.frets.map((f, i) => `corda ${step.v.group[i]}, trasto ${f}`).join('; ') : 'Desenho escondido',
  );

  $('reveal').hidden = revealed || !step.v;
  $('listen').disabled = !step.v;
  $('prev').disabled = random ? index === 0 : count < 2;
  $('forward').disabled = count < 2;

  // Por fim: os textos acima já definiram a altura que sobra para a escala.
  drawBoard(step);
  scrollToShape(step);
}

// ---------- Notas e Acordes: responde-se no ecrã ----------

const noteParams = () => ({ tuning: state.tuning, strings: state.strings, naturals: state.noteset === 'naturais', ...state.frets });
const noteText = (pc) => pitchNames(pc, state.names).join('/');
const SHORT_INVERSIONS = ['Fundamental', '1.ª inv.', '2.ª inv.', '3.ª inv.'];
const FIELDS = { root: 'Fundamental', type: 'Tipo', inv: 'Inversão' };
const FIELD_NAMES = { root: 'a fundamental', type: 'o tipo', inv: 'a inversão' };

// As respostas possíveis em cada campo: só o que foi escolhido para o treino.
function chordOptions() {
  return {
    root: state.random.roots,
    type: state.random.types,
    inv: visibleValues('inversions').filter((i) => state.random.inversions.includes(i)),
  };
}

const questionText = (step) => (chords() ? 'Que acorde é este?' : finding() ? `Onde está ${noteText(step.pc)}?` : 'Que nota é esta?');

function newQuestion(previous) {
  const step = chords() ? randomStep(pool, previous, Math.random) : noteStep(noteParams(), state.ask, previous, Math.random);
  steps = step ? [step] : [];
  index = 0;
  quiz = { done: null, counted: false, picks: {}, wrong: new Set(), found: new Set(), misses: new Set(), feedback: '', answer: null };
  if (step) buildAnswers();
  if (finding()) $('board-scroll').scrollLeft = 0;
  scrolledTo = '';
  render();
}

function buildAnswers() {
  const button = (field, value, label) => `<button type="button" data-field="${field}" data-value="${value}">${label}</button>`;
  const group = (field, label, buttons) => `<div class="answer-${field}" role="group" aria-label="${label}">${buttons.join('')}</div>`;
  if (notes()) {
    const pcs = Array.from({ length: 12 }, (_, pc) => pc).filter((pc) => state.noteset !== 'naturais' || pitchNames(pc).length === 1);
    $('answers').innerHTML = group(
      'note',
      'Notas',
      pcs.map((pc) => button('note', pc, noteText(pc))),
    );
    return;
  }
  const label = { root: (v) => rootName(v, state.names), type: (v) => CHORDS[v].label, inv: (v) => SHORT_INVERSIONS[v] };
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
function count(right) {
  if (quiz.counted) return;
  quiz.counted = true;
  score.total++;
  if (right) score.ok++;
}

function respond(feedback) {
  quiz.feedback = feedback;
  render();
  $('announce').textContent = `${feedback} ${$('next').textContent}`.trim();
}

function solve(how, answer) {
  quiz.done = how;
  quiz.answer = answer;
  const right = how === 'certo' ? '✓ Certo: ' : '';
  const step = current();
  if (chords()) respond(`${right}${chordName(answer)} · ${INVERSIONS[answer.inv]}`);
  else if (finding()) respond(how === 'certo' ? '✓ Certo: todas encontradas.' : 'Aqui estão todas.');
  else respond(`${right}${noteText(step.pc)}`);
}

function giveUp() {
  const step = current();
  if (quiz.done || !step) return;
  count(false);
  solve('mostrado', chords() ? { root: step.root, type: step.type, inv: step.v.inv } : null);
}

function answerNote(pc) {
  if (quiz.done) return;
  const right = pc === current().pc;
  count(right);
  if (right) return solve('certo', null);
  quiz.wrong.add(`note:${pc}`);
  respond(`✗ Errado: não é ${noteText(pc)}.`);
}

function answerChord(field, value) {
  if (quiz.done) return;
  quiz.picks[field] = value;
  const options = chordOptions();
  const asked = Object.keys(options).filter((f) => options[f].length > 1);
  if (!asked.every((f) => f in quiz.picks)) return render();
  const guess = { root: options.root[0], type: options.type[0], inv: options.inv[0], ...quiz.picks };
  const wrong = wrongFields(current().v, guess, options);
  count(!wrong.length);
  if (!wrong.length) return solve('certo', guess);
  // O que está certo fica escolhido; só se volta a responder ao que falhou.
  for (const f of wrong) {
    quiz.wrong.add(`${f}:${guess[f]}`);
    delete quiz.picks[f];
  }
  const names = wrong.map((f) => FIELD_NAMES[f]);
  respond(`✗ Errado: ${[names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' e ')}.`);
}

function tapCell(key) {
  if (quiz.done || quiz.found.has(key) || quiz.misses.has(key)) return;
  const step = current();
  if (step.cells.some((c) => cellKey(c) === key)) {
    quiz.found.add(key);
    if (quiz.found.size === step.cells.length) {
      count(true);
      return solve('certo', null);
    }
    return respond('✓ Certo.');
  }
  quiz.misses.add(key);
  count(false);
  const [string, fret] = key.split(':').map(Number);
  respond(`✗ Errado: aí é ${noteText(noteAt(state.tuning, string, fret))}.`);
}

// Os outros nomes certos do mesmo desenho (aumentada e dim7).
function otherNames(step) {
  if (!chords() || !quiz.done) return '';
  const others = answersFor(step.v).filter((a) => a.root !== quiz.answer.root || a.type !== quiz.answer.type);
  return others.length
    ? `Também certo: ${others.map((a) => `${rootName(a.root, state.names)} (${a.inv ? SHORT_INVERSIONS[a.inv] : 'fund.'})`).join(', ')}`
    : '';
}

function renderQuiz(step) {
  $('chord').textContent = questionText(step);
  const progress = finding() ? `${quiz.done ? step.cells.length : quiz.found.size} de ${step.cells.length}` : '';
  $('detail').textContent = [progress, quiz.feedback].filter(Boolean).join(' · ');
  $('next').textContent = otherNames(step);
  $('score').textContent = `${score.ok}/${score.total} à primeira`;

  for (const button of $('answers').querySelectorAll('button')) {
    const { field, value } = button.dataset;
    const v = field === 'type' ? value : +value;
    const right = !!quiz.done && (field === 'note' ? v === step.pc : quiz.answer[field] === v);
    button.classList.toggle('right', right);
    button.classList.toggle('wrong', !right && quiz.wrong.has(`${field}:${value}`));
    button.setAttribute('aria-pressed', right || (!quiz.done && quiz.picks[field] === v));
    button.setAttribute('aria-disabled', !!quiz.done);
  }

  // O leitor de ecrã ouve a posição, nunca o nome.
  $('board').setAttribute(
    'aria-label',
    finding()
      ? 'Escala: toca nas casas'
      : notes()
        ? `Marca na corda ${step.string}, trasto ${step.fret}`
        : step.v.frets.map((f, i) => `corda ${step.group[i]}, trasto ${f}`).join('; '),
  );

  $('reveal').hidden = !!quiz.done;
  $('listen').disabled = !quiz.done; // antes de responder, o som daria a resposta
  $('prev').disabled = true;
  const several = chords() ? total() > 1 : finding() ? new Set(noteStepPool().map((c) => c.pc)).size > 1 : noteStepPool().length > 1;
  $('forward').disabled = !several;

  drawBoard(step);
  scrollToShape(step);
}

const noteStepPool = () => noteCells(noteParams());

function renderNotes() {
  press('ask', state.ask);
  press('noteset', state.noteset);
  for (const button of $('p-strings').querySelectorAll('.chips button')) {
    const s = +button.dataset.value;
    button.textContent = `${s} · ${openName(TUNINGS[state.tuning][s - 1] % 12)}`;
    button.setAttribute('aria-pressed', state.strings.includes(s));
  }
}

// ---------- Os dois ecrãs ----------

const EXERCISES = { livre: 'Treino livre', ciclo: 'Ciclo de quintas', notas: 'Notas', acordes: 'Acordes' };
let chooseScroll = [0, 0];
const scrollers = () => [document.querySelector('.choose-body'), $('settings')];

// Sempre uma sessão nova, desde o primeiro acorde. Uma escolha vazia não começa.
function enter() {
  if (!$('play').hidden || !steps.length) return;
  chooseScroll = scrollers().map((el) => el.scrollTop);
  $('choose').hidden = true;
  $('play').hidden = false;
  scrolledTo = '';
  score = { ok: 0, total: 0 };
  rebuild();
  $('card').focus({ preventScroll: true });
  $('announce').textContent = `A praticar: ${EXERCISES[state.exercise]}.`;
}

function leave() {
  if ($('play').hidden) return;
  clearTimeout(scrollFallback);
  listenGain?.disconnect();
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

// ---------- Versão nova ----------

let outdated = false; // há uma publicação mais recente do que a desta página
let prompting = false; // a janela de instalação está aberta

// Só na escolha: a meio da prática fica à espera de "Terminar".
function reloadIfOutdated() {
  if (outdated && !prompting && $('play').hidden && !history.state?.play) location.reload();
}

// Controlos que dependem do número de notas do acorde.
function fillChordControls() {
  const n = size();
  $('group').innerHTML = groups(n)
    .map((g, i) => `<option value="${i}">${g.join('-')}</option>`)
    .join('');
  $('group').value = state.group[n];
  $('limit').value = state.cycleLimit[n];
  $('cinv').innerHTML = INVERSIONS.slice(0, n)
    .map((label, i) => `<option value="${i}">${label}</option>`)
    .join('');
  $('cinv').value = state.cinv = Math.min(state.cinv, n - 1);
  $('inversions').innerHTML =
    '<legend>Inversões que entram</legend>' +
    INVERSIONS.slice(0, n)
      .map((label, i) => `<label class="check"><input type="checkbox" value="${i}"${state.inversions[n].includes(i) ? ' checked' : ''}>${label}</label>`)
      .join('');
}

// ---------- Parâmetros do treino livre ----------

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
    $(`p-${key}`).querySelector('.chips').innerHTML = PARAMS[key].map((value) => `<button type="button" data-value="${value}"></button>`).join('');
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
  $('p-limit').hidden = chords();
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

// O que há para ouvir: o desenho do acorde, ou a nota (em "Onde está?", a casa mais grave).
function sound() {
  const step = current();
  if (!notes()) return step?.v;
  const midi = (c) => TUNINGS[state.tuning][c.string - 1] + c.fret;
  const cell = finding() ? [...step.cells].sort((a, b) => midi(a) - midi(b))[0] : step;
  return { group: [cell.string], midis: [midi(cell)] };
}

function listen() {
  const v = sound();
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

// Não há nada desenhado no site: abre-se a janela nativa do browser. O Chrome exige um toque,
// por isso o convite fica guardado até ao primeiro toque num botão da escolha ou em "Terminar".
// Uma só vez por abertura da página e nunca durante a prática.
let installEvent = null;
let installDone = matchMedia('(display-mode: standalone)').matches; // já pedida ou já instalada

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  if (!installDone) installEvent = e;
});
addEventListener('appinstalled', () => {
  installDone = true;
  installEvent = null;
});
// No documento: corre depois da ação do próprio botão.
document.addEventListener('click', async (e) => {
  if (!installEvent || !e.target.closest('#choose button, #exit')) return;
  const event = installEvent;
  installEvent = null;
  installDone = true;
  prompting = true;
  try {
    await event.prompt();
    await event.userChoice;
  } catch {
    // Sem janela, a app segue como estava.
  }
  prompting = false;
  reloadIfOutdated();
});

// ---------- Eventos ----------

const onClick = (id, handler) => $(id).addEventListener('click', handler);
const onChange = (id, handler) => $(id).addEventListener('change', (e) => handler(e.target.value, e.target));

const SWITCHES = [
  ['exercises', 'exercise', rebuild],
  ['dots', 'dots', render],
  ['ask', 'ask', rebuild],
  ['noteset', 'noteset', rebuild],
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

option('root', (v) => {
  state.root = +v;
});
option('type', (v) => {
  state.type = v;
  fillChordControls();
});
option('group', (v) => {
  state.group[size()] = +v;
});
option('tuning', (v) => {
  state.tuning = v;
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
  state.inversions[size()] = [...$('inversions').querySelectorAll('input:checked')].map((el) => +el.value);
});

onChange('names', (value) => {
  state.names = value;
  fillRoots();
  render();
});
onClick('prev', () => move(-1));
onClick('forward', () => move(1));
onClick('reveal', reveal);
onClick('listen', listen);
onClick('answers', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { field, value } = button.dataset;
  if (field === 'note') answerNote(+value);
  else answerChord(field, field === 'type' ? value : +value);
});
for (const id of ['open', 'board']) {
  onClick(id, (e) => {
    const cell = finding() && e.target.closest('[data-cell]');
    if (cell) tapCell(cell.dataset.cell);
  });
  $(id).addEventListener('keydown', (e) => {
    if (!e.target.dataset.cell || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    e.stopPropagation(); // o espaço aqui toca na casa, não é "Mostrar"
    tapCell(e.target.dataset.cell);
  });
}
$('p-strings').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const s = +button.dataset.value;
  if (button.dataset.all) state.strings = button.dataset.all === 'sim' ? [...STRINGS] : [];
  else state.strings = STRINGS.filter((n) => (n === s ? !state.strings.includes(n) : state.strings.includes(n)));
  rebuild();
});
onClick('start', start);
onClick('exit', finish);
onClick('notice-fix', () => {
  const n = size();
  const { from, to, limit, inversions, mode, ...rest } = notice().patch;
  if (from !== undefined) state.frets = { from, to };
  if (notes()) {
    if (rest.strings) state.strings = rest.strings;
  } else if (pooled()) {
    // No treino livre a abertura vem por número de notas e o resto são parâmetros do sorteio.
    if (!chords()) Object.assign(state.limit, limit);
    Object.assign(state.random, rest, inversions && { inversions });
  } else {
    if (limit) state.cycleLimit[n] = limit;
    if (inversions) state.inversions[n] = inversions;
    if (mode) $('cmode').value = state.cmode = mode;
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
  if (e.key === 'Escape') {
    finish();
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('select, input:not([type="checkbox"])')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (e.target.closest('#board-scroll')) return; // as setas deslizam a escala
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
$('card').addEventListener('pointerdown', (e) => {
  touch = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY];
});
$('card').addEventListener('pointerup', (e) => {
  if (!touch) return;
  const dx = e.clientX - touch[0];
  const dy = e.clientY - touch[1];
  touch = null;
  const button = $(dx < 0 ? 'forward' : 'prev');
  if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy) && !button.disabled) move(dx < 0 ? 1 : -1);
});

$('type').innerHTML = [
  [3, 'Tríades'],
  [4, 'Tétrades'],
]
  .map(
    ([n, label]) =>
      `<optgroup label="${label}">${Object.entries(CHORDS)
        .filter(([key]) => chordSize(key) === n)
        .map(([key, chord]) => `<option value="${key}">${chord.label}</option>`)
        .join('')}</optgroup>`,
  )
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
$('p-strings').querySelector('.chips').innerHTML = STRINGS.map((s) => `<button type="button" data-value="${s}"></button>`).join('');
$('from').innerHTML = $('to').innerHTML = Array.from({ length: MAX_FRET + 1 }, (_, f) => `<option value="${f}">${f}</option>`).join('');
rebuild();
// Recarregar abre sempre na escolha.
if (history.state?.play) history.back();

if ('serviceWorker' in navigator) {
  const ask = (worker, message) =>
    new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (e) => resolve(e.data);
      worker.postMessage(message, [channel.port2]);
    });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(async (registration) => {
    const running = navigator.serviceWorker.ready.then(({ active }) => ask(active, 'versao'));
    // Uma app instalada pode ficar aberta dias: procurar versão nova ao voltar.
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      registration.update().catch(() => {});
      const mine = await running;
      const latest = await ask(registration.active, 'procurar');
      if (!mine || !latest) return;
      outdated = latest !== mine;
      reloadIfOutdated();
    });
  });
}
