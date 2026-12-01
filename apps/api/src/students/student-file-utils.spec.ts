import { describe, expect, it } from 'vitest';
import { detectStudentImageType, escapeCsvCell } from './student-file-utils.js';

describe('student file utilities', () => {
  it('accepts supported image signatures and rejects renamed non-image data', () => {
    expect(
      detectStudentImageType(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])),
    ).toEqual({ contentType: 'image/png', extension: '.png' });
    expect(
      detectStudentImageType(Buffer.from('not an image named photo.png')),
    ).toBe(null);
  });

  it('escapes CSV syntax and prevents spreadsheet formula execution', () => {
    expect(escapeCsvCell('=HYPERLINK("https://example.test")')).toBe(
      `"'=HYPERLINK(""https://example.test"")"`,
    );
    expect(escapeCsvCell('  =1+1')).toBe(`"'  =1+1"`);
    expect(escapeCsvCell('Class, "Blue"')).toBe('"Class, ""Blue"""');
    expect(escapeCsvCell(null)).toBe('""');
  });
});
