import type { Metadata } from 'next';
import { DevUiGallery } from './DevUiGallery';

// Reviewer-only page (not in the nav): every shared ui part in one place. Sample text here is
// demo data for developers, not app copy, so it is not in the message files.
export const metadata: Metadata = { title: 'UI parts', robots: { index: false, follow: false } };

export default function DevUiPage() {
  return <DevUiGallery />;
}
