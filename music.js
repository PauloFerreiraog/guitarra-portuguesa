// Cálculo puro: afinações, acordes, posições e sequências. Sem DOM.

export const MAX_FRET = 22;
// Zona com que a app abre: só entram desenhos com todos os trastos aqui dentro.
export const DEFAULT_ZONE = { from: 0, to: 12 };

// Índice 0 = 1.ª corda (a mais aguda). Valores MIDI.
export const TUNINGS = {
  lisboa: [71, 69, 64, 59, 57, 50],
  coimbra: [69, 67, 62, 57, 55, 48],
};

export const CHORDS = {
  maj: { label: 'Maior', suffix: ' maior', intervals: [0, 4, 7] },
  min: { label: 'Menor', suffix: ' menor', intervals: [0, 3, 7] },
  dim: { label: 'Diminuta', suffix: ' diminuto', intervals: [0, 3, 6] },
  aug: { label: 'Aumentada', suffix: ' aumentado', intervals: [0, 4, 8] },
  maj7: { label: 'maj7', suffix: ' maj7', intervals: [0, 4, 7, 11] },
  dom7: { label: '7', suffix: ' 7', intervals: [0, 4, 7, 10] },
  m7: { label: 'm7', suffix: ' m7', intervals: [0, 3, 7, 10] },
  m7b5: { label: 'm7♭5', suffix: ' m7♭5', intervals: [0, 3, 6, 10] },
  dim7: { label: 'dim7', suffix: ' dim7', intervals: [0, 3, 6, 9] },
};

// Nome de cada fundamental, por classe de altura (0 = Dó).
export const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

const LETTERS = 'CDEFGAB';
const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11];
const SOLFEGE = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
const mod12 = (n) => ((n % 12) + 12) % 12;

export const chordSize = (type) => CHORDS[type].intervals.length;
export const defaultLimit = (type) => (chordSize(type) === 3 ? 4 : 6);

// Grupos de cordas juntas, do mais grave para o mais agudo; cada grupo da corda grave para a aguda.
export function groups(size) {
  const list = [];
  for (let low = 6; low >= size; low--) {
    list.push(Array.from({ length: size }, (_, i) => low - i));
  }
  return list;
}

// Escreve cada nota pela sua função no acorde (3.ª = duas letras acima, etc.).
export function spell(root, type) {
  const rootLetter = LETTERS.indexOf(ROOTS[root][0]);
  return CHORDS[type].intervals.map((interval, i) => {
    const pc = mod12(root + interval);
    let letter = (rootLetter + 2 * i) % 7;
    let acc = mod12(pc - NATURAL_PC[letter] + 6) - 6;
    if (Math.abs(acc) > 1) {
      // Duplos sustenidos/bemóis: passa ao equivalente simples (natural quando existe).
      const natural = NATURAL_PC.indexOf(pc);
      letter = natural >= 0 ? natural : NATURAL_PC.indexOf(mod12(pc - Math.sign(acc)));
      acc = natural >= 0 ? 0 : Math.sign(acc);
    }
    return { pc, letter, acc };
  });
}

export function noteName({ letter, acc }, style = 'solfejo') {
  const base = style === 'letras' ? LETTERS[letter] : SOLFEGE[letter];
  return base + (acc === 1 ? '♯' : acc === -1 ? '♭' : '');
}

export const rootName = (root, style) => noteName(spell(root, 'maj')[0], style);

export const INTERVAL_NAMES = { 0: '1', 3: '♭3', 4: '3', 6: '♭5', 7: '5', 8: '♯5', 9: '♭♭7', 10: '♭7', 11: '7' };

// Abertura em trastos, ignorando cordas soltas.
export function span(frets) {
  const fretted = frets.filter((f) => f > 0);
  return fretted.length ? Math.max(...fretted) - Math.min(...fretted) + 1 : 0;
}

/**
 * Todas as posições fechadas de um acorde num grupo de cordas, da mais grave para a mais aguda.
 * frets/midis/tones seguem a ordem do grupo (corda grave primeiro); tones[i] é o grau (0 = fundamental).
 */
