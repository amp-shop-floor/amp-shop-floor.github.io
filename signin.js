// Signs in with Microsoft and reads files from SharePoint as the person signed in.
//
// Signing in moves the whole page to Microsoft and back. There are no pop-ups.
// Sign-ins for this kind of page last 24 hours. After that we first ask Microsoft to renew it without
// showing anything, using the sign-in Windows or the browser already has. Only a person can be shown
// Microsoft's sign-in page, by pressing the button. The TV never is.
import { config } from './config.js';
import { DataProblem } from './problem.js';

const SCOPES = ['https://graph.microsoft.com/Sites.Selected'];
const GRAPH = 'https://graph.microsoft.com/v1.0';
const authority = `https://login.microsoftonline.com/${config.tenantId}`;
const TRIED = 'shopfloor-tried', REFUSED = 'shopfloor-refused';

const get = (url, options = {}) => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...options });
const never = () => new Promise(() => {});          // the page is on its way to Microsoft

let app = null, starting = null;

function start() {
  starting ??= begin().catch(error => { starting = null; throw error; });
  return starting;
}

async function begin() {
  await import('./vendor/msal-browser-5.32.0.min.js');
  app = new msal.PublicClientApplication({
    auth: { clientId: config.clientId, authority, redirectUri: location.origin + '/' },
    cache: { cacheLocation: 'localStorage' },
    system: { loggerOptions: { piiLoggingEnabled: false, loggerCallback: () => {} } },
  });
  await app.initialize();
  try {
    // If we have just come back from Microsoft this finishes the sign-in, and goes back to ?tv=1 if that's where we were
    const result = await app.handleRedirectPromise();
    if (result) {
      app.setActiveAccount(result.account);
      sessionStorage.removeItem(REFUSED);
      sessionStorage.removeItem(TRIED);
    }
  } catch (error) {
    // 50105 = this account isn't assigned to the app
    if (/AADSTS50105/.test(error.errorMessage ?? '')) sessionStorage.setItem(REFUSED, '1');
  }
}

function account() {
  const ours = app.getAllAccounts().filter(a => a.tenantId === config.tenantId);
  const active = app.getActiveAccount();
  return ours.find(a => a.homeAccountId === active?.homeAccountId) ?? ours[0] ?? null;
}

// Only leave the page if Microsoft can be reached. Otherwise the TV would be left on the browser's own error page.
async function microsoftIsThere() {
  try { return (await get(`${authority}/v2.0/.well-known/openid-configuration`)).ok; } catch { return false; }
}

async function leaveForMicrosoft(options, beforeLeaving) {
  if (!await microsoftIsThere()) throw new DataProblem('unreachable');
  beforeLeaving?.();
  await app.acquireTokenRedirect({ scopes: SCOPES, ...options });
  return never();
}

async function token(renew, beforeLeaving) {
  const who = account();
  if (who) {
    const { AccessTokenAndRefreshToken, RefreshToken } = msal.CacheLookupPolicy;
    try {
      const result = await app.acquireTokenSilent({ scopes: SCOPES, account: who,
        cacheLookupPolicy: renew ? RefreshToken : AccessTokenAndRefreshToken });
      return result.accessToken;
    } catch {
      if (!await microsoftIsThere()) throw new DataProblem('unreachable');
    }
  }
  if (sessionStorage.getItem(REFUSED)) throw new DataProblem('no-access');
  // Ask Microsoft without showing anything. If it says no, don't keep the page jumping: wait before asking again.
  const last = Number(sessionStorage.getItem(TRIED) ?? 0);
  if (Date.now() - last < config.minutesBetweenSignInTries * 60000) throw new DataProblem('signed-out');
  return leaveForMicrosoft({ prompt: 'none', ...(who ? { account: who } : {}) }, () => {
    sessionStorage.setItem(TRIED, String(Date.now()));
    beforeLeaving?.();
  });
}

// The buttons. These do show Microsoft's own sign-in page.
export async function signIn(chooseAccount) {
  await start();
  sessionStorage.removeItem(REFUSED);
  return leaveForMicrosoft(chooseAccount ? { prompt: 'select_account' } : {});
}

// Ask Graph for a file one way. Returns the answer, or null if there wasn't one: no network, or an answer the browser
// won't accept. A redirect counts as no answer, because it would lead to a pre-authenticated link.
async function ask(url, beforeLeaving) {
  const send = async renew => {
    const bearer = await token(renew, beforeLeaving);
    try { return await get(url, { headers: { Authorization: 'Bearer ' + bearer }, redirect: 'error' }); } catch { return null; }
  };
  const reply = await send(false);
  return reply?.status === 401 ? send(true) : reply;
}

// Two ways to read the file. Both send it straight back, using this person's own sign-in.
//   contentStream  works now, and is what Microsoft says to use
//   content        redirects today, so it fails. Microsoft says it will send the file itself from 1 April 2027
// Don't use @microsoft.graph.downloadUrl. It gives a pre-authenticated link, which Microsoft is retiring on that date.
const WAYS = ['contentStream', 'content'];

export async function readFile(file, beforeLeaving) {
  const place = config.files[file];
  try { await start(); } catch { throw new DataProblem('unreachable'); }
  const item = `${GRAPH}/drives/${encodeURIComponent(place.driveId)}/root:/${encodeURIComponent(place.path)}:/`;

  const answers = [];                    // what each way said: an error number, or null for no answer
  for (const way of WAYS) {
    const reply = await ask(item + way, beforeLeaving);
    if (reply?.status === 401) throw new DataProblem('signed-out');
    if (reply?.ok) {
      if (answers.length) console.warn(`${WAYS[0]} failed (${answers[0] ?? 'no answer'}), so the file was read with ${way}.`);
      try { return await reply.json(); } catch { throw new DataProblem('bad-data'); }
    }
    answers.push(reply?.status ?? null);
  }
  if (answers.every(a => a === null)) throw new DataProblem('unreachable');
  if (answers.every(a => a === 403 || a === 404)) throw new DataProblem(answers.includes(403) ? 'no-access' : 'not-found');
  console.warn(`Both ways of reading the file failed: ${WAYS.map((way, i) => `${way} ${answers[i] ?? 'no answer'}`).join(', ')}.`);
  throw new DataProblem('both-failed');
}
