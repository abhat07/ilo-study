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
  it('counts calendar days to exams', () => expect(examDaysText(new Date(2027,0,10), { a: '2027-01-12', b: '2027-01-14' })).toBe('Exam 1 in 2 days · Exam 2 in 4'));
});
