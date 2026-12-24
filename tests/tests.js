// Open tests/tests.html in a browser to run these. All the data is made up.
import { config } from '../config.js';
import { clockingCounts, clockingPeople, countsForTv, daysToShow, looksRight, looksRightClocking, mondayOf, notices, pastSat, showDate, sinceTime, tvPeople, workingMinutes } from '../logic.js';
import { makeClocking, makeSample, makeTvNames } from '../sample.js';

let failed = 0, count = 0;
function same(what, got, wanted) {
  const ok = JSON.stringify(got) === JSON.stringify(wanted);
  count++; if (!ok) failed++;
  const line = document.createElement('li');
  line.textContent = `${ok ? 'pass' : 'FAIL'}: ${what}` + (ok ? '' : ` (got ${JSON.stringify(got)}, wanted ${JSON.stringify(wanted)})`);
  document.getElementById('list').append(line);
}

const today = '2030-01-09';                                    // a Wednesday
same('no year when it is this year', showDate('2030-01-31', today), '31 Jan');
same('year shown when it is not', showDate('2028-06-07', today), '07 Jun 2028');
same('text left alone', showDate('Not covered', today), 'Not covered');
same('Monday of a Sunday', mondayOf('2030-01-13'), '2030-01-07');
same('Monday across a new year', mondayOf('2030-01-01'), '2029-12-31');

const job = { sat: '2029-11-02', finish: 'Not covered' };
same('past SAT and not covered', pastSat(job, today), '9 wks');
same('past SAT by a day', pastSat({ ...job, sat: '2030-01-08' }, today), '1 day');
same('SAT today is not past', pastSat({ ...job, sat: today }, today), '');
same('done is not past', pastSat({ ...job, finish: 'Done' }, today), '');
same('on hold is not past', pastSat({ ...job, finish: 'On hold' }, today), '');
same('SAT to be confirmed', pastSat({ ...job, sat: 'TBC' }, today), '');
same('past SAT with a forecast date', pastSat({ ...job, finish: '2030-02-01' }, today), '9 wks');

const days = Array.from({ length: 28 }, (_, i) => ({ date: new Date(Date.UTC(2030, 0, 7 + i)).toISOString().slice(0, 10), show: i % 7 < 5 || i === 5 }));
same('two weeks, with the booked Saturday', daysToShow(days, today).length, 11);
same('moves on by itself next Monday', days[daysToShow(days, '2030-01-14')[0]].date, '2030-01-14');

const at = (d, h, m = 0) => new Date(2030, 0, d, h, m);
same('working minutes in a day', workingMinutes(at(9, 10), at(9, 10, 50), config), 50);
same('nothing overnight', workingMinutes(at(9, 18), at(10, 6), config), 0);
same('nothing at the weekend', workingMinutes(at(11, 18), at(14, 6), config), 0);
same('Friday stop still counts on Sunday', workingMinutes(at(11, 12), at(13, 12), config), 360);

const base = { publishedAt: at(9, 10).toISOString(), planSavedAt: at(8, 10).toISOString(), warnings: [] };
same('no warnings when all is well', notices(base, at(9, 10, 20), config), []);
same('publisher stopped', notices(base, at(9, 11), config).map(n => n.level), ['stopped']);
const cantRead = since => ({ since, text: 'Why.' });
same('one failed read is a small warning', notices(base, at(9, 10, 20), config, cantRead(at(9, 10, 15))).map(n => n.level), ['bad']);
same('failing for 16 minutes is the big warning', notices(base, at(9, 10, 20), config, cantRead(at(9, 10, 4))).map(n => n.level), ['stopped']);
same('stopped and failing is one warning', notices(base, at(9, 11), config, cantRead(at(9, 10, 58))).map(n => n.level), ['stopped']);
same('plan is 8 days old', notices({ ...base, planSavedAt: at(1, 9).toISOString() }, at(9, 10), config).map(n => n.level), ['warn']);
same('plan is 7 days old', notices({ ...base, planSavedAt: at(2, 9).toISOString() }, at(9, 10), config).length, 0);

const counts = { readAt: at(9, 10).toISOString(), in: 5, accounted: 3, notBooked: 2 };
same('counts shown', clockingCounts({ clocking: counts }, at(9, 10, 9), config), { in: 5, accounted: 3, notBooked: 2 });
same('old counts are taken down', clockingCounts({ clocking: counts }, at(9, 10, 11), config), { since: counts.readAt });
same('no counts, no tile', clockingCounts({}, at(9, 10), config), null);
same('counts that are not numbers are ignored', clockingCounts({ clocking: { ...counts, in: '<b>5</b>' } }, at(9, 10), config), null);
const file = makeClocking(at(9, 10), '');
same('managers file is valid', looksRightClocking(file), true);
same('names shown', clockingPeople(file, at(9, 10), config).people.length, 13);
same('old names are taken down', clockingPeople(file, at(9, 10, 15), config), { since: file.readAt });
same('closed for the day', clockingPeople(makeClocking(at(9, 20), 'clocking-closed'), at(9, 20), config), null);
const wall = makeTvNames(at(9, 10), '');
same('TV names shown', tvPeople(wall, at(9, 10), config).length, 22);
same('old TV names are taken down', tvPeople(wall, at(9, 10, 15), config), null);
same('TV names switched off', tvPeople({ ...wall, open: false }, at(9, 10), config), null);
same('nobody to name', tvPeople({ ...wall, people: [] }, at(9, 10), config), null);
const everyone = { clocking: counts };
same('the TV uses its own numbers', clockingCounts(countsForTv(everyone, { counts: { ...counts, in: 4 } }), at(9, 10), config).in, 4);
same('an older TV file: everyone\'s numbers', clockingCounts(countsForTv(everyone, { people: [] }), at(9, 10), config).in, 5);
same('the TV closed for the day', clockingCounts(countsForTv(everyone, { counts: null }), at(9, 10), config), null);
same('a list from before the change is ignored', tvPeople({ ...wall, people: ['Ann'] }, at(9, 10), config), null);
same('no TV file', tvPeople(null, at(9, 10), config), null);
same('since, today', sinceTime(at(9, 8, 5), at(9, 10)), '08:05');
same('since, yesterday', sinceTime(at(8, 15), at(9, 10)), 'Tue 15:00');

const sample = makeSample(new Date(), '');
same('sample is valid', looksRight(sample), true);
same('newer version refused', looksRight({ ...sample, schemaVersion: 2 }), false);
same('empty data refused', looksRight(null), false);

document.getElementById('result').textContent = failed ? `${failed} of ${count} FAILED` : `All ${count} passed`;
