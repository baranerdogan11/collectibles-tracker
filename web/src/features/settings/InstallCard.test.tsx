import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallCard } from './InstallCard';
import { listenForInstallPrompt, resetInstallStateForTests } from './installPrompt';
import { renderWithSettings } from './renderWithSettings';

function stubDisplayMode(standalone: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: standalone && query === '(display-mode: standalone)',
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

/** What Chrome fires when the app can be installed (not in jsdom, so built by hand). */
function installPromptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

describe('InstallCard', () => {
  let stopListening: () => void;
  beforeEach(() => {
    stubDisplayMode(false);
    stopListening = listenForInstallPrompt(); // the root layout does this in the app (PwaSetup)
  });
  afterEach(() => {
    stopListening();
    resetInstallStateForTests();
    delete (navigator as { standalone?: boolean }).standalone;
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
  });

  it('offers a hint for the browser menu until the browser says it can install', () => {
    renderWithSettings(<InstallCard />);
    expect(screen.getByRole('heading', { name: 'Install the app' })).toBeInTheDocument();
    expect(screen.getByText(/Install app” or “Add to Home screen” in your browser’s menu/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows an Install button when the browser offers it, and opens the browser’s prompt on tap', async () => {
    renderWithSettings(<InstallCard />);
    const event = installPromptEvent('accepted');
    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true); // we show our own button instead of the browser's mini bar

    await userEvent.click(screen.getByRole('button', { name: 'Install app' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.getByText('You’re using the installed app.')).toBeInTheDocument());
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('hides the button again when the reader says no (the prompt can only be used once)', async () => {
    renderWithSettings(<InstallCard />);
    act(() => {
      window.dispatchEvent(installPromptEvent('dismissed'));
    });
    await userEvent.click(screen.getByRole('button', { name: 'Install app' }));
    await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument());
    expect(screen.getByText(/in your browser’s menu/)).toBeInTheDocument();
  });

  it('shows the Install button even when the offer came before Settings opened', () => {
    window.dispatchEvent(installPromptEvent('accepted'));
    renderWithSettings(<InstallCard />);
    expect(screen.getByRole('button', { name: 'Install app' })).toBeInTheDocument();
  });

  it('says the app is installed when it runs as an installed app', () => {
    stubDisplayMode(true);
    renderWithSettings(<InstallCard />);
    expect(screen.getByText('You’re using the installed app.')).toBeInTheDocument();
  });

  it('explains Add to Home Screen on iPhone and iPad, where there is no install prompt', () => {
    (navigator as { standalone?: boolean }).standalone = false;
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    renderWithSettings(<InstallCard />);
    expect(screen.getByText(/tap Share, then “Add to Home Screen”/)).toBeInTheDocument();
  });

  it('gives Safari on a Mac (no touch screen) the browser-menu hint, not the iPhone one', () => {
    (navigator as { standalone?: boolean }).standalone = false;
    renderWithSettings(<InstallCard />);
    expect(screen.getByText(/in your browser’s menu/)).toBeInTheDocument();
  });
});
