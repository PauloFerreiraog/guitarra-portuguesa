import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  answersFor,
  CHORDS,
  COMFORT_SPAN,
  chordSize,
  cycleLimit,
  DEFAULT_ZONE,
  groups,
  isAnswer,
  lacking,
  MAX_FRET,
  noteAt,
  noteCells,
  noteFix,
  noteName,
  noteStep,
  pitchNames,
  playable,
  ROOTS,
  randomFix,
  randomPool,
  randomStep,
  renamed,
  STRETCH_SPAN,
  STRINGS,
  sequenceC,
  sequenceFix,
  span,
  spell,
  TUNINGS,
  voicings,
  wrongFields,
} from './music.js';

/** @typedef {import('./music.js').ChordType} ChordType */
/** @typedef {import('./music.js').Tuning} Tuning */
/** @typedef {import('./music.js').Voicing} Voicing */
/** @typedef {import('./music.js').PlayedStep} PlayedStep */
/** @typedef {import('./music.js').PoolChord} PoolChord */
/** @typedef {import('./music.js').PoolParams} PoolParams */
/** @typedef {import('./music.js').PoolPatch} PoolPatch */
/** @typedef {import('./music.js').NoteParams} NoteParams */
/** @typedef {import('./music.js').VoicingOptions} VoicingOptions */
/** @typedef {import('./music.js').SequenceOptions} SequenceOptions */

const TYPES = /** @type {ChordType[]} */ (Object.keys(CHORDS));
const TUNING_NAMES = /** @type {Tuning[]} */ (Object.keys(TUNINGS));
/**
 * Falha o teste se o valor faltar; devolve-o já sem null nem undefined.
 * @template T
 * @param {T | null | undefined} value
 * @returns {T}
 */
const some = (value) => {
  assert.ok(value !== null && value !== undefined);
  return value;
};

const C = 0;
const F = 5;
const G = 7;
const TOP = [3, 2, 1];
const frets = (/** @type {Voicing[]} */ list) => list.map((v) => v.frets.join('-'));
/** @type {VoicingOptions} */
const base = { root: C, type: 'maj', group: TOP, tuning: 'lisboa', limit: 4 };
const names = (/** @type {number} */ root, /** @type {ChordType} */ type) =>
  spell(root, type)
    .map((n) => noteName(n, 'letras'))
    .join(' ');

test('1. Dó maior, cordas 3-2-1, limite 4', () => {
  const list = voicings(base);
  assert.deepEqual(frets(list), ['3-3-5', '8-7-8', '12-10-13', '15-15-17', '20-19-20']);
  assert.deepEqual(
    list.map((v) => v.inv),
    [2, 0, 1, 2, 0],
  );
});

test('2. Dó maior, cordas 6-5-4', () => {
  const all = voicings({ ...base, group: [6, 5, 4], limit: 7 });
  assert.ok(frets(all.filter((v) => v.inv === 0)).includes('10-7-8'));
  const first = some(all.find((v) => v.frets.join('-') === '14-10-13'));
  assert.equal(first.inv, 1);
  assert.equal(span(first.frets), 5);
  assert.ok(!frets(voicings({ ...base, group: [6, 5, 4] })).includes('14-10-13'));
});

test('3. Dó maj7, cordas 4-3-2-1, fundamental', () => {
  const list = voicings({ ...base, type: 'maj7', group: [4, 3, 2, 1], limit: 6, inversions: [0] });
  assert.ok(frets(list).includes('13-12-10-12'));
});

test('4. ciclos de quintas e quartas, pelos 12 tons', () => {
  const cycle = (/** @type {number} */ direction) =>
    sequenceC({ ...base, direction })
      .map((s) => ROOTS[s.root])
      .join(' ');
  assert.equal(cycle(5), 'C F Bb Eb Ab Db F# B E A D G');
  assert.equal(cycle(7), 'C G D A E B F# Db Ab Eb Bb F');
});

