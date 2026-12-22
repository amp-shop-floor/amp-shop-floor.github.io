// Gets the data. The SharePoint sign-in and reading will be added here, and nothing else needs to change.
import { makeSample } from './sample.js';

export class DataProblem extends Error {
  constructor(kind) { super(kind); this.kind = kind; }
}

export const problemText = {
  'signed-out': "You're signed out. Sign in with your work account to see this page.",
  'no-access': "Your account doesn't have access to this page. Ask IT to add you.",
  'unreachable': "Can't reach the data. Check the network connection.",
  'bad-data': "The data can't be read. It may need a newer version of this page.",
};

const options = new URLSearchParams(location.search);
const onThisPc = ['localhost', '127.0.0.1'].includes(location.hostname);

// Each screen says which file it wants, so a later screen can have its own file and its own access.
export async function getData(file) {
  // Testing on this PC: ?data=local shows what the publisher has just written
  if (onThisPc && options.get('data') === 'local') {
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
  return makeSample(new Date(), wanted);
}
