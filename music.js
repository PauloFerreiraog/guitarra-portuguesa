// Cálculo puro: afinações, acordes, posições e sequências. Sem DOM.

/**
 * @typedef {'maj' | 'min' | 'dim' | 'aug' | 'maj7' | 'dom7' | 'm7' | 'm7b5' | 'dim7'} ChordType
 * @typedef {'lisboa' | 'coimbra'} Tuning
 * @typedef {'solfejo' | 'letras'} NameStyle
 * @typedef {Record<number, number>} Limits abertura por número de notas
 * @typedef {{ inv: number, group: number[], frets: number[], midis: number[], tones: number[] }} Voicing
 * @typedef {{ root: number, type: ChordType, group: number[], v: Voicing }} PlayedStep
 * @typedef {{ root: number, type: ChordType, group: number[], v: Voicing | null }} Step
 * @typedef {{ root: number, type: ChordType, shapes: Voicing[] }} PoolChord
 * @typedef {{ root: number, type: ChordType, group: number[], tuning?: Tuning, limit?: number, inversions?: number[], from?: number, to?: number }} VoicingOptions
 * @typedef {VoicingOptions & { direction: number, mode?: string, inversion?: number }} SequenceOptions
 * @typedef {{ from?: number, to?: number, limit?: number, mode?: string, inversions?: number[] }} SequencePatch
 * @typedef {{ roots: number[], types: ChordType[], groups: string[], inversions: number[], tuning: Tuning, limit: Limits, from: number, to: number }} PoolParams
 * @typedef {Partial<Pick<PoolParams, 'roots' | 'types' | 'groups' | 'inversions' | 'limit' | 'from' | 'to'>>} PoolPatch
 * @typedef {{ tuning: Tuning, strings: number[], from: number, to: number, naturals?: boolean }} NoteParams
 * @typedef {{ string: number, fret: number, pc: number }} Cell
 * @typedef {{ pc: number, cells: Cell[] }} Where
 * @typedef {{ root: number, type: ChordType, inv: number }} Answer
 * @typedef {{ root: number[], type: ChordType[], inv: number[] }} AnswerOptions
 */

export const MAX_FRET = 22;
// Zona com que a app abre: só entram desenhos com todos os trastos aqui dentro.
export const DEFAULT_ZONE = { from: 0, to: 12 };

// Índice 0 = 1.ª corda (a mais aguda). Valores MIDI.
export const TUNINGS = {
  lisboa: [71, 69, 64, 59, 57, 50],
  coimbra: [69, 67, 62, 57, 55, 48],
};

/** @type {Record<ChordType, { label: string, suffix: string, intervals: number[] }>} */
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
const mod12 = (/** @type {number} */ n) => ((n % 12) + 12) % 12;

export const chordSize = (/** @type {ChordType} */ type) => CHORDS[type].intervals.length;
// Abertura em trastos: a que se toca bem, a esticada (o máximo que se pode escolher) e a do ciclo.
export const COMFORT_SPAN = 4;
export const STRETCH_SPAN = 5;
export const cycleLimit = (/** @type {ChordType} */ type) => (chordSize(type) === 3 ? COMFORT_SPAN : STRETCH_SPAN);

// Grupos de cordas juntas, do mais grave para o mais agudo; cada grupo da corda grave para a aguda.
/** @param {number} size */
export function groups(size) {
  const list = [];
  for (let low = 6; low >= size; low--) {
    list.push(Array.from({ length: size }, (_, i) => low - i));
  }
  return list;
}

// Escreve cada nota pela sua função no acorde (3.ª = duas letras acima, etc.).
/**
 * @param {number} root
 * @param {ChordType} type
 */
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

/**
 * @param {{ letter: number, acc: number }} note
 * @param {NameStyle} [style]
 */
export function noteName({ letter, acc }, style = 'solfejo') {
  const base = style === 'letras' ? LETTERS[letter] : SOLFEGE[letter];
  return base + (acc === 1 ? '♯' : acc === -1 ? '♭' : '');
}

export const rootName = (/** @type {number} */ root, /** @type {NameStyle | undefined} */ style = undefined) => noteName(spell(root, 'maj')[0], style);

