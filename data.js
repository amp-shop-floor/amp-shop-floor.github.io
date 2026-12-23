// Gets the data: from SharePoint once the page is set up, or made-up data for trying it out.
import { config } from './config.js';
import { DataProblem, problemText } from './problem.js';
import { makeClocking, makeSample, makeTvNames } from './sample.js';
import { readFile, signIn } from './signin.js';

const options = new URLSearchParams(location.search);
const onThisPc = ['localhost', '127.0.0.1'].includes(location.hostname);
const setUp = Boolean(config.tenantId && config.clientId);
// Microsoft sends people back to the plain address, so its answer in the # part also means "live"
const back = /[#&](code|error)=/.test(location.hash) && /[#&]state=/.test(location.hash);

// On the real address, always the real data. On this PC, only when asked for with ?data=live
export const live = setUp && (!onThisPc || options.get('data') === 'live' || back);
const local = onThisPc && options.get('data') === 'local';
export const madeUp = !live && !local;
export { signIn };

// Has this file been set up yet?
export const ready = file => !live || Boolean(config.files[file]?.driveId);

// Each screen says which file it wants, so a later screen can have its own file and its own access.
// beforeLeaving is called just before the page goes to Microsoft to renew the sign-in.
export async function getData(file, beforeLeaving) {
  if (live) return readFile(file, beforeLeaving);

  // Testing on this PC: ?data=local shows what the publisher has just written
  if (local) {
    let response;
    try {
      response = await fetch('local-data/' + file, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    } catch { throw new DataProblem('unreachable'); }
    if (!response.ok) throw new DataProblem('unreachable');
    try { return await response.json(); } catch { throw new DataProblem('bad-data'); }
  }
  // Otherwise made-up data. ?case= shows how a problem looks, for example ?case=old-plan
  const wanted = options.get('case') ?? '';
  if (problemText[wanted]) throw new DataProblem(wanted);
  if (file === 'tv-names.json') return makeTvNames(new Date(), wanted);
  if (file === 'clocking.json') {
    if (wanted === 'not-manager') throw new DataProblem('no-access');
    return makeClocking(new Date(), wanted);
  }
  return makeSample(new Date(), wanted);
}
