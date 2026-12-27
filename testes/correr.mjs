// node testes/correr.mjs [URL | pasta] : os quatro conjuntos de testes de browser, uns atrás dos outros
// (cada um já corre em paralelo por dentro). Sem argumento serve a pasta do repositório.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RAIZ, TAMANHOS } from './comum.mjs';

const alvo = process.argv[2] ?? RAIZ;

const run = (/** @type {string} */ script, /** @type {string[]} */ args) =>
  /** @type {Promise<{ out: string, code: number | null }>} */ (
    new Promise((resolve) => {
      let out = '';
      const child = spawn(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args]);
      child.stdout.on('data', (data) => {
        out += data;
      });
      child.stderr.on('data', (data) => {
        out += data;
      });
      child.on('close', (code) => resolve({ out, code }));
    })
  );

/** @type {string[]} */
const failed = [];
let total = 0;
/** @type {[string, string[][]][]} */
const suites = [
  ['e2e.mjs', TAMANHOS.map((size) => [size, alvo])],
  ['disposicao.mjs', [[alvo]]],
  ['instalar.mjs', [[alvo]]],
  // A atualização publica versões inventadas num servidor próprio: não se aplica ao site público.
  ['atualizar.mjs', /^https?:/.test(alvo) ? [] : [[alvo]]],
];
for (const [script, parts] of suites) {
  const start = Date.now();
  const results = await Promise.all(parts.map((args) => run(script, args)));
  let oks = 0;
  results.forEach(({ out, code }, i) => {
    console.log(`\n===== ${script} ${parts[i][0]} (saída ${code}) =====\n${out}`);
    oks += out.match(/^ok /gm)?.length ?? 0;
    if (code) failed.push(`${script} ${parts[i][0]}`);
  });
  total += oks;
  console.log(parts.length ? `${script}: ${oks} ok em ${Math.round((Date.now() - start) / 1000)} s` : `${script}: não se aplica ao site público`);
}
console.log(failed.length ? `\nFALHOU: ${failed.join(', ')}` : `\nTUDO OK: ${total} verificações de browser`);
process.exit(failed.length ? 1 : 0);