test('5. inversão mais próxima a partir de Dó 3-3-5', () => {
  const fourths = sequenceC({ ...base, direction: 5 });
  const fifths = sequenceC({ ...base, direction: 7 });
  assert.equal(some(fourths[0].v).frets.join('-'), '3-3-5');
  assert.equal(fourths[1].root, F);
  assert.equal(some(fourths[1].v).frets.join('-'), '5-3-6');
  assert.equal(fifths[1].root, G);
  assert.equal(some(fifths[1].v).frets.join('-'), '3-2-3');
});

test('6. as notas nos trastos são as do acorde, na ordem da inversão', () => {
  for (const tuning of TUNING_NAMES) {
    for (const type of TYPES) {
      const { intervals } = CHORDS[type];
      for (let root = 0; root < 12; root++) {
        for (const group of groups(chordSize(type))) {
          const list = voicings({ root, type, group, tuning });
          assert.ok(list.length > 0);
          for (const v of list) {
            v.frets.forEach((f, i) => {
              assert.ok(f >= 0 && f <= MAX_FRET);
              const midi = TUNINGS[tuning][group[i] - 1] + f;
              assert.equal(midi, v.midis[i]);
              assert.equal(v.tones[i], intervals.indexOf((midi - root + 120) % 12));
              if (i) assert.ok(midi > v.midis[i - 1]);
            });
            assert.equal(v.inv, v.tones[0]);
            assert.equal(new Set(v.tones).size, intervals.length);
            if (intervals.length === 3) assert.ok(v.midis[2] - v.midis[0] < 12); // tríades fechadas
          }
        }
      }
    }
  }
});

test('7. em Coimbra o mesmo acorde fica 2 trastos acima', () => {
  for (const type of TYPES) {
    for (let root = 0; root < 12; root++) {
      for (const group of groups(chordSize(type))) {
        const coimbra = voicings({ root, type, group, tuning: 'coimbra' }).map((v) => `${v.inv}:${v.frets}`);
        for (const v of voicings({ root, type, group, tuning: 'lisboa' })) {
          if (v.frets.every((f) => f + 2 <= MAX_FRET)) {
            assert.ok(coimbra.includes(`${v.inv}:${v.frets.map((f) => f + 2)}`));
          }
        }
      }
    }
  }
});

test('contagens de desenhos móveis que passam cada limite', () => {
  // Um desenho móvel = (tipo, grupo, inversão), medido sem cordas soltas.
  const count = (/** @type {number} */ size, /** @type {number} */ limit) => {
    let n = 0;
    for (const type of TYPES.filter((t) => chordSize(t) === size)) {
      for (const group of groups(size)) {
        for (let inv = 0; inv < size; inv++) {
          // Há algum desenho móvel desta forma que caiba no limite?
          const fits = ROOTS.some((_, root) => voicings({ root, type, group, inversions: [inv], limit }).some((v) => v.frets.every((f) => f > 0)));
          if (fits) n++;
        }
      }
    }
    return n;
  };
  // Só com posições fechadas as tétrades davam 11 formas em 4 trastos e 32 em 5.
  assert.deepEqual(
    [4, 5].map((l) => count(4, l)),
    [37, 56],
  );
  assert.equal(count(3, 4), 41);
});

test('grafia pela função no acorde', () => {
  assert.equal(names(C, 'min'), 'C E♭ G');
  assert.equal(names(6, 'maj'), 'F♯ A♯ C♯');
  assert.equal(names(C, 'dim7'), 'C E♭ G♭ A'); // B♭♭ simplificado
  assert.equal(names(11, 'aug'), 'B D♯ G'); // F𝄪 simplificado
  assert.equal(names(1, 'dim7'), 'D♭ F♭ G B♭'); // A♭♭ = G; C♭♭ = B♭
  assert.equal(noteName(spell(C, 'min')[1]), 'Mi♭');
});

test('ciclo: inversão fixa e sem inversões', () => {
  const fixed = sequenceC({ ...base, direction: 7, mode: 'fixa', inversion: 1 });
  assert.ok(fixed.every((s) => some(s.v).inv === 1));
  assert.ok(sequenceC({ ...base, direction: 7, inversions: [] }).every((s) => s.v === null));
});

