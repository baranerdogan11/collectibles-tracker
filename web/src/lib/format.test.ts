import { describe, expect, it } from 'vitest';
import { formatChange, formatDate, formatPercent } from './format';

describe('formatChange', () => {
  it('shows a rise with a plus sign and one decimal in English', () => {
    expect(formatChange(0.042, 'en')).toBe('+4.2%');
  });

  it('puts the percent sign first and uses a decimal comma in Turkish', () => {
    expect(formatChange(-0.03, 'tr')).toBe('-%3,0');
  });

  it('shows a dash when there is no change to report', () => {
    expect(formatChange(null, 'en')).toBe('—');
  });

  it('shows zero without a sign', () => {
    expect(formatChange(0, 'en')).toBe('0.0%');
  });
});

describe('formatPercent', () => {
  it('shows a share without a sign', () => {
    expect(formatPercent(0.25, 'en')).toBe('25.0%');
    expect(formatPercent(0.25, 'tr')).toBe('%25,0');
  });

  it('shows a dash for null', () => {
    expect(formatPercent(null, 'en')).toBe('—');
  });
});

describe('formatDate', () => {
  it('writes an API date in the reader’s language without shifting the day', () => {
    expect(formatDate('2026-12-15', 'en')).toBe('Dec 15, 2026');
    expect(formatDate('2026-12-15', 'tr')).toBe('15 Ara 2026');
  });
});
