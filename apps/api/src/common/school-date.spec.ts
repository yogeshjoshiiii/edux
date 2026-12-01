import { describe, expect, it } from 'vitest';
import { getSchoolDate, schoolDateAsUtcDate } from './school-date.js';

describe('school date helpers', () => {
  it('uses the school timezone when determining the day', () => {
    const instant = new Date('2026-01-02T18:30:00.000Z');

    expect(getSchoolDate('Asia/Kathmandu', instant)).toBe('2026-01-03');
    expect(getSchoolDate('UTC', instant)).toBe('2026-01-02');
  });

  it('maps a school-local calendar day to a UTC date-only value', () => {
    expect(schoolDateAsUtcDate('2026-01-03').toISOString()).toBe(
      '2026-01-03T00:00:00.000Z',
    );
  });
});
