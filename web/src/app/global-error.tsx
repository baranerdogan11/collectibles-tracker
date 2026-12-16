'use client';

import en from '../../messages/en/common.json';
import tr from '../../messages/tr/common.json';
import '@/styles/globals.css';

// Catches errors in the root layout itself, where the language provider may not exist yet, so it
// reads both message files directly and shows the line in English and Turkish.
type GlobalErrorProps = {
  error: Error & { digest?: string };
  /** Asks the server for the page again (Next.js 16.3+). */
  retry: () => void;
  /** Redraws without asking the server again: not used. */
  reset: () => void;
};

export default function GlobalError({ retry }: GlobalErrorProps) {
  return (
    <html lang="en">
      <body>
        <main id="main" style={{ padding: 'var(--space-5)' }}>
          <h1>{en.state.errorTitle}</h1>
          <p lang="en">{en.state.globalError}</p>
          <p lang="tr">{tr.state.globalError}</p>
          <button type="button" onClick={retry}>
            {en.state.retry} · {tr.state.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
