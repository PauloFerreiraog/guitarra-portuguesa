// node testes/correr.mjs [--parte nome] [URL | pasta] : os testes de browser. Sem argumentos corre todas as
// partes da pasta do repositório: os conjuntos uns atrás dos outros, as partes de cada um em paralelo.
// Com --parte corre só essa (o workflow dá um computador a cada).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PARTES, RAIZ } from './comum.mjs';

const { values, positionals } = parseArgs({ options: { parte: { type: 'string' } }, allowPositionals: true });
const alvo = positionals[0] ?? RAIZ;
const escolhidas = PARTES.filter((p) => !values.parte || p.nome === values.parte);
if (!escolhidas.length) throw new Error(`Parte desconhecida: ${values.parte}. Há ${PARTES.map((p) => p.nome).join(', ')}.`);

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
for (const script of new Set(escolhidas.map((p) => p.script))) {
  const start = Date.now();
  // A atualização publica versões inventadas num servidor próprio: não se aplica ao site público.
  const parts = script === 'atualizar.mjs' && /^https?:/.test(alvo) ? [] : escolhidas.filter((p) => p.script === script);
  const results = await Promise.all(parts.map((p) => run(script, [...p.args, alvo])));
  let oks = 0;
  results.forEach(({ out, code }, i) => {
    console.log(`\n===== ${parts[i].nome} (saída ${code}) =====\n${out}`);
    oks += out.match(/^ok /gm)?.length ?? 0;
    if (code) failed.push(parts[i].nome);
  });
  total += oks;
  console.log(parts.length ? `${script}: ${oks} ok em ${Math.round((Date.now() - start) / 1000)} s` : `${script}: não se aplica ao site público`);
}
console.log(failed.length ? `\nFALHOU: ${failed.join(', ')}` : `\nTUDO OK: ${total} verificações de browser`);
process.exit(failed.length ? 1 : 0);