export function voicings({ root, type, group, tuning = 'lisboa', limit = Infinity, inversions, from = 0, to = MAX_FRET }) {
  const { intervals } = CHORDS[type];
  const size = intervals.length;
  const open = group.map((s) => TUNINGS[tuning][s - 1]);
  const result = [];
  for (let inv = 0; inv < size; inv++) {
    if (inversions && !inversions.includes(inv)) continue;
    const tones = group.map((_, i) => (inv + i) % size);
    const pcs = tones.map((t) => mod12(root + intervals[t]));
    for (let bass = 0; bass <= MAX_FRET; bass++) {
      if (mod12(open[0] + bass) !== pcs[0]) continue;
      const midis = [open[0] + bass];
      for (let i = 1; i < size; i++) midis.push(midis[i - 1] + mod12(pcs[i] - midis[i - 1]));
      const frets = midis.map((m, i) => m - open[i]);
      if (frets.some((f) => f < from || f > to) || span(frets) > limit) continue;
      const mean = frets.reduce((a, b) => a + b, 0) / size;
      result.push({ inv, group, frets, midis, tones, mean });
    }
  }
  return result.sort((a, b) => a.midis[0] - b.midis[0]);
}

// Ida e volta, sem repetir os extremos.
export const pingPong = (list) => list.concat(list.slice(1, -1).reverse());

const step = (o, group, v, root = o.root) => ({ root, type: o.type, group, v });

// A. O mesmo acorde pela escala.
export function sequenceA(o) {
  return pingPong(voicings(o).map((v) => step(o, o.group, v)));
}

// B. O mesmo acorde a trocar de cordas, à volta de uma zona fixa.
export function sequenceB(o) {
  const perGroup = groups(chordSize(o.type)).map((group) => ({ group, list: voicings({ ...o, group }) }));
  const filled = perGroup.filter((g) => g.list.length);
  const missing = perGroup.filter((g) => !g.list.length).map((g) => g.group);
  if (!filled.length) return { steps: [], zones: 0, zone: 0, missing };
  const zones = filled[0].list.length;
  const zone = Math.max(0, Math.min(o.zone ?? 0, zones - 1));
  const ref = filled[0].list[zone].mean;
  const chosen = filled.map(({ group, list }) => {
    const best = list.reduce((a, b) => (Math.abs(b.mean - ref) < Math.abs(a.mean - ref) ? b : a));
    return step(o, group, best);
  });
  return { steps: pingPong(chosen), zones, zone, missing };
}

const distance = (a, b) => a.frets.reduce((sum, f, i) => sum + Math.abs(f - b.frets[i]), 0);

// C. Ciclo de quartas (direction 5) ou quintas (7). Um passo sem posição possível fica com v = null.
export function sequenceC(o) {
  let previous = null;
  return Array.from({ length: 12 }, (_, i) => {
    const root = mod12(o.root + i * o.direction);
    const inversions = o.mode === 'fixa' ? [o.inversion] : o.inversions;
    const list = voicings({ ...o, root, inversions });
    let best = list[0] ?? null;
    if (previous) {
      for (const v of list) if (distance(v, previous) < distance(best, previous)) best = v;
    }
    previous = best ?? previous;
    return step(o, o.group, best, root);
  });
}

// A, B e C. Quanto falta: A 0 ou 1; B grupos de cordas sem desenho; C tons do ciclo sem desenho.
export function lacking(exercise, o) {
  if (exercise === 'B') return sequenceB(o).missing.length;
  if (exercise === 'C') return sequenceC(o).filter((s) => !s.v).length;
  return voicings(o).length ? 0 : 1;
}

/**
 * A alteração mais pequena que não deixa nada em falta: primeiro alargar a zona, depois a abertura,
 * depois as duas. Devolve { cause, patch } como randomFix, ou null se não faltar nada.
 */
