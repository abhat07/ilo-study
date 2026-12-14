import { describe, expect, it } from 'vitest';
import { examDaysText, greeting } from '../src/welcome';

describe('welcome copy', () => {
  it.each([
    [new Date(2026,11,24,10), '', 'Happy Christmas Eve'],
    [new Date(2026,11,25,10), '', 'Merry Christmas'],
    [new Date(2026,11,31,10), '', "Happy New Year's Eve"],
    [new Date(2027,0,1,10), '', 'Happy New Year'],
    [new Date(2026,9,31,10), '', 'Happy Halloween'],
    [new Date(2027,0,11,10), '2027-01-12', 'Big day tomorrow'],
    [new Date(2026,5,1,3), '', 'Still up?'],
    [new Date(2026,5,1,9), '', 'Good morning'],
    [new Date(2026,5,1,14), '', 'Good afternoon'],
    [new Date(2026,5,1,19), '', 'Good evening'],
  ])('%s => %s', (date, exam, result) => expect(greeting(date as Date, exam as string)).toBe(result));
  it('labels upcoming module exams in date order', () => {
    expect(examDaysText(new Date(2027, 0, 10), [
      { label: 'GEN', date: '2027-01-14' },
      { label: 'AMB', date: '2027-01-12' },
    ])).toBe('AMB in 2 days · GEN in 4 days');
  });

  it('uses today and tomorrow for immediate exams', () => {
    expect(examDaysText(new Date(2027, 0, 10), [
      { label: 'GEN', date: '2027-01-11' },
      { label: 'AMB', date: '2027-01-10' },
    ])).toBe('AMB today · GEN tomorrow');
  });

  it('skips past dates and shows at most three exams', () => {
    expect(examDaysText(new Date(2027, 0, 10), [
      { label: 'OLD', date: '2027-01-09' },
      { label: 'D', date: '2027-01-14' },
      { label: 'B', date: '2027-01-12' },
      { label: 'C', date: '2027-01-13' },
      { label: 'E', date: '2027-01-15' },
    ])).toBe('B in 2 days · C in 3 days · D in 4 days');
  });
});
