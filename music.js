// Cálculo puro: afinações, acordes, posições e sequências. Sem DOM.

export const MAX_FRET = 22;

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
export function voicings({ root, type, group, tuning = 'lisboa', limit = Infinity, inversions }) {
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
      if (frets.some((f) => f < 0 || f > MAX_FRET) || span(frets) > limit) continue;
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
