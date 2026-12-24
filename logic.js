// The page's rules, kept apart from the drawing so tests/tests.html can check them.
// Dates in the data are text such as "2030-01-31". Text dates in this style sort correctly.

const DAY = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const isDate = value => typeof value === 'string' && ISO_DATE.test(value);

// Local date as text, so "today" is right just after midnight and in summer time.
export function isoDate(d) {
  const two = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const parse = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const daysBetween = (from, to) => Math.round((parse(to) - parse(from)) / DAY);

export function addDays(iso, n) { const d = parse(iso); d.setDate(d.getDate() + n); return isoDate(d); }
export const weekday = iso => parse(iso).getDay();                          // 0 = Sunday
export const mondayOf = iso => addDays(iso, -((weekday(iso) + 6) % 7));
export const dayLabel = iso => parse(iso).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit' });

// "15 Jan", or "15 Jan 2024" when it isn't this year. Anything that isn't a date is left as it is.
export function showDate(value, today) {
  if (!isDate(value)) return String(value ?? '');
  const options = { day: '2-digit', month: 'short' };
  if (value.slice(0, 4) !== today.slice(0, 4)) options.year = 'numeric';
  return parse(value).toLocaleDateString('en-GB', options);
}

// How long an unfinished job is past its SAT date, or '' if it isn't.
export function pastSat(job, today) {
  if (!isDate(job.sat) || job.sat >= today) return '';
  if (['Done', 'On hold', 'Cancelled'].includes(job.finish)) return '';
  const days = daysBetween(job.sat, today);
  if (days < 7) return days === 1 ? '1 day' : `${days} days`;
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? '1 wk' : `${weeks} wks`;
}

// Positions of the days to show: this week and next, leaving out weekends nobody is booked on.
export function daysToShow(days, today) {
  const first = mondayOf(today), end = addDays(first, 14);
  return days.map((d, i) => i).filter(i => days[i].show && days[i].date >= first && days[i].date < end);
}

// Working minutes between two times, counting Monday to Friday between the working hours.
export function workingMinutes(from, to, { workStart, workEnd }) {
  if (to - from > 14 * DAY) return Infinity;
  let total = 0;
  for (const day = new Date(from.getFullYear(), from.getMonth(), from.getDate()); day < to; day.setDate(day.getDate() + 1)) {
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    const opens = new Date(day), closes = new Date(day);
    opens.setHours(workStart, 0, 0, 0); closes.setHours(workEnd, 0, 0, 0);
    total += Math.max(0, Math.min(to, closes) - Math.max(from, opens));
  }
  return total / 60000;
}

export function showTime(value, now) {
  const d = new Date(value);
  const options = { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' };
  if (d.getFullYear() !== now.getFullYear()) options.year = 'numeric';
  return d.toLocaleString('en-GB', options);
}

// The warnings to show above the data, worst first: [{ level, text }]
// "stopped" is the big one. failed is { since, text } when the page can't read the data, or null.
export function notices(data, now, config, failed = null) {
  const list = [];
  const publisherLate = workingMinutes(new Date(data.publishedAt), now, config) > config.publisherLateMinutes;
  const readLate = failed && now - failed.since > config.readLateMinutes * 60000;
  if (publisherLate || readLate) {
    const why = failed ? ` ${failed.text}` : '';
    list.push({ level: 'stopped', text: `The data has stopped updating. Last update: ${showTime(data.publishedAt, now)}.${why}` });
  } else if (failed) {
    list.push({ level: 'bad', text: `Not updating since ${showTime(failed.since, now)}. ${failed.text}` });      // may only be a blip
  }
  if (!data.planSavedAt) {
    list.push({ level: 'warn', text: "Can't tell when the plan was last saved." });
  } else {
    const days = Math.floor((now - new Date(data.planSavedAt)) / DAY);
    if (days >= config.planOldAfterDays) {
      list.push({ level: 'warn', text: `The plan is ${days} days old. Last saved ${showTime(data.planSavedAt, now)}.` });
    }
  }
  const words = {
    'manual-calculation': 'The plan is set to manual calculation, so the forecast may be out of date.',
    'old-holiday-copy': "The holiday files can't be read. Holidays are from an earlier copy.",
    'holidays-missing': 'Some holiday files are missing, so holidays may not all be shown.',
  };
  for (const code of data.warnings) if (words[code]) list.push({ level: 'warn', text: words[code] });
  return list;
}

// ---- clocking ---------------------------------------------------------------

// The three numbers for everyone. null means there is nothing to show, for example in the evening.
// Old numbers are worse than none, so after a while it only says since when: { since }
export function clockingCounts(data, now, config) {
  const c = data?.clocking;
  if (!c || isNaN(Date.parse(c.readAt)) || ![c.in, c.accounted, c.notBooked].every(Number.isInteger)) return null;
  if (now - new Date(c.readAt) > config.clockingOldAfterMinutes * 60000) return { since: c.readAt };
  return { in: c.in, accounted: c.accounted, notBooked: c.notBooked };
}

// The wall has numbers of its own, without the people who aren't on the shop floor. An older file has none, so use everyone's.
export const countsForTv = (data, file) => (file && 'counts' in file ? { clocking: file.counts } : data);

// The managers' list, in the same way: null, { since } or { people }
export function clockingPeople(file, now, config) {
  if (!file?.open) return null;
  if (now - new Date(file.readAt) > config.clockingOldAfterMinutes * 60000) return { since: file.readAt };
  return { people: file.people };
}

// The wall's list: everyone and what they're booked on, only while the reading is fresh and it's switched on
export function tvPeople(file, now, config) {
  if (file?.schemaVersion !== 1 || !file.open || !Array.isArray(file.people) || !file.people.length) return null;
  if (!file.people.every(p => typeof p?.name === 'string' && Array.isArray(p.doing) && p.doing.length)) return null;
  return now - new Date(file.readAt) <= config.clockingOldAfterMinutes * 60000 ? file.people : null;
}

export function looksRightClocking(file) {
  return file?.schemaVersion === 1 && !isNaN(Date.parse(file.readAt)) && Array.isArray(file.people) &&
    file.people.every(p => Array.isArray(p.doing) && p.doing.length > 0);
}

// "10:42", with the day in front if it wasn't today
export function sinceTime(value, now) {
  const d = new Date(value);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return isoDate(d) === isoDate(now) ? time : `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${time}`;
}

// Check the data is what we expect before replacing what's on screen.
export function looksRight(data) {
  return data?.schemaVersion === 1 && Array.isArray(data.jobs) && Array.isArray(data.days) &&
    Array.isArray(data.people) && Array.isArray(data.warnings) && !isNaN(Date.parse(data.publishedAt)) &&
    data.people.every(p => Array.isArray(p.days) && p.days.length === data.days.length);
}