// Gerador com semente (mulberry32), para os sorteios se repetirem.
const seeded = (/** @type {number} */ seed) => () => {
  seed += 0x6d2b79f5;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const draw = (/** @type {PoolChord[]} */ pool, /** @type {number} */ n, random = seeded(1)) => {
  /** @type {PlayedStep[]} */
  const list = [];
  for (let i = 0; i < n; i++) list.push(some(randomStep(pool, list.at(-1), random)));
  return list;
};
const id = (/** @type {{ root: number, type: ChordType, v: Voicing }} */ s) => `${s.root}|${s.type}|${s.v.group}|${s.v.frets}`;
/** @type {PoolParams} */
const params = {
  roots: [C, F, G],
  types: ['maj', 'm7'],
  groups: ['321', '432', '4321'],
  inversions: [0, 2],
  tuning: 'lisboa',
  limit: { 3: 4, 4: 6 },
  from: 3,
  to: 15,
};

test('treino livre: respeita todos os parâmetros, não repete e chega a todos os desenhos', () => {
  const pool = randomPool(params);
  const possible = pool.flatMap((c) => c.shapes.map((v) => id({ ...c, v })));
  const seen = draw(pool, 5000);
  seen.forEach((s, i) => {
    assert.ok(params.roots.includes(s.root) && params.types.includes(s.type));
    assert.ok(params.groups.includes(s.v.group.join('')));
    assert.equal(s.v.group.length, chordSize(s.type));
    assert.ok(params.inversions.includes(s.v.inv));
    assert.ok(s.v.frets.every((f) => f >= 3 && f <= 15));
    assert.ok(span(s.v.frets) <= params.limit[s.v.group.length]);
    if (i) assert.ok(s.root !== seen[i - 1].root || s.type !== seen[i - 1].type);
  });
  assert.deepEqual(new Set(seen.map(id)), new Set(possible));
});

test('treino livre: o limite é o do tamanho do acorde e a zona inclui os extremos', () => {
  const spans = (/** @type {PoolParams['limit']} */ limit) =>
    randomPool({ ...params, from: 0, to: 22, limit }).flatMap((c) => c.shapes.map((v) => [v.group.length, span(v.frets)]));
  const list = spans({ 3: 3, 4: 7 });
  assert.ok(list.every(([n, s]) => s <= (n === 3 ? 3 : 7)));
  assert.ok(list.some(([n, s]) => n === 4 && s > 3)); // as tétrades usam o seu próprio limite
  const [only] = randomPool({ ...params, roots: [C], types: ['maj'], groups: ['321'], inversions: [2], from: 3, to: 5 });
  assert.deepEqual(frets(only.shapes), ['3-3-5']);
});

test('treino livre: cada acorde sai com a mesma frequência, tenha muitos ou poucos desenhos', () => {
  const shape = voicings(base);
  /** @type {PoolChord[]} */
  const pool = [
    { root: 0, type: 'maj', shapes: shape.slice(0, 1) },
    { root: 5, type: 'maj', shapes: voicings({ ...base, root: 5 }) },
    { root: 7, type: 'maj', shapes: voicings({ ...base, root: 7 }) },
  ];
  /** @type {Record<number, number>} */
  const counts = {};
  for (const s of draw(pool, 6000)) counts[s.root] = (counts[s.root] ?? 0) + 1;
  for (const n of Object.values(counts)) assert.ok(Math.abs(n - 2000) < 150, String(n));
});

test('treino livre: um só acorde nunca repete o desenho; 1 e 0 desenhos', () => {
  const one = randomPool({ ...params, roots: [C], types: ['maj'], from: 0, to: 22, inversions: [0, 1, 2] });
  const seen = draw(one, 300);
  for (let i = 1; i < seen.length; i++) {
    const s = seen[i];
    assert.notEqual(id(s), id(seen[i - 1]));
  }
  const single = randomPool({ ...params, roots: [C], types: ['maj'], groups: ['321'], inversions: [2], from: 3, to: 5 });
  assert.equal(new Set(draw(single, 5).map(id)).size, 1);
  assert.deepEqual(randomPool({ ...params, roots: [] }), []);
  assert.equal(randomStep([], null, seeded(1)), null);
});

test('treino livre: acordes enarmónicos não repetem o mesmo desenho seguido', () => {
  const pool = randomPool({ ...params, roots: [C, 4, 8], types: ['aug'], from: 0, to: 22, inversions: [0, 1, 2] });
  const seen = draw(pool, 2000);
  for (let i = 1; i < seen.length; i++) {
    const s = seen[i];
    assert.notEqual(`${s.v.group}|${s.v.frets}`, `${seen[i - 1].v.group}|${seen[i - 1].v.frets}`);
  }
});

test('treino livre: a correção de 0 desenhos resolve a causa', () => {
  const ok = { ...params, from: 0, to: 22 };
  const check = (/** @type {Partial<PoolParams>} */ change, /** @type {string} */ cause) => {
    const broken = { ...ok, ...change };
    assert.equal(randomPool(broken).length, 0, cause);
    const fix = randomFix(broken);
    assert.equal(fix.cause, cause);
    assert.ok(randomPool({ ...broken, ...fix.patch }).length > 0, cause);
  };
  check({ roots: [] }, 'roots');
  check({ types: [] }, 'types');
  check({ groups: [] }, 'groups');
  check({ types: ['maj7'], groups: ['321'] }, 'groups');
  check({ inversions: [] }, 'inversions');
  check({ types: ['maj'], inversions: [3] }, 'inversions');
  check({ from: 10, to: 10 }, 'zone');
  check({ types: ['maj7'], limit: { 3: 4, 4: 2 }, roots: [1], groups: ['4321'] }, 'limit');
});

test('treino livre: qualquer escolha de um só acorde, grupo e inversão tem correção que resulta', () => {
  for (const type of TYPES) {
    for (const group of groups(chordSize(type))) {
      for (let inv = 0; inv < chordSize(type); inv++) {
        for (const [from, to] of [
          [0, 22],
          [7, 7],
        ]) {
          const p = { ...params, roots: [C], types: [type], groups: [group.join('')], inversions: [inv], from, to, limit: { 3: 3, 4: 3 } };
          if (randomPool(p).length) continue;
          assert.ok(randomPool({ ...p, ...randomFix(p).patch }).length, `${type} ${group} ${inv} ${from}`);
        }
      }
    }
  }
});

// ---------- Zona por defeito ----------

/** @type {SequenceOptions} */
const zoned = { ...base, ...DEFAULT_ZONE, direction: 7, inversions: [0, 1, 2] };
const inside = (/** @type {Voicing} */ v, from = 0, to = 12) => v.frets.every((f) => f >= from && f <= to);

test('zona por defeito 0 a 12: Dó maior, cordas 3-2-1, limite 4 dá só 3-3-5 e 8-7-8', () => {
  assert.deepEqual(DEFAULT_ZONE, { from: 0, to: 12 });
  assert.deepEqual(frets(voicings(zoned)), ['3-3-5', '8-7-8']);
});

test('a zona vale para o ciclo (nas duas formas) e o treino livre; o ciclo começa na posição mais grave dentro dela', () => {
  const o = { ...zoned, from: 5, to: 12 };
  for (const mode of ['proxima', 'fixa']) {
    const steps = sequenceC({ ...o, mode, inversion: 0 });
    assert.ok(
      steps.every((s) => !s.v || inside(s.v, 5, 12)),
      mode,
    );
    assert.deepEqual(steps[0].v, voicings({ ...o, inversions: mode === 'fixa' ? [0] : o.inversions })[0]);
  }
  assert.equal(some(sequenceC(o)[0].v).frets.join('-'), '8-7-8');
  const pool = randomPool({ ...params, ...DEFAULT_ZONE });
  assert.ok(pool.every((c) => c.shapes.every((v) => inside(v))));
});

test('o aviso aponta a causa certa e a correção não deixa nada em falta', () => {
  const check = (/** @type {SequenceOptions} */ o, /** @type {string} */ cause) => {
    assert.ok(lacking(o) > 0, cause);
    const fix = some(sequenceFix(o));
    assert.equal(fix.cause, cause);
    assert.equal(lacking({ ...o, ...fix.patch }), 0, cause);
  };
  assert.equal(sequenceFix(zoned), null);
  check({ ...zoned, from: 10, to: 10 }, 'zone');
  check({ ...zoned, from: 3, to: 5 }, 'zone');
  check({ ...zoned, type: 'dim7', group: [4, 3, 2, 1], inversions: [0, 1, 2, 3], limit: 4 }, 'limit');
  // Inversão fixa que nem a 5 trastos chega aos 12 tons: passa para a mais próxima.
  /** @type {SequenceOptions} */
  const stuck = { ...zoned, type: 'maj7', group: [5, 4, 3, 2], limit: 5, mode: 'fixa', inversion: 1, inversions: [0, 1, 2, 3] };
  check(stuck, 'inversions');
  assert.equal(some(sequenceFix(stuck)).patch.mode, 'proxima');
  assert.equal(some(sequenceFix({ ...zoned, inversions: [] })).cause, 'inversions');
});

test('qualquer escolha do ciclo numa zona apertada tem correção que resulta', () => {
  for (const type of TYPES) {
    const size = chordSize(type);
    for (const group of groups(size)) {
      for (let inversion = 0; inversion < size; inversion++) {
        const o = { ...zoned, type, group, mode: 'fixa', inversion, inversions: [inversion], limit: 3, from: 7, to: 9 };
        const fix = sequenceFix(o);
        if (fix) assert.equal(lacking({ ...o, ...fix.patch }), 0, `${type} ${group} ${inversion}`);
      }
    }
  }
});

test('treino livre: até ao 12 a correção de uma zona sem desenhos alarga a zona', () => {
  /** @type {PoolParams} */
  const p = { ...params, roots: [C], types: ['maj'], groups: ['321'], inversions: [1], ...DEFAULT_ZONE };
  assert.equal(randomPool(p).length, 0); // Dó maior, 1.ª inversão nas 3-2-1: só em 12-10-13
  assert.equal(randomFix(p).cause, 'zone');
});

// ---------- Notas e Acordes ----------

test('nome de cada casa nas duas afinações', () => {
  const open = { lisboa: ['Si', 'Lá', 'Mi', 'Si', 'Lá', 'Ré'], coimbra: ['Lá', 'Sol', 'Ré', 'Lá', 'Sol', 'Dó'] };
  const chromatic = ['Dó', 'Dó♯/Ré♭', 'Ré', 'Ré♯/Mi♭', 'Mi', 'Fá', 'Fá♯/Sol♭', 'Sol', 'Sol♯/Lá♭', 'Lá', 'Lá♯/Si♭', 'Si'];
  for (const tuning of TUNING_NAMES) {
    for (const string of STRINGS) {
      const start = chromatic.indexOf(open[tuning][string - 1]);
      for (let fret = 0; fret <= MAX_FRET; fret++) {
        assert.equal(pitchNames(noteAt(tuning, string, fret)).join('/'), chromatic[(start + fret) % 12]);
      }
    }
  }
  assert.deepEqual(pitchNames(6, 'letras'), ['F♯', 'G♭']);
});

test('todas as casas de uma nota', () => {
  /** @type {NoteParams} */
  const all = { tuning: 'lisboa', strings: STRINGS, from: 0, to: 12 };
  const where = (/** @type {NoteParams} */ params, /** @type {number} */ pc) => {
    assert.ok(some(noteStep(params, 'onde', null, () => 0)).cells.length);
    return noteCells(params)
      .filter((c) => c.pc === pc)
      .map((c) => `${c.string}:${c.fret}`);
  };
  assert.deepEqual(where(all, 6), ['1:7', '2:9', '3:2', '4:7', '5:9', '6:4']);
  // Corda solta só conta se o "Do trasto" for 0; o 12 repete-a.
  assert.deepEqual(
    where(all, 11).filter((c) => c.startsWith('1:')),
    ['1:0', '1:12'],
  );
  assert.deepEqual(
    where({ ...all, from: 1 }, 11).filter((c) => c.startsWith('1:')),
    ['1:12'],
  );
  for (let pc = 0; pc < 12; pc++) {
    for (const tuning of TUNING_NAMES) {
      const found = noteCells({ ...all, tuning, to: MAX_FRET }).filter((c) => c.pc === pc);
      const expected = STRINGS.flatMap((s) =>
        Array.from({ length: MAX_FRET + 1 }, (_, f) => f)
          .filter((f) => (TUNINGS[tuning][s - 1] + f) % 12 === pc)
          .map((f) => `${s}:${f}`),
      );
      assert.deepEqual(
        found.map((c) => `${c.string}:${c.fret}`),
        expected,
      );
    }
  }
  assert.ok(noteCells({ ...all, naturals: true }).every((c) => pitchNames(c.pc).length === 1));
  assert.ok(noteCells({ ...all, strings: [3] }).every((c) => c.string === 3));
});

test('correção do acorde para todos os tipos e inversões', () => {
  for (const tuning of TUNING_NAMES) {
    for (const type of TYPES) {
      const { intervals } = CHORDS[type];
      for (let root = 0; root < 12; root++) {
        for (const group of groups(intervals.length)) {
          for (const v of voicings({ root, type, group, tuning })) {
            assert.ok(isAnswer(v, { root, type, inv: v.inv }));
            assert.ok(!isAnswer(v, { root: (root + 1) % 12, type, inv: v.inv }));
            assert.ok(!isAnswer(v, { root, type, inv: (v.inv + 1) % intervals.length }));
            for (const other of TYPES) {
              if (other !== type) assert.ok(!isAnswer(v, { root, type: other, inv: v.inv }), `${type} aceite como ${other}`);
            }
          }
        }
      }
    }
  }
});

test('equivalências: só a aumentada (3 nomes) e a dim7 (4 nomes)', () => {
  /** @type {Partial<Record<ChordType, number>>} */
  const expected = { aug: 3, dim7: 4 };
  for (const tuning of TUNING_NAMES) {
    for (const type of TYPES) {
      const { intervals } = CHORDS[type];
      for (let root = 0; root < 12; root++) {
        for (const group of groups(intervals.length)) {
          for (const v of voicings({ root, type, group, tuning })) {
            const answers = answersFor(v);
            assert.equal(answers.length, expected[type] ?? 1, `${type} ${root} ${group} ${v.inv}`);
            assert.ok(answers.every((a) => a.type === type));
            assert.equal(new Set(answers.map((a) => a.root)).size, answers.length);
            assert.equal(new Set(answers.map((a) => a.inv)).size, answers.length);
          }
        }
      }
    }
  }
});

test('campos errados: comparados com o nome certo mais parecido entre os que se podem escolher', () => {
  const options = { root: ROOTS.map((_, i) => i), type: TYPES, inv: [0, 1, 2] };
  const v = voicings({ root: 0, type: 'aug', group: [3, 2, 1], inversions: [0] })[0];
  assert.deepEqual(wrongFields(v, { root: 4, type: 'aug', inv: 2 }, options), []);
  assert.deepEqual(wrongFields(v, { root: 4, type: 'aug', inv: 0 }, options), ['inv']);
  assert.deepEqual(wrongFields(v, { root: 4, type: 'maj', inv: 2 }, options), ['type']);
  // Só a inversão fundamental escolhida: Mi já não serve.
  assert.deepEqual(wrongFields(v, { root: 4, type: 'aug', inv: 0 }, { ...options, inv: [0] }), ['root']);
  const shown = renamed({ group: [3, 2, 1], v }, { root: 4, type: 'aug', inv: 2 });
  assert.deepEqual(shown.v.tones, [2, 0, 1]);
});

test('sem repetição seguida', () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  /** @type {NoteParams} */
  const params = { tuning: 'lisboa', strings: [1, 4], from: 0, to: 2 };
  /** @type {import('./music.js').Cell | null} */
  let previous = null;
  for (let i = 0; i < 500; i++) {
    const next = /** @type {import('./music.js').Cell} */ (some(noteStep(params, 'nome', previous, random)));
    if (previous) assert.notEqual(`${next.string}:${next.fret}`, `${previous.string}:${previous.fret}`);
    previous = next;
  }
  /** @type {import('./music.js').Where | null} */
  let where = null;
  for (let i = 0; i < 500; i++) {
    const next = /** @type {import('./music.js').Where} */ (some(noteStep(params, 'onde', where, random)));
    if (where) assert.notEqual(next.pc, where.pc);
    where = next;
  }
  // Só há uma casa: repete-se.
  const one = { ...params, strings: [1], from: 3, to: 3 };
  assert.ok(noteStep(one, 'nome', noteStep(one, 'nome', null, random), random));
});

