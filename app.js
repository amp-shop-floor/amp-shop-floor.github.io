// Draws the page. Text always goes in with textContent, so nothing from the workbook can run as code.
import { config } from './config.js';
import { getData, live, madeUp, ready, signIn } from './data.js';
import { DataProblem, problemText } from './problem.js';
import { clockingCounts, clockingPeople, countsForTv, dayLabel, daysToShow, isoDate, looksRight, looksRightClocking, notices, pastSat, showDate,
  showTime, sinceTime, tvPeople, weekday } from './logic.js';

const $ = id => document.getElementById(id);
const tv = new URLSearchParams(location.search).get('tv') === '1';
document.body.classList.toggle('tv', tv);

let data = null;          // the last good data
let lastRead = null;      // when we last read it
let problem = null;       // why the last read failed, or null
let clocking = null;      // the managers' file. Never asked for on the TV
let onTv = null;          // the wall's own list and numbers. Only asked for on the TV
let refused = false;      // SharePoint said no to it, so this isn't a manager
let drawnFor = '';        // the date the tables were drawn for

// ---- drawing ----------------------------------------------------------------

function make(tag, className, text, label) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  if (label) element.dataset.label = label;          // shown on phones, where there are no headings
  return element;
}

function colour(element, hex) { if (/^[0-9a-f]{6}$/i.test(hex ?? '')) element.style.backgroundColor = '#' + hex; }

const JOB_CLASSES = ['short', 'late', 'ok', 'tbc', 'off'];
const CELL_KINDS = ['job', 'other', 'hol', 'free', 'left', 'shut', 'we'];

function drawJobs(today) {
  $('jobs').tBodies[0].replaceChildren(...data.jobs.map(job => {
    const row = make('tr', JOB_CLASSES.includes(job.class) ? job.class : 'off');
    const name = make('td', 'job');
    const stripe = make('i'); colour(stripe, job.colour);
    name.append(stripe, job.name);
    const [short, ...rest] = String(job.status).split(':');
    const status = make('td', 'st');
    status.append(make('span', 'pill', short), ' ' + rest.join(':').trim());
    const date = value => showDate(value, today);
    row.append(make('td', 'pri', job.priority, 'Priority'), name, make('td', 'cust', job.customer),
      make('td', '', date(job.fat), 'FAT due'), make('td', '', date(job.ship), 'Ready to ship'),
      make('td', '', date(job.sat), 'SAT due'), make('td', '', date(job.finish), 'Finish'),
      make('td', 'late', job.weeksLate ?? '', 'Wks late'), make('td', 'over', pastSat(job, today), 'Past SAT'), status);
    return row;
  }));
}

function drawPeople(today) {
  const show = daysToShow(data.days, today);
  const head = make('tr');
  head.append(make('th', 'nm', 'Name'), make('th', 'tr', 'Trade'));
  const monday = i => weekday(data.days[i].date) === 1 ? ' mon' : '';
  for (const i of show) {
    const date = data.days[i].date;
    head.append(make('th', monday(i) + (date === today ? ' today' : ''), dayLabel(date)));
  }
  $('who').tHead.replaceChildren(head);
  $('who').tBodies[0].replaceChildren(...data.people.map(person => {
    const row = make('tr');
    row.append(make('td', 'nm', person.name), make('td', 'tr', person.trade));
    for (const i of show) {
      const day = person.days[i];
      const cell = make('td', (CELL_KINDS.includes(day.k) ? day.k : 'other') + monday(i), day.v + (day.half ? ' ½' : ''));
      if (day.half) cell.title = 'Half day off';
      if (day.k === 'job') colour(cell, day.col);
      row.append(cell);
    }
    return row;
  }));
  return show.length > 0;
}

function drawNotices(now, haveDays) {
  const list = data ? notices(data, now, config, problem && { since: lastRead, text: problemText[problem] }) : [];
  $('updated').textContent = data ? `Updated ${showTime(data.publishedAt, now)}` : '';
  $('updated').classList.toggle('stopped', list.some(n => n.level === 'stopped'));
  if (data && !haveDays) list.unshift({ level: 'bad', text: 'The data has no days for this week.' });
  $('notices').replaceChildren(...list.map(n => make('div', n.level, n.text)));
  $('message').hidden = Boolean(data);
  if (!data) $('message').textContent = problem ? problemText[problem] : 'Loading…';
  // the TV has nobody to press a button, so it only ever tries by itself
  const wrongAccount = ['no-access', 'not-found'].includes(problem);
  $('buttons').hidden = tv || !live || !(problem === 'signed-out' || wrongAccount);
  $('signin').textContent = wrongAccount ? 'Use a different account' : 'Sign in';
  $('age').textContent = data
    ? `${madeUp ? 'Made-up data  |  ' : ''}Plan saved ${data.planSavedAt ? showTime(data.planSavedAt, now) : 'unknown'}` : '';
}

