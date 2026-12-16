import { describe, expect, it } from 'vitest';
import { positionKey, suggestionKey } from './readingText';

describe('positionKey (same cut-offs as ct/model/interpret.py)', () => {
  it.each([
    [-0.2, 'below'],
    [0, 'bottom'],
    [0.2, 'bottom'],
    [0.33, 'bottom'],
    [0.5, 'middle'],
    [0.66, 'top'],
    [0.8, 'top'],
    [1, 'top'],
    [1.3, 'above'],
  ] as const)('%s → %s', (position, key) => {
    expect(positionKey(position)).toBe(key);
  });

  it('has no text for a missing position', () => {
    expect(positionKey(null)).toBeNull();
  });
});

describe('suggestionKey', () => {
  it('turns the API code into a message key', () => {
    expect(suggestionKey('good_time_to_offer')).toBe('goodTimeToOffer');
    expect(suggestionKey('pull_back')).toBe('pullBack');
    expect(suggestionKey(null)).toBeNull();
  });
});
