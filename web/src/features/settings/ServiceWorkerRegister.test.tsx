import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceWorkerRegister } from './ServiceWorkerRegister';

function stubServiceWorker() {
  const register = vi.fn().mockResolvedValue({});
  Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
  return register;
}

describe('ServiceWorkerRegister', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  it('registers /sw.js for the whole site in a production build', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const register = stubServiceWorker();
    const { container } = render(<ServiceWorkerRegister />);
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });
    expect(container).toBeEmptyDOMElement();
  });

  it('does nothing in development, so `next dev` never serves stale pages from a worker', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const register = stubServiceWorker();
    render(<ServiceWorkerRegister />);
    expect(register).not.toHaveBeenCalled();
  });

  it('does nothing in browsers without service workers', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => render(<ServiceWorkerRegister />)).not.toThrow();
  });
});