// Three numbers, for everyone. No names here.
function drawCounts(now) {
  const own = tv && data && onTv && 'counts' in onTv;
  const counts = clockingCounts(tv && data ? countsForTv(data, onTv) : data, now, config);
  const section = $('s3'), note = section.querySelector('.note');
  section.hidden = !counts;
  document.querySelector('.dots').lastElementChild.hidden = !counts;
  if (tv && !counts && screens[current][0] === 's3') show(0);
  const tiles = counts && !counts.since
    ? [['Clocked in', counts.in, ''], ['Accounted for', counts.accounted, 'fine'], ['Not booked to anything', counts.notBooked, counts.notBooked ? 'leak' : 'fine']] : [];
  section.querySelector('.tiles').replaceChildren(...tiles.map(([label, number, kind]) => {
    const tile = make('div', 'tile ' + kind);
    tile.append(make('b', '', number), make('span', '', label));
    return tile;
  }));
  note.textContent = !counts ? '' : counts.since ? `Clocking not available since ${sinceTime(counts.since, now)}.`
    : (own ? 'Shop floor only. ' : '') + 'Accounted for means on a job, on other booked work, or at lunch.';
  drawWall(tv && counts && !counts.since ? tvPeople(onTv, now, config) : null);
}

// The wall: everyone from A to Z, in two columns. "Not booked" looks no different from lunch, so nobody is singled out.
function drawWall(people) {
  const box = $('s3').querySelector('.wall');
  box.hidden = !people;
  $('s3').classList.toggle('listing', Boolean(people));
  if (!people) return box.replaceChildren();
  const half = Math.ceil(people.length / 2);
  box.style.setProperty('--row', Math.min(6, 70 / half) + 'vh');
  const colours = new Map(data.jobs.map(j => [j.name, j.colour]));
  box.replaceChildren(...[people.slice(0, half), people.slice(half)].map(part => {
    const table = make('table'), head = make('tr');
    head.append(...['Name', 'Booked on', 'Doing'].map(h => make('th', '', h)));
    table.append(head, ...part.map(person => {
      const row = make('tr'), on = make('td');
      on.append(...person.doing.map(d => {
        const job = d.kind === 'job', item = make('span', job ? 'job' : d.kind === 'indirect' ? '' : 'plain'), bar = make('i');
        if (job) colour(bar, colours.get(d.what));
        item.append(bar, job || d.kind === 'indirect' ? d.what : d.kind === 'lunch' ? 'Lunch' : 'Not booked');
        return item;
      }));
      const doing = [...new Set(person.doing.map(d => d.where || (d.kind === 'indirect' ? 'Other work' : '')).filter(Boolean))];
      row.append(make('td', 'nm', person.name), on, make('td', 'plain', doing.join(', ')));
      return row;
    }));
    return table;
  }));
}

// Names, for Shop Floor Managers on their own device. The TV doesn't have this section at all.
const DOING = { job: 'Job', indirect: 'Indirect', lunch: 'Lunch', nothing: 'Not booked' };
function drawManagers(now) {
  const section = $('managers');
  if (!section) return;
  const list = clockingPeople(clocking, now, config);
  section.hidden = !list;
  section.querySelector('table').hidden = !list?.people;
  section.querySelector('.note').textContent = !list ? '' : list.since ? `Clocking not available since ${sinceTime(list.since, now)}.`
    : `${list.people.length} clocked in. Read from Javelin at ${sinceTime(clocking.readAt, now)}.`;
  $('clocked').tBodies[0].replaceChildren(...(list?.people ?? []).flatMap(person => person.doing.map((d, i) => {
    const kind = Object.hasOwn(DOING, d.kind) ? d.kind : 'indirect';
    const row = make('tr', i ? 'more' : ''), on = make('td', 'on');
    on.append(make('span', 'pill ' + kind, DOING[kind]), kind === 'job' || kind === 'indirect' ? ' ' + d.what : '');
    row.append(make('td', 'nm', i ? '' : person.name), on, make('td', 'where', d.where), make('td', 'since', sinceTime(d.since, now)));
    return row;
  })));
}

let haveDays = true, noticesDrawn = '';
function draw(force) {
  const now = new Date(), today = isoDate(now);
  document.body.classList.toggle('empty', !data);
  if (data && (force || drawnFor !== today)) { drawJobs(today); haveDays = drawPeople(today); drawnFor = today; force = true; }
  drawNotices(now, haveDays);
  drawCounts(now);
  drawManagers(now);
  // the warnings take up room, so fit the text again when they change
  const text = $('notices').textContent;
  if (tv && data && (force || text !== noticesDrawn)) fitAll();
  noticesDrawn = text;
}

// ---- reading the data --------------------------------------------------------