test('Notas sem casas: diz a causa', () => {
  /** @type {NoteParams} */
  const params = { tuning: 'lisboa', strings: [2], from: 1, to: 1, naturals: true };
  assert.equal(some(noteFix(params)).cause, 'zone');
  assert.equal(noteStep(params, 'nome', null, Math.random), null);
  assert.equal(some(noteFix({ ...params, strings: [] })).cause, 'strings');
  assert.equal(noteFix({ ...params, naturals: false }), null);
});

// ---------- Desenhos tocáveis ----------

test('regra de tocável: até 4 trastos; com cordas soltas, nada acima do 5', () => {
  assert.ok(playable([5, 6, 7, 8]));
  assert.ok(!playable([8, 5, 6, 3]));
  assert.ok(!playable([5, 6, 7, 9]));
  assert.ok(playable([5, 6, 7, 9], 5));
  assert.ok(playable([0, 2, 5, 4]));
  assert.ok(!playable([0, 6, 7, 8]));
  assert.ok(!playable([0, 10, 12]));
});

const STRICT = { 3: COMFORT_SPAN, 4: COMFORT_SPAN };
const everyGroup = [...groups(3), ...groups(4)].map((g) => g.join(''));
/** @type {Omit<PoolParams, 'tuning'>} */
const everything = {
  roots: ROOTS.map((_, i) => i),
  types: TYPES,
  groups: everyGroup,
  inversions: [0, 1, 2, 3],
  limit: STRICT,
  from: 0,
  to: MAX_FRET,
};