/** @type {Record<number, string>} */
export const INTERVAL_NAMES = { 0: '1', 3: '♭3', 4: '3', 6: '♭5', 7: '5', 8: '♯5', 9: '♭♭7', 10: '♭7', 11: '7' };

// Abertura em trastos, ignorando cordas soltas.
/** @param {number[]} frets */
export function span(frets) {
  const fretted = frets.filter((f) => f > 0);
  return fretted.length ? Math.max(...fretted) - Math.min(...fretted) + 1 : 0;
}

// A regra de "tocável", a mesma nos quatro modos: poucos trastos ocupados e, havendo cordas soltas,
// a mão junto à pestana.
/**
 * @param {number[]} frets
 * @param {number} [limit]
 */
export function playable(frets, limit = COMFORT_SPAN) {
  return span(frets) <= limit && (!frets.includes(0) || Math.max(...frets) <= 5);
}

/**
 * @param {number[]} list
 * @returns {number[][]}
 */
const permutations = (list) =>
  list.length < 2 ? [list] : list.flatMap((first, i) => permutations(list.filter((_, j) => j !== i)).map((rest) => [first, ...rest]));
// Ordens dos graus da corda grave para a aguda: tríades só fechadas, tétrades por qualquer ordem.
/** @type {Record<number, number[][]>} */
const ORDERS = {
  3: [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ],
  4: permutations([0, 1, 2, 3]),
};

/**
 * Todos os desenhos tocáveis de um acorde num grupo de cordas, do baixo mais grave para o mais agudo.
 * Cada nota do acorde uma só vez e as alturas sempre a subir; a inversão é a da nota mais grave.
 * frets/midis/tones seguem a ordem do grupo (corda grave primeiro); tones[i] é o grau (0 = fundamental).
 *
 * @param {VoicingOptions} options
 * @returns {Voicing[]}
 */
export function voicings({ root, type, group, tuning = 'lisboa', limit = Infinity, inversions, from = 0, to = MAX_FRET }) {
  const { intervals } = CHORDS[type];
  const size = intervals.length;
  const open = group.map((s) => TUNINGS[tuning][s - 1]);
  /** @type {Voicing[]} */
  const result = [];
  for (const tones of ORDERS[size]) {
    const inv = tones[0];
    if (inversions && !inversions.includes(inv)) continue;
    const extend = (/** @type {number[]} */ frets, /** @type {number[]} */ midis) => {
      const i = frets.length;
      if (i === size) {
        const closed = midis[i - 1] - midis[0] < 12;
        if ((size === 4 || closed) && playable(frets, limit)) result.push({ inv, group, frets, midis, tones });
        return;
      }
      for (let fret = mod12(root + intervals[tones[i]] - open[i]); fret <= to; fret += 12) {
        const midi = open[i] + fret;
        if (fret >= from && (!i || midi > midis[i - 1])) extend([...frets, fret], [...midis, midi]);
      }
    };
    extend([], []);
  }
  const height = (/** @type {Voicing} */ v) => v.midis.reduce((a, b) => a + b, 0);
  return result.sort((a, b) => a.midis[0] - b.midis[0] || span(a.frets) - span(b.frets) || height(a) - height(b));
}

/**
 * @param {SequenceOptions} o
 * @param {number[]} group
 * @param {Voicing | null} v
 * @param {number} root
 */
const step = (o, group, v, root) => ({ root, type: o.type, group, v });

const distance = (/** @type {Voicing} */ a, /** @type {Voicing} */ b) => a.frets.reduce((sum, f, i) => sum + Math.abs(f - b.frets[i]), 0);

// Ciclo de quintas (direction 7) ou de quartas (5). Um passo sem posição possível fica com v = null.
/**
 * @param {SequenceOptions} o
 * @returns {Step[]}
 */
