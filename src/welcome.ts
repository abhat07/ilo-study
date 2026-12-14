import { DEFAULT_EXAMS } from './plan/store';

export function greeting(date: Date, firstExam = ''): string {
  const month = date.getMonth() + 1, day = date.getDate();
  if (month === 12 && day === 24) return 'Happy Christmas Eve';
  if (month === 12 && day === 25) return 'Merry Christmas';
  if (month === 12 && day === 31) return "Happy New Year's Eve";
  if (month === 1 && day === 1) return 'Happy New Year';
  if (month === 10 && day === 31) return 'Happy Halloween';
  const tomorrow = new Date(date.getFullYear(), month - 1, day + 1);
  if (firstExam && firstExam === `${tomorrow.getFullYear()}-${String(tomorrow.getMonth()+1).padStart(2,'0')}-${String(tomorrow.getDate()).padStart(2,'0')}`) return 'Big day tomorrow';
  const hour = date.getHours();
  return hour < 5 ? 'Still up?' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function examDaysText(date: Date, exams: Record<string, string> = DEFAULT_EXAMS): string {
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Object.values(exams).filter(Boolean).map((iso) => {
    const [y,m,d] = iso.split('-').map(Number);
    return Math.max(0, Math.round((new Date(y,m-1,d).getTime()-today)/86400000));
  }).sort((a,b) => a-b);
  if (!days.length) return '';
  return `Exam 1 in ${days[0]} days${days.length > 1 ? ` · Exam 2 in ${days[1]}` : ''}`;
}
