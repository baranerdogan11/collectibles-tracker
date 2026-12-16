'use client';

import { ErrorState } from '@/components/ui/ErrorState';

// Last-resort error screen for any route without its own error.tsx: glass card + "Try again", never a stack trace.
export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState titleAs="h1" onRetry={reset} />;
}
