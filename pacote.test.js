// O que se publica no GitHub Pages é esta lista, e só ela. E o workflow corre tudo o que o `npm run check` corre.
const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readdirSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { juntar } = require('./scripts/pacote.js');

test('o pacote publicado leva a app e mais nada', () => {
  const destino = mkdtempSync(join(tmpdir(), 'pacote-'));
  try {
    juntar(destino);
    // Lista escrita à mão de propósito: um ficheiro a mais ou a menos tem de ser decidido aqui.
    assert.deepEqual(readdirSync(destino, { recursive: true }).sort(), [
      'apple-touch-icon.png',
      'arranque.js',
      'atualizar.js',
      'escala.js',
      'escolha.js',
      'estado.js',
      'icon-192.png',
      'icon-512.png',
      'icon-maskable-512.png',
      'index.html',
      'instalar.js',
      'manifest.webmanifest',
      'music.js',
      'parametros.js',
      'perguntas.js',
      'pratica.js',
      'screenshot-escolha.png',
      'screenshot-pratica.png',
      'som.js',
      'style.css',
      'sw.js',
      'treino.js',
    ]);
  } finally {
    rmSync(destino, { recursive: true, force: true });
  }
});

test('o workflow corre todos os passos do npm run check', () => {
  const { scripts } = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8'));
  const workflow = readFileSync(join(__dirname, '.github/workflows/verificar.yml'), 'utf8');
  const steps = [...scripts.check.matchAll(/npm (?:run )?(\w+)/g)].map((m) => m[1]);
  assert.ok(steps.length >= 4);
  assert.deepEqual(
    steps.filter((s) => !new RegExp(`npm (run )?${s}\\b`).test(workflow)),
    [],
  );
});
