// O que os testes de browser têm em comum: o Chrome instalado, um servidor local que imita o GitHub Pages
// (ou um proxy, para o site público) e as esperas por condição.
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
export const CAMINHO = '/guitarra-portuguesa/';
export const TAMANHOS = ['375x812', '865x320', '1280x800'];
// Os testes de browser, parte a parte. O workflow corre uma por tarefa, com a mesma lista (há um teste).
export const PARTES = [
  ...TAMANHOS.map((size) => ({ nome: `e2e-${size}`, script: 'e2e.mjs', args: [size] })),
  ...['disposicao', 'instalar', 'atualizar'].map((nome) => ({ nome, script: `${nome}.mjs`, args: /** @type {string[]} */ ([]) })),
];
/** @type {Record<string, string>} */
export const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

/** O Chrome: o de CHROME_PATH ou o instalado no sítio habitual (Windows, Linux, macOS). */
export function chrome() {
  const { CHROME_PATH, PROGRAMFILES, LOCALAPPDATA } = process.env;
  if (CHROME_PATH) return CHROME_PATH;
  const windows = [PROGRAMFILES, process.env['PROGRAMFILES(X86)'], LOCALAPPDATA].flatMap((base) =>
    base ? [join(base, 'Google/Chrome/Application/chrome.exe')] : [],
  );
  const found = [
    ...windows,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find((path) => existsSync(path));
  if (!found) throw new Error('Chrome não encontrado: define a variável de ambiente CHROME_PATH.');
  return found;
}

/** A versão das caches, lida do sw.js da app em teste (pasta ou endereço). */
export async function versao(/** @type {string} */ alvo) {
  const source = /^https?:/.test(alvo) ? await (await fetch(new URL('sw.js', alvo))).text() : readFileSync(join(alvo, 'sw.js'), 'utf8');
  const found = source.match(/VERSION = '(v\d+)'/);
  if (!found) throw new Error('sw.js sem VERSION');
  return found[1];
}

const tracked = (/** @type {http.Server} */ server) => {
  /** @type {Set<import('node:stream').Duplex>} */
  const sockets = new Set();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
  });
  return () =>
    new Promise((resolve) => {
      server.close(resolve);
      for (const socket of sockets) socket.destroy();
    });
};

const listen = (/** @type {http.Server} */ server, port = 0) =>
  new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(/** @type {net.AddressInfo} */ (server.address()).port));
  });

/**
 * Serve a pasta em /guitarra-portuguesa/, numa porta livre (ou na pedida).
 * @param {string} pasta
 * @param {number} [port]
 */
export async function servidor(pasta, port = 0) {
  const server = http.createServer(async (req, res) => {
    const path = decodeURIComponent((req.url ?? '').split('?')[0]);
    const file = path.slice(CAMINHO.length) || 'index.html';
    const data = path.startsWith(CAMINHO) ? await readFile(join(pasta, file)).catch(() => null) : null;
    if (!data) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': TIPOS[extname(file)] ?? 'text/plain', 'Cache-Control': 'max-age=600' });
    res.end(data);
  });
  const stop = tracked(server);
  const used = await listen(server, port);
  return { port: used, url: `http://localhost:${used}${CAMINHO}`, stop };
}

/** Proxy para o site público: desligá-lo é a forma de ficar sem rede. */
export async function proxy(port = 0) {
  const server = http.createServer((_, res) => {
    res.writeHead(502);
    res.end();
  });
  server.on('connect', (req, client) => {
    const [host, target] = (req.url ?? '').split(':');
    const upstream = net.connect(Number(target), host, () => {
      client.write('HTTP/1.1 200 OK\r\n\r\n');
      upstream.pipe(client);
      client.pipe(upstream);
    });
    upstream.on('error', () => client.destroy());
    client.on('close', () => upstream.destroy());
  });
  const stop = tracked(server);
  return { port: /** @type {number} */ (await listen(server, port)), stop };
}

export const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