export function sequenceC(o) {
  /** @type {Voicing | null} */
  let previous = null;
  return Array.from({ length: 12 }, (_, i) => {
    const root = mod12(o.root + i * o.direction);
    const inversions = o.mode === 'fixa' ? [/** @type {number} */ (o.inversion)] : o.inversions;
    const list = voicings({ ...o, root, inversions });
    let best = list[0] ?? null;
    if (previous) {
      for (const v of list) if (distance(v, previous) < distance(/** @type {Voicing} */ (best), previous)) best = v;
    }
    previous = best ?? previous;
    return step(o, o.group, best, root);
  });
}

// Ciclo: quantos tons ficam sem desenho.
/** @param {SequenceOptions} o */
export function lacking(o) {
  return sequenceC(o).filter((s) => !s.v).length;
}

/**
 * A alteração mais pequena que não deixa nada em falta: primeiro alargar a zona, depois a abertura,
 * depois as duas e por fim as inversões (todas, pela mais próxima). Devolve { cause, patch } como
 * randomFix, ou null se não faltar nada.
 *
 * @param {SequenceOptions} o
 * @returns {{ cause: 'inversions' | 'zone' | 'limit', patch: SequencePatch } | null}
 */
export function sequenceFix(o) {
  const all = Array.from({ length: chordSize(o.type) }, (_, i) => i);
  if (o.mode !== 'fixa' && !(/** @type {number[]} */ (o.inversions).length)) return { cause: 'inversions', patch: { inversions: all } };
  if (!lacking(o)) return null;
  const zone = { from: 0, to: MAX_FRET };
  const wider = [COMFORT_SPAN, STRETCH_SPAN].filter((limit) => limit > /** @type {number} */ (o.limit));
  const free = { mode: 'proxima', inversions: all };
  /** @type {['inversions' | 'zone' | 'limit', SequencePatch][]} */
  const tries = [
    ['zone', zone],
    ...wider.map((limit) => /** @type {['limit', SequencePatch]} */ (['limit', { limit }])),
    ...wider.map((limit) => /** @type {['limit', SequencePatch]} */ (['limit', { ...zone, limit }])),
    ...[{}, zone].flatMap((extra) =>
      [o.limit, ...wider].map((limit) => /** @type {['inversions', SequencePatch]} */ (['inversions', { ...extra, ...free, limit }])),
    ),
  ];
  // Com todas as inversões, a abertura esticada e toda a escala não falta nenhum tom (há um teste).
  const [cause, patch] = tries.find(([, p]) => !lacking({ ...o, ...p })) ?? /** @type {(typeof tries)[number]} */ (tries.at(-1));
  return { cause, patch };
}

// Treino livre. Os acordes que a escolha permite, cada um com os seus desenhos.
// groups: nomes como '321'; limit: abertura por número de notas ({ 3: 4, 4: 6 }).
/**
 * @param {PoolParams} params
 * @returns {PoolChord[]}
 */
