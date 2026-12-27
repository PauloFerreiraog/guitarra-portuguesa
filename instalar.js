// A janela nativa de instalação.
import { reloadIfOutdated, setPrompting } from './atualizar.js';

// ---------- Instalar ----------

// Não há nada desenhado no site: abre-se a janela nativa do browser. O Chrome exige um toque,
// por isso o convite fica guardado até ao primeiro toque num botão da escolha ou em "Terminar".
// Uma só vez por abertura da página e nunca durante a prática. Só em telemóveis.
/** @typedef {Event & { prompt: () => Promise<unknown>, userChoice: Promise<unknown> }} InstallEvent */
/** @type {InstallEvent | null} */
let installEvent = null;
let installDone = matchMedia('(display-mode: standalone)').matches; // já pedida ou já instalada

// Pelo aparelho que o browser diz ser, nunca pelo tamanho do ecrã. Sem userAgentData, conta o Android no user agent.
const { userAgentData } = /** @type {Navigator & { userAgentData?: { mobile: boolean } }} */ (navigator);
const phone = userAgentData?.mobile ?? /Android/.test(navigator.userAgent);

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // também no computador: o browser não a propõe por iniciativa própria
  if (phone && !installDone) installEvent = /** @type {InstallEvent} */ (e);
});
addEventListener('appinstalled', () => {
  installDone = true;
  installEvent = null;
});
// No documento: corre depois da ação do próprio botão.
document.addEventListener('click', async (e) => {
  if (!installEvent || !(/** @type {Element} */ (e.target).closest('#choose button, #exit'))) return;
  const event = installEvent;
  installEvent = null;
  installDone = true;
  setPrompting(true);
  try {
    await event.prompt();
    await event.userChoice;
  } catch {
    // Sem janela, a app segue como estava.
  }
  setPrompting(false);
  reloadIfOutdated();
});
