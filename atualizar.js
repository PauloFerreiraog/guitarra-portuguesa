// O service worker e a passagem para uma versão nova.
import { $ } from './estado.js';

// ---------- Versão nova ----------

let outdated = false; // há uma publicação mais recente do que a desta página
let prompting = false; // a janela de instalação está aberta

// Só na escolha: a meio da prática fica à espera de "Terminar".
export function reloadIfOutdated() {
  if (outdated && !prompting && $('play').hidden && !history.state?.play) location.reload();
}

/** @param {boolean} open */
export function setPrompting(open) {
  prompting = open;
}

export function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    const ask = (/** @type {ServiceWorker} */ worker, /** @type {string} */ message) =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (e) => resolve(e.data);
        worker.postMessage(message, [channel.port2]);
      });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(async (registration) => {
      const running = navigator.serviceWorker.ready.then(({ active }) => ask(/** @type {ServiceWorker} */ (active), 'versao'));
      // Uma app instalada pode ficar aberta dias: procurar versão nova ao voltar.
      document.addEventListener('visibilitychange', async () => {
        if (document.hidden) return;
        registration.update().catch(() => {});
        const mine = await running;
        const latest = await ask(/** @type {ServiceWorker} */ (registration.active), 'procurar');
        if (!mine || !latest) return;
        outdated = latest !== mine;
        reloadIfOutdated();
      });
    });
  }
}
