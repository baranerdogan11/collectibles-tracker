'use client';

import { ErrorState } from '@/components/ui/ErrorState';

type RootErrorProps = {
  error: Error & { digest?: string };
  /** Asks the server for the page again (Next.js 16.3+): the only thing that helps after an API failure. */
  retry: () => void;
  /** Redraws without asking the server again, so it would show the same failure: not used. */
  reset: () => void;
};

// Last-resort error screen for any route without its own error.tsx: glass card + "Try again", never a stack trace.
export default function RootError({ retry }: RootErrorProps) {
  return <ErrorState titleAs="h1" onRetry={retry} />;
}
