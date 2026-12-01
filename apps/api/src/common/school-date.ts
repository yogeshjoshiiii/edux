export function getSchoolDate(timeZone: string, date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = values.get('year');
  const month = values.get('month');
  const day = values.get('day');

  if (!year || !month || !day) {
    throw new Error('Unable to determine the school-local date.');
  }

  return `${year}-${month}-${day}`;
}

export function schoolDateAsUtcDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