export function sequenceFix(exercise, o) {
  const all = Array.from({ length: chordSize(o.type) }, (_, i) => i);
  const fixed = exercise === 'C' && o.mode === 'fixa';
  if (!fixed && !o.inversions.length) return { cause: 'inversions', patch: { inversions: all } };
  if (!lacking(exercise, o)) return null;
  const zone = { from: 0, to: MAX_FRET };
  const wider = [4, 5, 6, 7].filter((limit) => limit > o.limit);
  const tries = [
    ['zone', zone],
    ...wider.map((limit) => ['limit', { limit }]),
    ...wider.map((limit) => ['limit', { ...zone, limit }]),
  ];
  const found = tries.find(([, patch]) => !lacking(exercise, { ...o, ...patch }));
  if (found) return { cause: found[0], patch: found[1] };
  return { cause: 'inversions', patch: { ...zone, limit: 7, inversions: all } };
}

// D. Aleatório. Os acordes que a escolha permite, cada um com os seus desenhos.
// groups: nomes como '321'; limit: abertura por número de notas ({ 3: 4, 4: 6 }).
export function randomPool({ roots, types, groups: chosen, inversions, tuning, limit, from, to }) {
  const pool = [];
  for (const root of roots) {
    for (const type of types) {
      const size = chordSize(type);
      const shapes = groups(size)
        .filter((group) => chosen.includes(group.join('')))
        .flatMap((group) => voicings({ root, type, group, tuning, inversions, limit: limit[size], from, to }));
      if (shapes.length) pool.push({ root, type, shapes });
    }
  }
  return pool;
}

const shapeKey = (v) => `${v.group}|${v.frets}`;

/**
 * Sorteia o passo seguinte: primeiro o acorde e só depois o grupo, a inversão e a posição,
 * para os acordes com mais desenhos não saírem mais vezes.
 * Não repete o desenho anterior nem, havendo outro, o acorde anterior. null se não houver nada.
 */
export function randomStep(pool, previous, random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const last = previous && shapeKey(previous.v);
  let chords = pool
    .map((c) => ({ ...c, shapes: c.shapes.filter((v) => shapeKey(v) !== last) }))
    .filter((c) => c.shapes.length);
  if (!chords.length) chords = pool; // só há um desenho
  if (!chords.length) return null;
  const others = chords.filter((c) => c.root !== previous?.root || c.type !== previous?.type);
  const { root, type, shapes } = pick(others.length ? others : chords);
  let list = shapes;
  for (const key of [(v) => v.group.join(''), (v) => v.inv]) {
    const value = pick([...new Set(list.map(key))]);
    list = list.filter((v) => key(v) === value);
  }
  const v = pick(list);
  return { root, type, group: v.group, v };
}

/**
 * Porque é que a escolha não dá nenhum desenho, e a alteração que resolve.
 * Devolve { cause, patch }: patch são os parâmetros a substituir.
 */
export function randomFix(params) {
  const sizes = [...new Set(params.types.map(chordSize))];
  const allGroups = [...groups(3), ...groups(4)].map((g) => g.join(''));
  if (!params.roots.length) return { cause: 'roots', patch: { roots: ROOTS.map((_, i) => i) } };
  if (!sizes.length) return { cause: 'types', patch: { types: ['maj', 'min'] } };
  if (!sizes.some((n) => groups(n).some((g) => params.groups.includes(g.join(''))))) {
    return { cause: 'groups', patch: { groups: allGroups } };
  }
  if (!sizes.some((n) => params.inversions.some((i) => i < n))) {
    return { cause: 'inversions', patch: { inversions: [0, 1, 2, 3] } };
  }
  const works = (patch) => randomPool({ ...params, ...patch }).length > 0;
  const zone = { from: 0, to: MAX_FRET };
  if (works(zone)) return { cause: 'zone', patch: zone };
  // Abertura: o menor aumento que chega, primeiro sem mexer na zona.
  for (const extra of [{}, zone]) {
    for (let value = 4; value <= 7; value++) {
      const limit = { ...params.limit };
      for (const n of sizes) limit[n] = Math.max(limit[n], value);
      if (works({ ...extra, limit })) return { cause: 'limit', patch: { ...extra, limit } };
    }
  }
  // Nem com 7 trastos: faltam inversões ou grupos.
  const wider = { ...zone, inversions: [0, 1, 2, 3], limit: { 3: 7, 4: 7 } };
  if (works(wider)) return { cause: 'inversions', patch: wider };
  return { cause: 'groups', patch: { ...wider, groups: allGroups } };
}