test('Acordes: em todos os tipos, tons, grupos, inversões e afinações nenhum desenho viola a regra', () => {
  for (const tuning of TUNING_NAMES) {
    const pool = randomPool({ ...everything, tuning });
    assert.equal(pool.length, 12 * Object.keys(CHORDS).length); // cada tom de cada tipo tem desenhos
    for (const { root, type, shapes } of pool) {
      const { intervals } = CHORDS[type];
      for (const { group, frets, midis, inv } of shapes) {
        const where = `${tuning} ${ROOTS[root]} ${type} ${group} ${frets}`;
        const stopped = frets.filter((f) => f > 0);
        assert.ok(Math.max(...stopped) - Math.min(...stopped) + 1 <= 4, where);
        if (frets.includes(0)) assert.ok(Math.max(...frets) <= 5, where);
        assert.equal(group.length, intervals.length, where);
        for (let i = 1; i < group.length; i++) {
          const s = group[i];
          assert.equal(s, group[i - 1] - 1, where);
        }
        assert.deepEqual(
          midis,
          frets.map((f, i) => TUNINGS[tuning][group[i] - 1] + f),
          where,
        );
        for (let i = 1; i < midis.length; i++) {
          const m = midis[i];
          assert.ok(m > midis[i - 1], where);
        }
        assert.deepEqual(midis.map((m) => m % 12).sort(), intervals.map((i) => (root + i) % 12).sort(), where);
        assert.equal(midis[0] % 12, (root + intervals[inv]) % 12, where);
      }
    }
  }
});

