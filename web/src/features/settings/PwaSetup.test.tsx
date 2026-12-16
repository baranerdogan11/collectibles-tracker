import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getInstallState, resetInstallStateForTests } from './installPrompt';
import { PwaSetup } from './PwaSetup';

function stubServiceWorker(existing: { unregister: () => void }[] = []) {
  const register = vi.fn().mockResolvedValue({});
  const getRegistrations = vi.fn().mockResolvedValue(existing);
  Object.defineProperty(navigator, 'serviceWorker', { value: { register, getRegistrations }, configurable: true });
  return { register, getRegistrations };
}

describe('PwaSetup', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    resetInstallStateForTests();
  });

  it('registers this build’s /sw.js for the whole site in a production build', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { register } = stubServiceWorker();
    const { container } = render(<PwaSetup />);
    expect(register).toHaveBeenCalledWith(expect.stringMatching(/^\/sw\.js\?v=.+/), {
      scope: '/',
      updateViaCache: 'none',
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('in development registers nothing and removes a worker left from a local production run', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const old = { unregister: vi.fn() };
    const { register } = stubServiceWorker([old]);
    render(<PwaSetup />);
    expect(register).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(old.unregister).toHaveBeenCalled());
  });

  it('does nothing with workers in browsers without them', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => render(<PwaSetup />)).not.toThrow();
  });

  it('starts catching the browser’s install offer as soon as the app loads', () => {
    render(<PwaSetup />);
    window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }));
    expect(getInstallState().canPrompt).toBe(true);
  });
});
