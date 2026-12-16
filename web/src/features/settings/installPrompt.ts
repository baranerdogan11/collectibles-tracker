// Remembers the browser's "this app can be installed" offer. Chrome, Edge and Samsung Internet fire
// `beforeinstallprompt` once, soon after the page loads, on whatever screen the reader opened first. So the root
// layout starts listening (PwaSetup), and the Settings screen's InstallCard reads what was caught here.

/** The browser's install offer. Not in TypeScript's DOM types yet. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type InstallState = { canPrompt: boolean; installed: boolean };

const INITIAL: InstallState = { canPrompt: false, installed: false };
let offer: InstallPromptEvent | null = null;
let state: InstallState = INITIAL;
const subscribers = new Set<() => void>();

function update(next: Partial<InstallState>) {
  state = { ...state, ...next }; // a new object, so React notices the change
  subscribers.forEach((notify) => notify());
}

/** Starts listening for the browser's offer. Returns a function that stops listening. */
export function listenForInstallPrompt(): () => void {
  function onOffer(event: Event) {
    event.preventDefault(); // keep Chrome's own mini bar away; the Install button opens the same dialog
    offer = event as InstallPromptEvent;
    update({ canPrompt: true });
  }
  function onInstalled() {
    offer = null;
    update({ canPrompt: false, installed: true });
  }
  window.addEventListener('beforeinstallprompt', onOffer);
  window.addEventListener('appinstalled', onInstalled);
  return () => {
    window.removeEventListener('beforeinstallprompt', onOffer);
    window.removeEventListener('appinstalled', onInstalled);
  };
}

/** Opens the browser's install dialog. An offer works only once, so it is dropped afterwards either way. */
export async function promptInstall(): Promise<void> {
  const current = offer;
  if (!current) return;
  offer = null;
  await current.prompt();
  const { outcome } = await current.userChoice;
  update({ canPrompt: false, installed: state.installed || outcome === 'accepted' });
}

export function subscribeToInstall(onChange: () => void): () => void {
  subscribers.add(onChange);
  return () => subscribers.delete(onChange);
}

export function getInstallState(): InstallState {
  return state;
}

/** On the server there is no browser and no offer. */
export function getServerInstallState(): InstallState {
  return INITIAL;
}

export function resetInstallStateForTests() {
  offer = null;
  state = INITIAL;
}
