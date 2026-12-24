// Made-up data for trying the page out. Every name in here is invented.
import { addDays, isoDate, mondayOf, weekday } from './logic.js';

const JOBS = [
  ['Teapot', 'F4B183'], ['Kettle', 'A9D18E'], ['Toaster', 'FFD966'], ['Blender', '9DC3E6'], ['Whisk', 'C9A0DC'],
  ['Ladle', 'F8CBAD'], ['Colander', '8FD0C9'], ['Skillet', 'E2C08D'], ['Trivet', 'BDD7EE'], ['Spatula', 'C6E0B4'],
  ['Grater', 'B4C7E7'], ['Saucepan', 'D9D2E9'], ['Corkscrew', 'FFE699'], ['Tea towel', 'FFF2CC'], ['Egg timer', 'D0CECE'], ['Rolling pin', 'DDDDDD'],
];
const FIRST = ['Ann', 'Bill', 'Cara', 'Dev', 'Ella', 'Finn', 'Gina', 'Hugh', 'Isla', 'Jack', 'Kim', 'Liam'];
const TRADES = ['Design', 'Elec design', 'Programming', 'Wiring', 'Fitting', 'Machining'];

export function makeSample(now, wanted) {
  const today = isoDate(now), monday = mondayOf(today);
  const minutesAgo = n => new Date(now - n * 60000).toISOString();

  const jobs = JOBS.map(([name, colour], n) => {
    const job = { priority: String(n + 1), name, customer: `Example Customer ${n + 1} Ltd`, fat: addDays(today, 9 * n - 30),
      ship: addDays(today, 9 * n), sat: addDays(today, 11 * n + 5), finish: addDays(today, 11 * n + 2), weeksLate: null,
      status: 'On time', class: 'ok', colour };
    if (n < 5) Object.assign(job, { ship: 'On site / done', sat: addDays(today, -400 + 110 * n), finish: 'Not covered',
      status: `Short: ${20 + n} hrs elec design, ${90 + n} hrs programming, ${200 + n} hrs fitting not covered`, class: 'short' });
    if (n === 5 || n === 6) Object.assign(job, { finish: addDays(job.sat, 17), weeksLate: 3, status: 'Late', class: 'late' });
    if (n === 7) Object.assign(job, { fat: 'TBC', ship: 'Hours TBC', sat: 'TBC', finish: 'Hours TBC', status: 'Some hours TBC', class: 'tbc' });
    if (n === 15) Object.assign(job, { ship: '', finish: 'On hold', sat: addDays(today, -40), status: 'On hold', class: 'off' });
    return job;
  });

  const days = Array.from({ length: 28 }, (_, i) => {
    const date = addDays(monday, i), weekend = [0, 6].includes(weekday(date));
    return { date, show: !weekend || (wanted === 'weekend' && i === 5) };
  });
  const people = Array.from({ length: 24 }, (_, p) => ({
    name: `${FIRST[p % 12]} ${p < 12 ? 'Sample' : 'Placeholder'}`, trade: TRADES[Math.floor(p / 4)],
    days: days.map((d, i) => {
      if ([0, 6].includes(weekday(d.date))) return d.show && p === 3 ? { v: 'Teapot', k: 'job', col: 'F4B183' } : { v: '', k: 'we' };
      if (i === 11) return { v: '', k: 'shut' };
      if (p === 23 && i > 1) return { v: '', k: 'left' };
      const pick = (p * 5 + Math.floor(i / 3)) % 20;
      if (pick === 17) return { v: 'Holiday', k: 'hol' };
      if (pick === 18) return { v: 'Available', k: 'free' };
      if (pick === 19) return { v: 'Site visit', k: 'other' };
      const [v, col] = JOBS[pick % 15];
      const cell = { v, k: 'job', col };
      if (p % 7 === 2 && i % 5 === 1) cell.half = true;
      return cell;
    }),
  }));

  const data = { schemaVersion: 1, planSavedAt: minutesAgo(60 * 26), publishedAt: minutesAgo(4), warnings: [], jobs, days, people };
  data.clocking = { readAt: minutesAgo(1), in: 13, accounted: 10, notBooked: 3 };
  if (wanted === 'clocking-old') data.clocking.readAt = minutesAgo(25);
  if (wanted === 'clocking-closed') delete data.clocking;
  if (wanted === 'old-plan') data.planSavedAt = minutesAgo(60 * 24 * 12);
  if (wanted === 'stopped') data.publishedAt = minutesAgo(60 * 24 * 5);
  if (wanted === 'warnings') data.warnings = ['manual-calculation', 'old-holiday-copy'];
  if (wanted === 'hostile') {
    jobs[0].name = '<img src=x onerror=alert(1)>'; jobs[0].customer = '"><script>alert(1)</script>'; jobs[0].colour = 'red;background:url(x)';
    people[0].name = '<b>bold</b>'; people[0].days[0] = { v: '<i>x</i>', k: 'job" onclick="alert(1)', col: 'zzz' };
  }
  return data;
}

