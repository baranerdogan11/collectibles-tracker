import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import GlobalError from './global-error';
import RootError from './error';

// Next.js 16 gives error pages two buttons to press: `reset` only redraws the page that just failed,
// `retry` asks the server for it again. After an API failure only `retry` can help.
describe('root error page', () => {
  it('"Try again" asks the server again (retry), not just a redraw (reset)', async () => {
    const retry = vi.fn();
    const reset = vi.fn();
    renderWithIntl(<RootError error={new Error('secret detail')} retry={retry} reset={reset} />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(reset).not.toHaveBeenCalled();
    expect(screen.queryByText(/secret detail/)).not.toBeInTheDocument();
  });
});

describe('global error page', () => {
  it('"Try again" asks the server again (retry)', async () => {
    const retry = vi.fn();
    const reset = vi.fn();
    // It renders its own <html>; React Testing Library mounts it inside a div, which is fine for the button.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<GlobalError error={new Error('boom')} retry={retry} reset={reset} />);
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(retry).toHaveBeenCalledOnce();
    expect(reset).not.toHaveBeenCalled();
  });
});
