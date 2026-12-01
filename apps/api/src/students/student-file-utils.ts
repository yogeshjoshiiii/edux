export interface StudentImageType {
  contentType: string;
  extension: string;
}

export function detectStudentImageType(
  buffer: Buffer,
): StudentImageType | null {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return { contentType: 'image/png', extension: '.png' };
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 255 &&
    buffer[1] === 216 &&
    buffer[2] === 255
  ) {
    return { contentType: 'image/jpeg', extension: '.jpg' };
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { contentType: 'image/webp', extension: '.webp' };
  }

  return null;
}

export function escapeCsvCell(value: string | null): string {
  const safeValue = value ?? '';
  const formulaSafeValue = /^[\s\uFEFF]*[=+\-@]/.test(safeValue)
    ? `'${safeValue}`
    : safeValue;
  return `"${formulaSafeValue.replaceAll('"', '""')}"`;
}
