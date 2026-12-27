// Um ficheiro da app que falte em FILES (sw.js) deixa o telemóvel sem ele quando está sem rede,
// ou mistura publicações. Este teste falha antes disso.
const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join, posix } = require('node:path');

const read = (/** @type {string} */ file) => readFileSync(join(__dirname, file), 'utf8');
const list = /** @type {RegExpMatchArray} */ (read('sw.js').match(/const FILES = \[([^\]]*)\]/))[1];
const FILES = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);

// Caminhos relativos usados por um ficheiro. Endereços externos, âncoras e data: ficam de fora.
const local = (/** @type {string[]} */ paths) => paths.filter((p) => !/^([a-z]+:|#|\/\/)/i.test(p)).map((p) => posix.normalize(p));
const matches = (/** @type {string} */ text, /** @type {RegExp} */ pattern) => [...text.matchAll(pattern)].map((m) => m[1] ?? m[2]);
const imports = (/** @type {string} */ file) =>
  local(matches(read(file), /^(?:import|export)\s(?:[^'"]*?\sfrom\s)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm)).map((p) =>
    posix.join(posix.dirname(file), p),
  );
const fromPage = () => local(matches(read('index.html'), /\s(?:src|href)="([^"]+)"/g));
// As capturas do manifest só servem a janela de instalação: não se guardam.
const fromManifest = () => local(JSON.parse(read('manifest.webmanifest')).icons.map((/** @type {{ src: string }} */ i) => i.src));

test('tudo o que o index.html, o manifest e os módulos usam está em FILES', () => {
  const used = new Set(['index.html', ...fromPage(), ...fromManifest()]);
  // Um Set também percorre o que se vai juntando: segue os imports até ao fim.
  for (const file of used) if (file.endsWith('.js')) for (const dep of imports(file)) used.add(dep);
  assert.ok(used.has('arranque.js') && used.has('music.js') && used.has('instalar.js'), 'os imports não foram seguidos');
  assert.deepEqual(
    [...used].filter((f) => !FILES.includes(f)),
    [],
  );
});

test('FILES só tem ficheiros que existem, sem repetidos', () => {
  assert.deepEqual(
    FILES.filter((f) => !existsSync(join(__dirname, f))),
    [],
  );
  assert.equal(new Set(FILES).size, FILES.length);
});
