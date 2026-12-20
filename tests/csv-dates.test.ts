import { describe, expect, it } from 'vitest';
import { escapeCell, toCsv } from '../src/lib/csv';
import { addDays, daysBetween, formatDate, isValidISODate, startOfWeek, ageFromDOB, relativeTime } from '../src/lib/dates';

describe('csv', () => {
  it('escapes commas, quotes and newlines', () => {
    expect(escapeCell('a,b')).toBe('"a,b"');
    expect(escapeCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCell(null)).toBe('');
    expect(escapeCell(12.5)).toBe('12.5');
  });
  it('neutralizes spreadsheet formulas but keeps negative numbers', () => {
    expect(escapeCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCell('@cmd')).toBe("'@cmd");
    expect(escapeCell('-5')).toBe('-5');
  });
  it('builds a CSV with BOM and CRLF', () => {
    const csv = toCsv(['Name', 'Score'], [['Ann', 3], ['B, C', null]]);
    expect(csv).toBe('\uFEFFName,Score\r\nAnn,3\r\n"B, C",\r\n');
  });
});

describe('dates', () => {
  it('validates ISO dates strictly', () => {
    expect(isValidISODate('2026-02-28')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-2-3')).toBe(false);
    expect(isValidISODate(undefined)).toBe(false);
  });
  it('formats dates in each supported format', () => {
    expect(formatDate('2026-03-07', 'MM/DD/YYYY')).toBe('03/07/2026');
    expect(formatDate('2026-03-07', 'DD/MM/YYYY')).toBe('07/03/2026');
    expect(formatDate('2026-03-07', 'YYYY-MM-DD')).toBe('2026-03-07');
    expect(formatDate('2026-03-07', 'MMM D, YYYY')).toBe('Mar 7, 2026');
  });
  it('date arithmetic', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
    expect(startOfWeek('2026-12-20')).toBe('2026-12-14'); // Sunday -> Monday before
    expect(startOfWeek('2026-12-14')).toBe('2026-12-14');
  });
  it('age and relative time', () => {
    expect(ageFromDOB('2018-06-15', '2026-06-14')).toBe(7);
    expect(ageFromDOB('2018-06-15', '2026-06-15')).toBe(8);
    const now = Date.parse('2026-01-10T12:00:00Z');
    expect(relativeTime('2026-01-10T11:59:40Z', now)).toBe('just now');
    expect(relativeTime('2026-01-10T11:00:00Z', now)).toBe('1 hr ago');
    expect(relativeTime(null, now)).toBe('never');
  });
});