// Renewing the TV's sign-in reloads the page. Keep the last data in this browser tab while that happens, so it can
// go back on screen if the renewal fails. It is removed as soon as the page is back, and never kept on phones.
const KEPT = 'shopfloor-kept';
function keep() {
  if (tv && data) sessionStorage.setItem(KEPT, JSON.stringify({ data, lastRead }));
}
let kept = null;
function takeKept() {
  if (/[#&]state=/.test(location.hash)) return;          // still on the way back to the TV view
  try { kept = JSON.parse(sessionStorage.getItem(KEPT)); } catch { /* nothing usable */ }
  sessionStorage.removeItem(KEPT);
}

$('signin').addEventListener('click', async () => {
  try { await signIn($('signin').textContent !== 'Sign in'); } catch { problem = 'unreachable'; draw(false); }
});

// Ask for the managers' file. SharePoint decides who gets it: for everyone else the section just isn't there.
async function readClocking() {
  if (tv && ready('tv-names.json')) {
    try {
      onTv = await getData('tv-names.json');
    } catch (error) {
      if (['no-access', 'not-found'].includes(error.kind)) onTv = null;      // otherwise it's taken down once it's too old
    }
  }
  if (tv || refused || !ready('clocking.json')) return;
  try {
    const fresh = await getData('clocking.json');
    if (looksRightClocking(fresh)) clocking = fresh;
  } catch (error) {
    // a passing problem keeps the last list, which is taken down once it's too old
    if (['no-access', 'not-found'].includes(error.kind)) { refused = true; clocking = null; }
  }
}

let timer;
async function read() {
  clearTimeout(timer);
  try {
    const fresh = await getData('shopfloor.json', keep);
    if (!looksRight(fresh)) throw new DataProblem('bad-data');
    data = fresh; kept = null; lastRead = new Date(); problem = null;
    draw(true);
    await readClocking();
    draw(false);
  } catch (error) {
    problem = error instanceof DataProblem ? error.kind : 'bad-data';      // keep the last data on screen
    // someone whose access has been taken away shouldn't go on seeing the data
    if (!tv && ['no-access', 'not-found'].includes(problem)) data = clocking = onTv = null;
    const restore = !data && kept && looksRight(kept.data);
    if (restore) { data = kept.data; lastRead = new Date(kept.lastRead); }
    draw(restore);
  }
  clearTimeout(timer);
  timer = setTimeout(read, problem ? config.secondsBeforeRetry * 1000 : config.minutesBetweenReads * 60000);
}

// ---- TV view: rotating screens, with the biggest text that fits ----------------

const screens = [['s1', 'Job status: when each job is ready and finished'], ['s2', "Who's on what: this week and next"],
  ['s3', 'Clocked in now']];
let current = 0, shownAt = 0;

function show(i) {
  current = i; shownAt = Date.now();
  screens.forEach(([id], k) => $(id).classList.toggle('on', k === i));
  $('title').textContent = screens[i][1];
  document.querySelectorAll('.dots span').forEach((dot, k) => dot.classList.toggle('on', k === i));
}

function fit(id) {
  const screen = $(id), table = screen.querySelector('table');
  if (!table) return;
  const names = [...table.querySelectorAll('td.nm, td.job')].filter(cell => cell.closest('#jobs') || cell.matches('.nm'));
  const tooBig = () => table.offsetHeight > screen.clientHeight - 4 || names.some(cell => cell.scrollWidth > cell.clientWidth);
  let size = 40;
  screen.style.fontSize = size + 'px';
  while (size > 8 && tooBig()) { size -= 0.5; screen.style.fontSize = size + 'px'; }
}

// Shrink the text in any day that is still too long for its box, so the end (or a ½) isn't cut off.
function shrinkLongDays() {
  const cells = [...$('who').querySelectorAll('tbody td:not(.nm)')];
  cells.forEach(cell => { cell.style.fontSize = ''; });
  const text = document.createRange();
  const sizes = cells.map(cell => {
    text.selectNodeContents(cell);
    const style = getComputedStyle(cell);
    const room = cell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 1;
    return room / (text.getBoundingClientRect().width || 1);
  });
  cells.forEach((cell, i) => {
    if (sizes[i] < 1) cell.style.fontSize = Math.max(0.5, 0.86 * sizes[i]) + 'em';
  });
}
function fitAll() { screens.forEach(([id]) => fit(id)); shrinkLongDays(); }

function tick() {
  if (!tv) return;                          // phones and PCs have their own clock
  $('clock').textContent = new Date().toLocaleString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const seconds = (Date.now() - shownAt) / 1000;
  $('progress').style.width = Math.min(100, seconds / config.secondsPerScreen * 100) + '%';
  if (seconds < config.secondsPerScreen) return;
  let next = (current + 1) % screens.length;
  while ($(screens[next][0]).hidden) next = (next + 1) % screens.length;      // no clocking to show, for example in the evening
  show(next);
}

if (tv) $('managers').remove();
if (tv) { show(0); addEventListener('resize', () => { if (data) fitAll(); }); }
tick();
setInterval(tick, 250);
setInterval(() => draw(false), 15000);      // a new day, or the data getting old
addEventListener('online', read);           // the network has come back
if (tv) takeKept();
read();
