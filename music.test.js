import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHORDS, ROOTS, TUNINGS, MAX_FRET, DEFAULT_ZONE, lacking, sequenceFix, groups, chordSize, spell, noteName, span,
  voicings, pingPong, sequenceA, sequenceB, sequenceC, randomPool, randomStep, randomFix,
} from './music.js';

const C = 0;
const F = 5;
const G = 7;
const TOP = [3, 2, 1];
const frets = (list) => list.map((v) => v.frets.join('-'));
const base = { root: C, type: 'maj', group: TOP, tuning: 'lisboa', limit: 4 };
const names = (root, type) => spell(root, type).map((n) => noteName(n, 'letras')).join(' ');

test('1. Dó maior, cordas 3-2-1, limite 4', () => {
  const list = voicings(base);
  assert.deepEqual(frets(list), ['3-3-5', '8-7-8', '12-10-13', '15-15-17', '20-19-20']);
  assert.deepEqual(list.map((v) => v.inv), [2, 0, 1, 2, 0]);
});

test('2. Dó maior, cordas 6-5-4', () => {
  const all = voicings({ ...base, group: [6, 5, 4], limit: 7 });
  assert.ok(frets(all.filter((v) => v.inv === 0)).includes('10-7-8'));
  const first = all.find((v) => v.frets.join('-') === '14-10-13');
  assert.equal(first.inv, 1);
  assert.equal(span(first.frets), 5);
  assert.ok(!frets(voicings({ ...base, group: [6, 5, 4] })).includes('14-10-13'));
});

test('3. Dó maj7, cordas 4-3-2-1, fundamental', () => {
  const list = voicings({ ...base, type: 'maj7', group: [4, 3, 2, 1], limit: 6, inversions: [0] });
  assert.ok(frets(list).includes('13-12-10-12'));
});

test('4. ciclos de quartas e quintas', () => {
  const cycle = (direction) =>
    sequenceC({ ...base, direction }).map((s) => ROOTS[s.root]).join(' ');
  assert.equal(cycle(5), 'C F Bb Eb Ab Db F# B E A D G');
  assert.equal(cycle(7), 'C G D A E B F# Db Ab Eb Bb F');
});

test('5. inversão mais próxima a partir de Dó 3-3-5', () => {
  const fourths = sequenceC({ ...base, direction: 5 });
  const fifths = sequenceC({ ...base, direction: 7 });
  assert.equal(fourths[0].v.frets.join('-'), '3-3-5');
  assert.equal(fourths[1].root, F);
  assert.equal(fourths[1].v.frets.join('-'), '5-3-6');
  assert.equal(fifths[1].root, G);
  assert.equal(fifths[1].v.frets.join('-'), '3-2-3');
});

test('6. as notas nos trastos são as do acorde, na ordem da inversão', () => {
  for (const tuning of Object.keys(TUNINGS)) {
    for (const type of Object.keys(CHORDS)) {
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
              assert.equal(midi % 12, (root + intervals[(v.inv + i) % intervals.length]) % 12);
              if (i) assert.ok(midi > v.midis[i - 1] && midi - v.midis[0] < 12);
            });
          }
        }
      }
    }
  }
});