// The managers' file
export function makeClocking(now, wanted) {
  const at = (minutes) => new Date(now - minutes * 60000).toISOString();
  const row = (n, kind, what, where, minutes) =>
    ({ name: `${FIRST[n % 12]} ${n < 12 ? 'Sample' : 'Placeholder'}`, state: kind, doing: [{ kind, what, where, since: at(minutes) }] });
  const people = [
    row(1, 'nothing', '', '', 12), row(4, 'nothing', '', '', 47), row(9, 'nothing', '', '', 95),
    row(0, 'indirect', 'Site Maintenance', '', 63), row(7, 'indirect', 'Training', '', 130),
    ...[2, 3, 5, 6, 8, 10, 11].map((n, i) => row(n, 'job', JOBS[i][0], ['Fitting', 'Wiring', 'Machining'][i % 3], 20 + 31 * i)),
    row(13, 'lunch', 'Lunch', '', 9),
  ];
  people[5].doing.push({ kind: 'job', what: 'Skillet', where: 'Fitting', since: at(60 * 26) });
  if (wanted === 'hostile') people[0].name = '<img src=x onerror=alert(1)>';
  const open = wanted !== 'clocking-closed';
  return { schemaVersion: 1, readAt: at(wanted === 'clocking-old' ? 25 : 1), open, people: open ? people : [] };
}

// The TV's file
export function makeTvNames(now, wanted) {
  const count = wanted === 'tv-names-many' ? 29 : 22, doing = ['Fitting', 'Electrical Wiring Up', 'Machining', 'Site work'];
  const people = Array.from({ length: count }, (_, n) => {
    const kind = n % 8 === 1 ? 'nothing' : n % 9 === 4 ? 'indirect' : n === 15 ? 'lunch' : 'job';
    const one = { kind, what: { job: JOBS[n % 7][0], indirect: 'Site Maintenance', lunch: 'Lunch' }[kind] ?? '', where: kind === 'job' ? doing[n % 4] : '' };
    return { name: `${FIRST[n % 12]} ${['Demo', 'Placeholder', 'Sample'][Math.floor(n / 12)]}`, doing: n === 6 ? [one, { ...one, what: 'Skillet' }] : [one] };
  }).sort((a, b) => (a.name < b.name ? -1 : 1));
  if (wanted === 'hostile') people[0].name = '<img src=x onerror=alert(1)>';
  const readAt = new Date(now - (wanted === 'clocking-old' ? 25 : 1) * 60000).toISOString();
  const open = !['clocking-closed', 'tv-names-off'].includes(wanted), none = people.filter(p => p.doing[0].kind === 'nothing').length;
  const counts = wanted === 'clocking-closed' ? null : { readAt, in: count, accounted: count - none, notBooked: none };
  return { schemaVersion: 1, readAt, open, people: open ? people : [], counts };
}