test('não falta nenhum desenho: os mesmos que experimentando todos os trastos até ao 12', () => {
  for (const tuning of TUNING_NAMES) {
    for (const size of [3, 4]) {
      for (const group of groups(size)) {
        const found = new Map(); // "tom tipo" -> desenhos
        const fill = (/** @type {number[]} */ frets) => {
          if (frets.length < size) {
            for (let f = 0; f <= 12; f++) fill([...frets, f]);
            return;
          }
          const midis = frets.map((f, i) => TUNINGS[tuning][group[i] - 1] + f);
          if (!playable(frets) || midis.some((m, i) => i && m <= midis[i - 1])) return;
          if (size === 3 && midis[2] - midis[0] >= 12) return;
          const pcs = [...new Set(midis.map((m) => m % 12))];
          if (pcs.length !== size) return;
          for (const type of TYPES) {
            const { intervals } = CHORDS[type];
            if (intervals.length !== size) continue;
            for (let root = 0; root < 12; root++) {
              if (!intervals.every((i) => pcs.includes((root + i) % 12))) continue;
              const key = `${root} ${type}`;
              found.set(key, [...(found.get(key) ?? []), `${frets}`]);
            }
          }
        };
        fill([]);
        for (const type of TYPES.filter((t) => chordSize(t) === size)) {
          for (let root = 0; root < 12; root++) {
            const list = voicings({ root, type, group, tuning, limit: 4, to: 12 }).map((v) => `${v.frets}`);
            assert.deepEqual(list.sort(), (found.get(`${root} ${type}`) ?? []).sort(), `${tuning} ${root} ${type} ${group}`);
          }
        }
      }
    }
  }
});