test('7. em Coimbra o mesmo acorde fica 2 trastos acima', () => {
  for (const type of Object.keys(CHORDS)) {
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
  const count = (size, limit) => {
    let n = 0;
    for (const type of Object.keys(CHORDS).filter((t) => chordSize(t) === size)) {
      for (const group of groups(size)) {
        for (let inv = 0; inv < size; inv++) {
          let shape;
          for (let root = 0; !shape && root < 12; root++) {
            shape = voicings({ root, type, group, inversions: [inv] }).find((v) => v.frets.every((f) => f > 0));
          }
          if (span(shape.frets) <= limit) n++;
        }
      }
    }
    return n;
  };
  assert.deepEqual([4, 5, 6, 7].map((l) => count(4, l)), [11, 32, 55, 60]);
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

test('sequências: ida e volta, zona fixa e inversão fixa', () => {
  assert.deepEqual(pingPong([1, 2, 3]), [1, 2, 3, 2]);
  assert.deepEqual(pingPong([1]), [1]);
  assert.deepEqual(pingPong([]), []);
  assert.equal(sequenceA(base).length, 8);

  const b = sequenceB({ ...base, zone: 0 });
  assert.deepEqual(b.steps.map((s) => s.group.join('')), ['654', '543', '432', '321', '432', '543']);
  const ref = b.steps[0].v.mean;
  for (const s of b.steps) {
    for (const v of voicings({ ...base, group: s.group })) {
      assert.ok(Math.abs(s.v.mean - ref) <= Math.abs(v.mean - ref));
    }
  }
  assert.equal(sequenceB({ ...base, zone: 99 }).zone, b.zones - 1);
  assert.equal(sequenceB({ ...base, inversions: [] }).steps.length, 0);

  const fixed = sequenceC({ ...base, direction: 5, mode: 'fixa', inversion: 1 });
  assert.ok(fixed.every((s) => s.v.inv === 1));
  assert.ok(sequenceC({ ...base, direction: 5, inversions: [] }).every((s) => s.v === null));
  assert.equal(sequenceA({ ...base, inversions: [] }).length, 0);
});

// Gerador com semente (mulberry32), para os sorteios se repetirem.
const seeded = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const draw = (pool, n, random = seeded(1)) => {
  const list = [];
  for (let i = 0; i < n; i++) list.push(randomStep(pool, list.at(-1), random));
  return list;
};
const id = (s) => `${s.root}|${s.type}|${s.v.group}|${s.v.frets}`;
const params = {
  roots: [C, F, G], types: ['maj', 'm7'], groups: ['321', '432', '4321'], inversions: [0, 2],
  tuning: 'lisboa', limit: { 3: 4, 4: 6 }, from: 3, to: 15,
};

test('D: respeita todos os parâmetros, não repete e chega a todos os desenhos', () => {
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

test('D: o limite é o do tamanho do acorde e a zona inclui os extremos', () => {
  const spans = (limit) => randomPool({ ...params, from: 0, to: 22, limit })
    .flatMap((c) => c.shapes.map((v) => [v.group.length, span(v.frets)]));
  const list = spans({ 3: 3, 4: 7 });
  assert.ok(list.every(([n, s]) => s <= (n === 3 ? 3 : 7)));
  assert.ok(list.some(([n, s]) => n === 4 && s > 3)); // as tétrades usam o seu próprio limite
  const [only] = randomPool({ ...params, roots: [C], types: ['maj'], groups: ['321'], inversions: [2], from: 3, to: 5 });
  assert.deepEqual(frets(only.shapes), ['3-3-5']);
});

test('D: cada acorde sai com a mesma frequência, tenha muitos ou poucos desenhos', () => {
  const shape = voicings(base);
  const pool = [{ root: 0, type: 'maj', shapes: shape.slice(0, 1) }, { root: 5, type: 'maj', shapes: voicings({ ...base, root: 5 }) },
    { root: 7, type: 'maj', shapes: voicings({ ...base, root: 7 }) }];
  const counts = {};
  for (const s of draw(pool, 6000)) counts[s.root] = (counts[s.root] ?? 0) + 1;
  for (const n of Object.values(counts)) assert.ok(Math.abs(n - 2000) < 150, String(n));
});

test('D: um só acorde nunca repete o desenho; 1 e 0 desenhos', () => {
  const one = randomPool({ ...params, roots: [C], types: ['maj'], from: 0, to: 22, inversions: [0, 1, 2] });
  const seen = draw(one, 300);
  seen.forEach((s, i) => i && assert.notEqual(id(s), id(seen[i - 1])));
  const single = randomPool({ ...params, roots: [C], types: ['maj'], groups: ['321'], inversions: [2], from: 3, to: 5 });
  assert.equal(new Set(draw(single, 5).map(id)).size, 1);
  assert.deepEqual(randomPool({ ...params, roots: [] }), []);
  assert.equal(randomStep([], null, seeded(1)), null);
});

test('D: acordes enarmónicos não repetem o mesmo desenho seguido', () => {
  const pool = randomPool({ ...params, roots: [C, 4, 8], types: ['aug'], from: 0, to: 22, inversions: [0, 1, 2] });
  const seen = draw(pool, 2000);
  seen.forEach((s, i) => i && assert.notEqual(`${s.v.group}|${s.v.frets}`, `${seen[i - 1].v.group}|${seen[i - 1].v.frets}`));
});

test('D: a correção de 0 desenhos resolve a causa', () => {
  const ok = { ...params, from: 0, to: 22 };
  const check = (change, cause) => {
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

test('D: qualquer escolha de um só acorde, grupo e inversão tem correção que resulta', () => {
  for (const type of Object.keys(CHORDS)) {
    for (const group of groups(chordSize(type))) {
      for (let inv = 0; inv < chordSize(type); inv++) {
        for (const [from, to] of [[0, 22], [7, 7]]) {
          const p = { ...params, roots: [C], types: [type], groups: [group.join('')], inversions: [inv], from, to, limit: { 3: 3, 4: 3 } };
          if (randomPool(p).length) continue;
          assert.ok(randomPool({ ...p, ...randomFix(p).patch }).length, `${type} ${group} ${inv} ${from}`);
        }
      }
    }
  }
});

// ---------- Zona por defeito ----------

const zoned = { ...base, ...DEFAULT_ZONE, direction: 5, inversions: [0, 1, 2] };
const inside = (v, from = 0, to = 12) => v.frets.every((f) => f >= from && f <= to);

test('zona por defeito 0 a 12: Dó maior, cordas 3-2-1, limite 4 dá só 3-3-5 e 8-7-8', () => {
  assert.deepEqual(DEFAULT_ZONE, { from: 0, to: 12 });
  assert.deepEqual(frets(voicings(zoned)), ['3-3-5', '8-7-8']);
  assert.deepEqual(frets(sequenceA(zoned).map((s) => s.v)), ['3-3-5', '8-7-8']);
});

test('a zona vale para B, C (nas duas formas) e D, e C começa na posição mais grave dentro dela', () => {
  const zone = { from: 5, to: 12 };
  const o = { ...zoned, ...zone };
  const b = sequenceB(o);
  assert.ok(b.steps.every((s) => inside(s.v, 5, 12)));
  assert.equal(b.zones, voicings({ ...o, group: [6, 5, 4] }).length);
  for (const mode of ['proxima', 'fixa']) {
    const steps = sequenceC({ ...o, mode, inversion: 0 });
    assert.ok(steps.every((s) => !s.v || inside(s.v, 5, 12)), mode);
    assert.deepEqual(steps[0].v, voicings({ ...o, inversions: mode === 'fixa' ? [0] : o.inversions })[0]);
  }
  assert.equal(sequenceC(o)[0].v.frets.join('-'), '8-7-8');
  const pool = randomPool({ ...params, ...DEFAULT_ZONE });
  assert.ok(pool.every((c) => c.shapes.every((v) => inside(v))));
});

test('o aviso aponta a causa certa e a correção não deixa nada em falta', () => {
  const check = (exercise, o, cause) => {
    assert.ok(lacking(exercise, o) > 0, `${exercise} ${cause}`);
    const fix = sequenceFix(exercise, o);
    assert.equal(fix.cause, cause, `${exercise} ${cause}`);
    assert.equal(lacking(exercise, { ...o, ...fix.patch }), 0, `${exercise} ${cause}`);
  };
  for (const exercise of ['A', 'B', 'C']) assert.equal(sequenceFix(exercise, zoned), null);
  check('A', { ...zoned, from: 10, to: 10 }, 'zone');
  check('B', { ...zoned, from: 10, to: 10 }, 'zone');
  check('C', { ...zoned, from: 3, to: 5 }, 'zone');
  check('C', { ...zoned, type: 'maj7', group: [4, 3, 2, 1], limit: 4, mode: 'fixa', inversion: 1 }, 'limit');
  assert.equal(sequenceFix('A', { ...zoned, inversions: [] }).cause, 'inversions');
});

test('qualquer escolha de A, B ou C numa zona apertada tem correção que resulta', () => {
  for (const type of Object.keys(CHORDS)) {
    const size = chordSize(type);
    for (const group of groups(size)) {
      for (let inversion = 0; inversion < size; inversion++) {
        for (const exercise of ['A', 'B', 'C']) {
          const o = { ...zoned, type, group, mode: 'fixa', inversion, inversions: [inversion], limit: 3, from: 7, to: 9 };
          const fix = sequenceFix(exercise, o);
          if (fix) assert.equal(lacking(exercise, { ...o, ...fix.patch }), 0, `${exercise} ${type} ${group} ${inversion}`);
        }
      }
    }
  }
});

test('D: até ao 12 a correção de uma zona sem desenhos alarga a zona', () => {
  const p = { ...params, roots: [C], types: ['maj'], groups: ['321'], inversions: [1], ...DEFAULT_ZONE };
  assert.equal(randomPool(p).length, 0); // Dó maior, 1.ª inversão nas 3-2-1: só em 12-10-13
  assert.equal(randomFix(p).cause, 'zone');
});
