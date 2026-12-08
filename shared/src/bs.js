/**
 * Bikram Sambat (BS), the calendar people in Nepal use for rent, salary and
 * festivals. Month lengths change from year to year, so the conversion uses
 * the published table in `nepali-date-converter` (BS 2000–2090).
 */
import NepaliDate from 'nepali-date-converter';

export const BS_MONTHS = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
export const BS_MONTHS_NP = ['बैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज', 'कात्तिक', 'मंसिर', 'पुस', 'माघ', 'फागुन', 'चैत'];

const NP_DIGITS = '०१२३४५६७८९';
/** 2083 → "२०८३" */
export const toNepaliDigits = (value) => String(value).replace(/\d/g, (d) => NP_DIGITS[d]);

/**
 * "2026-12-08" → { year: 2083, month: 8, day: 22, monthName: 'Mangsir' }.
 * Returns null for a date outside the table or an invalid date.
 */
export function toBS(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  try {
    const { year, month, date } = new NepaliDate(new Date(y, m - 1, d)).getBS();
    return { year, month: month + 1, day: date, monthName: BS_MONTHS[month], monthNameNp: BS_MONTHS_NP[month] };
  } catch {
    return null;
  }
}

/**
 * "Mangsir 22, 2083", or "Mangsir 22" with `{ year: false }`.
 * `{ script: 'np' }` gives "मंसिर २२, २०८३". Empty string when out of range.
 */
export function formatBS(iso, { year = true, script = 'en' } = {}) {
  const bs = toBS(iso);
  if (!bs) return '';
  if (script === 'np') {
    const text = `${bs.monthNameNp} ${toNepaliDigits(bs.day)}`;
    return year ? `${text}, ${toNepaliDigits(bs.year)}` : text;
  }
  const text = `${bs.monthName} ${bs.day}`;
  return year ? `${text}, ${bs.year}` : text;
}
