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

export function examDaysText(date: Date, exams: { label: string; date: string }[]): string {
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const upcoming = exams
    .filter((exam) => exam.date)
    .map((exam) => {
      const [year, month, day] = exam.date.split('-').map(Number);
      const timestamp = new Date(year, month - 1, day).getTime();
      return { label: exam.label, days: Math.round((timestamp - today) / 86400000) };
    })
    .filter((exam) => exam.days >= 0)
    .sort((a, b) => a.days - b.days)
    .slice(0, 3);
  return upcoming.map(({ label, days }) => {
    const timing = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
    return `${label} ${timing}`;
  }).join(' · ');
}