export function randomPool({ roots, types, groups: chosen, inversions, tuning, limit, from, to }) {
  /** @type {PoolChord[]} */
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

const shapeKey = (/** @type {Voicing} */ v) => `${v.group}|${v.frets}`;

/**
 * Sorteia o passo seguinte: primeiro o acorde e só depois o grupo, a inversão e a posição,
 * para os acordes com mais desenhos não saírem mais vezes.
 * Não repete o desenho anterior nem, havendo outro, o acorde anterior. null se não houver nada.
 *
 * @param {PoolChord[]} pool
 * @param {PlayedStep | Step | null | undefined} previous
 * @param {() => number} random
 * @returns {PlayedStep | null}
 */
export function randomStep(pool, previous, random) {
  const pick = /** @type {<T>(list: T[]) => T} */ ((list) => list[Math.floor(random() * list.length)]);
  const last = previous && shapeKey(/** @type {Voicing} */ (previous.v));
  let chords = pool.map((c) => ({ ...c, shapes: c.shapes.filter((v) => shapeKey(v) !== last) })).filter((c) => c.shapes.length);
  if (!chords.length) chords = pool; // só há um desenho
  if (!chords.length) return null;
  const others = chords.filter((c) => c.root !== previous?.root || c.type !== previous?.type);
  const { root, type, shapes } = pick(others.length ? others : chords);
  let list = shapes;
  for (const key of /** @type {((v: Voicing) => string | number)[]} */ ([(v) => v.group.join(''), (v) => v.inv])) {
    const value = pick([...new Set(list.map(key))]);
    list = list.filter((v) => key(v) === value);
  }
  const v = pick(list);
  return { root, type, group: v.group, v };
}

/**
 * Porque é que a escolha não dá nenhum desenho, e a alteração que resolve.
 * Devolve { cause, patch }: patch são os parâmetros a substituir. A abertura nunca passa de maxLimit.
 *
 * @param {PoolParams} params
 * @param {number} [maxLimit]
 * @returns {{ cause: 'roots' | 'types' | 'groups' | 'inversions' | 'zone' | 'limit', patch: PoolPatch }}
 */
export function randomFix(params, maxLimit = STRETCH_SPAN) {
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
  const works = (/** @type {PoolPatch} */ patch) => randomPool({ ...params, ...patch }).length > 0;
  const zone = { from: 0, to: MAX_FRET };
  if (works(zone)) return { cause: 'zone', patch: zone };
  // Abertura: o menor aumento que chega, primeiro sem mexer na zona.
  for (const extra of [{}, zone]) {
    for (let value = COMFORT_SPAN; value <= maxLimit; value++) {
      const limit = { ...params.limit };
      for (const n of sizes) limit[n] = Math.max(limit[n], value);
      if (works({ ...extra, limit })) return { cause: 'limit', patch: { ...extra, limit } };
    }
  }
  // Nem com a maior abertura permitida: faltam inversões ou grupos.
  const wider = { ...zone, inversions: [0, 1, 2, 3], limit: { 3: maxLimit, 4: maxLimit } };
  if (works(wider)) return { cause: 'inversions', patch: wider };
  return { cause: 'groups', patch: { ...wider, groups: allGroups } };
}

// ---------- Exercícios de resposta no ecrã: "Notas" e "Acordes" ----------

export const STRINGS = [1, 2, 3, 4, 5, 6];
export const isNatural = (/** @type {number} */ pc) => NATURAL_PC.includes(pc);

// Nome de uma nota fora de um acorde: um só se for natural, os dois ([sustenido, bemol]) se for alterada.
/**
 * @param {number} pc
 * @param {NameStyle} [style]
 */
export function pitchNames(pc, style) {
  const name = (/** @type {number} */ natural, /** @type {number} */ acc) => noteName({ letter: NATURAL_PC.indexOf(natural), acc }, style);
  return isNatural(pc) ? [name(pc, 0)] : [name(mod12(pc - 1), 1), name(mod12(pc + 1), -1)];
}

export const noteAt = (/** @type {Tuning} */ tuning, /** @type {number} */ string, /** @type {number} */ fret) => mod12(TUNINGS[tuning][string - 1] + fret);

// As casas que entram no treino (trasto 0 = corda solta).
/**
 * @param {NoteParams} params
 * @returns {Cell[]}
 */
export function noteCells({ tuning, strings, from, to, naturals = false }) {
  /** @type {Cell[]} */
  const list = [];
  for (const string of strings) {
    for (let fret = from; fret <= to; fret++) {
      const pc = noteAt(tuning, string, fret);
      if (!naturals || isNatural(pc)) list.push({ string, fret, pc });
    }
  }
  return list;
}

// Sorteia sem repetir o anterior, havendo alternativa.
/**
 * @template T
 * @param {T[]} list
 * @param {T | null} previous
 * @param {(item: T) => string | number} key
 * @param {() => number} random
 */
function pickOther(list, previous, key, random) {
  const others = previous === null ? list : list.filter((item) => key(item) !== key(previous));
  const from = others.length ? others : list;
  return from[Math.floor(random() * from.length)];
}

/**
 * Pergunta seguinte do modo Notas. ask 'nome': uma casa { string, fret, pc }, nunca a anterior.
 * ask 'onde': { pc, cells } com todas as casas dessa nota, nunca a nota anterior. null se não houver casas.
 *
 * @overload
 * @param {NoteParams} params
 * @param {'nome'} ask
 * @param {Cell | null} previous
 * @param {() => number} random
 * @returns {Cell | null}
 */
/**
 * @overload
 * @param {NoteParams} params
 * @param {'onde'} ask
 * @param {Where | null} previous
 * @param {() => number} random
 * @returns {Where | null}
 */
/**
 * @overload
 * @param {NoteParams} params
 * @param {string} ask
 * @param {Cell | Where | null | undefined} previous
 * @param {() => number} random
 * @returns {Cell | Where | null}
 */
/**
 * @param {NoteParams} params
 * @param {string} ask
 * @param {Cell | Where | null | undefined} previous
 * @param {() => number} random
 * @returns {Cell | Where | null}
 */
export function noteStep(params, ask, previous, random) {
  const cells = noteCells(params);
  if (!cells.length) return null;
  if (ask === 'nome') return pickOther(cells, /** @type {Cell | null} */ (previous), (c) => `${c.string}:${c.fret}`, random);
  const pc = pickOther([...new Set(cells.map((c) => c.pc))], previous?.pc ?? null, (n) => n, random);
  return { pc, cells: cells.filter((c) => c.pc === pc) };
}

/**
 * @param {NoteParams} params
 * @returns {{ cause: 'strings' | 'zone', patch: { strings?: number[], from?: number, to?: number } } | null}
 */
export function noteFix(params) {
  if (!params.strings.length) return { cause: 'strings', patch: { strings: [...STRINGS] } };
  if (!noteCells(params).length) return { cause: 'zone', patch: { from: 0, to: MAX_FRET } };
  return null;
}

// O desenho v pode chamar-se assim? As notas têm de ser as do acorde e a mais grave a da inversão.
/**
 * @param {Pick<Voicing, 'midis'>} v
 * @param {Answer} answer
 */
export function isAnswer(v, { root, type, inv }) {
  const { intervals } = CHORDS[type];
  const pcs = v.midis.map(mod12);
  return (
    intervals.length === pcs.length &&
    inv < intervals.length &&
    pcs[0] === mod12(root + intervals[inv]) &&
    intervals.every((interval) => pcs.includes(mod12(root + interval)))
  );
}

// Todos os nomes certos de um desenho. Mais de um só nos acordes simétricos (aumentada e dim7).
/** @param {Pick<Voicing, 'midis'>} v */
export function answersFor(v) {
  /** @type {Answer[]} */
  const list = [];
  for (let root = 0; root < 12; root++) {
    for (const type of /** @type {ChordType[]} */ (Object.keys(CHORDS))) {
      for (let inv = 0; inv < chordSize(type); inv++) {
        if (isAnswer(v, { root, type, inv })) list.push({ root, type, inv });
      }
    }
  }
  return list;
}

/**
 * Os campos errados de uma resposta, comparando com o nome certo mais parecido entre os que se
 * podem escolher (options: { root: [], type: [], inv: [] }). [] se a resposta estiver certa.
 *
 * @param {Pick<Voicing, 'midis'>} v
 * @param {Answer} guess
 * @param {AnswerOptions} options
 */
export function wrongFields(v, guess, options) {
  if (isAnswer(v, guess)) return [];
  const fields = /** @type {(keyof Answer)[]} */ (['root', 'type', 'inv']);
  const differences = answersFor(v)
    .filter((a) => fields.every((f) => /** @type {unknown[]} */ (options[f]).includes(a[f])))
    .map((a) => fields.filter((f) => a[f] !== guess[f]));
  // Em empate fica a fundamental que a pessoa escolheu.
  const rank = (/** @type {string[]} */ d) => d.length * 2 + Number(d.includes('root'));
  return differences.sort((a, b) => rank(a) - rank(b))[0] ?? fields;
}

// O mesmo desenho com outro nome certo: os graus passam a contar a partir da nova fundamental.
/**
 * @param {{ group: number[], v: Voicing }} step
 * @param {Answer} answer
 * @returns {PlayedStep}
 */
export function renamed({ group, v }, { root, type, inv }) {
  const tones = v.midis.map((midi) => CHORDS[type].intervals.indexOf(mod12(midi - root)));
  return { root, type, group, v: { ...v, inv, tones } };
}
