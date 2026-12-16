import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getInstallState, listenForInstallPrompt, promptInstall, resetInstallStateForTests, subscribeToInstall } from './installPrompt';

function installPromptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

describe('installPrompt', () => {
  let stop: () => void;
  beforeEach(() => {
    stop = listenForInstallPrompt();
  });
  afterEach(() => {
    stop();
    resetInstallStateForTests();
  });

  it('keeps the browser’s install offer from the moment the app loads, on any screen', () => {
    const changed = vi.fn();
    const unsubscribe = subscribeToInstall(changed);
    const event = installPromptEvent('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(getInstallState().canPrompt).toBe(true);
    expect(changed).toHaveBeenCalled();
    unsubscribe();
  });

  it('opens the browser’s dialog once and records an accepted install', async () => {
    const event = installPromptEvent('accepted');
    window.dispatchEvent(event);
    await promptInstall();
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(getInstallState()).toEqual({ canPrompt: false, installed: true });
  });

  it('drops the offer after a "no" (the browser allows one prompt per offer)', async () => {
    window.dispatchEvent(installPromptEvent('dismissed'));
    await promptInstall();
    expect(getInstallState()).toEqual({ canPrompt: false, installed: false });
  });

  it('records an install made from the browser’s own menu', () => {
    window.dispatchEvent(new Event('appinstalled'));
    expect(getInstallState().installed).toBe(true);
  });

  it('keeps the same state object until something changes (React needs that)', () => {
    expect(getInstallState()).toBe(getInstallState());
  });
});
