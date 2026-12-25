import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHORDS, ROOTS, TUNINGS, MAX_FRET, groups, chordSize, spell, noteName, span,
  voicings, pingPong, sequenceA, sequenceB, sequenceC,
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
