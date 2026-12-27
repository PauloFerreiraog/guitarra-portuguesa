// Rede primeiro, a cache só como recurso. Os ficheiros andam sempre em conjunto: uma abertura
// recebe todos da mesma publicação, ou todos da última que ficou guardada inteira.
//
// - O conjunto é descarregado todo (sempre a revalidar: o GitHub Pages deixa guardar 10 minutos)
//   e depois outra vez. Se algum pedido falhar ou as duas passagens diferirem (publicação a meio),
//   é deitado fora.
// - Cada conjunto vai para a sua cache; a assinatura é escrita no fim e é ela que o dá por completo.
// - A abertura fica presa ao conjunto, em memória, para os ficheiros que a página pede a seguir.
// - Sem rede, ou se o conjunto demorar mais de LIMIT, abre o guardado; o descarregamento
//   continua e serve a abertura seguinte.
//
// Mudar VERSION quando este ficheiro mudar. Os outros ficheiros chegam sem isso.
const VERSION = 'v11';
const PREFIX = 'guitarra-portuguesa-';
const CACHE = PREFIX + VERSION;
const FILES = [
  'index.html',
  'style.css',
  'app.js',
  'music.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
];
const MARK = 'assinatura';
const LIMIT = 3000;
const pins = new Map(); // id da página -> conjunto com que abriu

const download = () =>
  Promise.all(
    FILES.map(async (file) => {
      const response = await fetch(file, { cache: 'no-cache' });
      if (!response.ok || response.redirected) throw new Error(file);
      return { file, headers: response.headers, body: await response.arrayBuffer() };
    }),
  );

// Pelo conteúdo e não pelo ETag: o Pages muda os ETag todos em cada publicação.
async function sign(set) {
  const hashes = await Promise.all(set.map(async ({ body }) => new Uint8Array(await crypto.subtle.digest('SHA-256', body))));
  return hashes.map((h) => Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('')).join('.');
}

const ours = async () => (await caches.keys()).filter((k) => k.startsWith(`${CACHE}-`)).sort();

// O conjunto completo mais recente, ou null.
async function stored() {
  for (const name of (await ours()).reverse()) {
    const cache = await caches.open(name);
    const [mark, ...responses] = await Promise.all([MARK, ...FILES].map((key) => cache.match(key)));
    if (mark && responses.every(Boolean)) {
      return { signature: await mark.text(), files: new Map(FILES.map((file, i) => [file, responses[i]])) };
    }
  }
  return null;
}

async function save(name, { signature, files }) {
  try {
    const cache = await caches.open(name);
    await Promise.all([...files].map(([file, response]) => cache.put(file, response.clone())));
    await cache.put(MARK, new Response(signature));
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
  await Promise.all((await ours()).filter((k) => k < name).map((k) => caches.delete(k)));
}

async function refresh() {
  const name = `${CACHE}-${Date.now()}`; // pela hora do pedido: um atrasado não passa à frente
  const set = await download();
  const signature = await sign(set);
  if (signature !== (await sign(await download()))) throw new Error('publicação a meio');
  // no-store: com o max-age do Pages, o browser reutilizava um app.js antigo sem perguntar aqui.
  const files = new Map(
    set.map(({ file, headers, body }) => {
      const own = new Headers(headers);
      own.set('Cache-Control', 'no-store');
      return [file, new Response(body, { headers: own })];
    }),
  );
  const snapshot = { signature, files };
  // Sem espaço para guardar, o que veio da rede serve na mesma.
  if ((await stored())?.signature !== signature) await save(name, snapshot).catch(() => {});
  return snapshot;
}

async function choose(fresh) {
  const saved = await stored();
  if (!saved) return fresh;
  return Promise.race([
    fresh.catch(() => saved),
    new Promise((resolve) => {
      setTimeout(resolve, LIMIT, saved);
    }),
  ]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    refresh()
      .then(stored)
      .then((saved) => {
        if (!saved) throw new Error('nada guardado');
        return self.skipWaiting();
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Só apaga caches desta app: a origem é partilhada com outros sites do mesmo utilizador.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && !k.startsWith(`${CACHE}-`)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { scope } = self.registration;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const file = request.url.slice(scope.length).split(/[?#]/)[0] || 'index.html';
  if (!FILES.includes(file)) return;
  let snapshot;
  if (request.mode === 'navigate') {
    const fresh = refresh();
    event.waitUntil(fresh.catch(() => {}));
    snapshot = choose(fresh);
    pins.set(event.resultingClientId, snapshot);
  } else {
    snapshot = pins.get(event.clientId) ?? stored();
  }
  event.respondWith(snapshot.catch(() => null).then((s) => s?.files.get(file).clone() ?? fetch(request)));
});

// A página pergunta com que assinatura abriu ('versao') e qual é a publicada ('procurar').
self.addEventListener('message', (event) => {
  const [port] = event.ports;
  const snapshot = event.data === 'procurar' ? refresh() : Promise.resolve(pins.get(event.source.id) ?? stored());
  event.waitUntil(
    snapshot
      .then(
        (s) => s?.signature,
        () => null,
      )
      .then((signature) => port.postMessage(signature)),
  );
});
