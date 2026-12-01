/** Shared by both DateField builds — kept out of the components so the web
 *  file can import them without `./DateField` resolving back to itself. */

export function toIso(date: Date): string {
  // Local calendar date, not UTC — a birthday must not shift by a day for
  // anyone west of Greenwich.
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatLong(value: string): string {
  const date = parseIso(value);
  if (!date) return value;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** For narrow columns, where a spelled-out month would overflow. */
export function formatShort(value: string): string {
  const date = parseIso(value);
  if (!date) return value;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit' });
}

/** Bounds for a date of birth: nobody in this pipeline is under 16 or over 90. */
export function birthDateBounds(): { min: Date; max: Date } {
  const today = new Date();
  return {
    min: new Date(today.getFullYear() - 90, today.getMonth(), today.getDate()),
    max: new Date(today.getFullYear() - 16, today.getMonth(), today.getDate()),
  };
}

/**
 * Bounds for schooling. The upper bound is the end of the current year rather
 * than today, because an enrolment that ends later this year is a normal thing
 * to enter.
 */
export function educationDateBounds(): { min: Date; max: Date } {
  const today = new Date();
  return {
    min: new Date(today.getFullYear() - 80, 0, 1),
    max: new Date(today.getFullYear(), 11, 31),
  };
}