test('dim7 e 7 nas cordas 6-5-4-3 passam a ter desenhos', () => {
  const count = (/** @type {ChordType} */ type) =>
    ROOTS.reduce((n, _, root) => n + voicings({ root, type, group: [6, 5, 4, 3], limit: 4, from: 0, to: 12 }).length, 0);
  assert.equal(count('dim7'), 44);
  assert.equal(count('dom7'), 47);
});

test('a correção de Acordes nunca alarga a abertura para lá de 4 e resulta sempre', () => {
  for (const type of TYPES) {
    for (const group of groups(chordSize(type))) {
      for (let inv = 0; inv < chordSize(type); inv++) {
        for (let root = 0; root < 12; root++) {
          const p = {
            ...everything,
            tuning: /** @type {Tuning} */ ('lisboa'),
            roots: [root],
            types: [type],
            groups: [group.join('')],
            inversions: [inv],
            from: 7,
            to: 7,
          };
          const fix = randomFix(p, COMFORT_SPAN);
          assert.deepEqual(
            Object.values(fix.patch.limit ?? STRICT).filter((l) => l > COMFORT_SPAN),
            [],
          );
          assert.ok(randomPool({ ...p, ...fix.patch }).length, `${root} ${type} ${group} ${inv}`);
        }
      }
    }
  }
});

test('ciclo: tríades com 4 e tétrades com 5, pela mais próxima, não deixam tons em falta', () => {
  assert.equal(cycleLimit('maj'), 4);
  assert.equal(cycleLimit('dim7'), STRETCH_SPAN);
  for (const tuning of TUNING_NAMES) {
    for (const type of TYPES) {
      const inversions = CHORDS[type].intervals.map((_, i) => i);
      for (const group of groups(chordSize(type))) {
        const o = { root: C, type, group, tuning, limit: cycleLimit(type), inversions, direction: 7, ...DEFAULT_ZONE };
        assert.equal(lacking(o), 0, `${tuning} ${type} ${group}`);
      }
    }
  }
});
