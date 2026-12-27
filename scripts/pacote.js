// node scripts/pacote.js [destino] : junta em _site/ só os ficheiros que se publicam.
const { copyFileSync, mkdirSync, readFileSync, rmSync } = require('node:fs');
const { dirname, join } = require('node:path');

const RAIZ = join(__dirname, '..');
const read = (/** @type {string} */ file) => readFileSync(join(RAIZ, file), 'utf8');

// A app (FILES do sw.js), o próprio sw.js e as capturas do manifest, que não vão para a cache.
function ficheiros() {
  const list = read('sw.js').match(/const FILES = \[([^\]]*)\]/)?.[1];
  if (!list) throw new Error('sw.js sem FILES');
  const app = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const { screenshots } = JSON.parse(read('manifest.webmanifest'));
  return [...app, 'sw.js', ...screenshots.map((/** @type {{ src: string }} */ s) => s.src)];
}

function juntar(destino = join(RAIZ, '_site')) {
  rmSync(destino, { recursive: true, force: true });
  for (const file of ficheiros()) {
    mkdirSync(dirname(join(destino, file)), { recursive: true });
    copyFileSync(join(RAIZ, file), join(destino, file));
  }
}

module.exports = { ficheiros, juntar };
if (require.main === module) juntar(process.argv[2]);
