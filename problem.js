// The reasons the data can't be shown, and what the page says for each.
export class DataProblem extends Error {
  constructor(kind) { super(kind); this.kind = kind; }
}

export const problemText = {
  'signed-out': "You're signed out. Sign in with your work account to see this page.",
  'no-access': "Your account doesn't have access to this page. Ask IT to add you.",
  'not-found': "The data can't be found. Either your account doesn't have access, or nothing has been published yet. Ask IT.",
  'both-failed': "You're signed in, but SharePoint won't send the data. Both ways of reading it failed. Tell IT.",
  'unreachable': "Can't reach the data. Check the network connection.",
  'bad-data': "The data can't be read. It may need a newer version of this page.",
};
