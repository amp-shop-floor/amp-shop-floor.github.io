// Settings for the page. Nothing secret goes in here: anyone can read this file.
export const config = {
  // Microsoft 365. Empty means the page shows made-up data. The steps are in the publisher's set-up guide.
  tenantId: '2e213ff9-3006-4d51-93e3-3116fad63ec7',                // Directory (tenant) ID
  clientId: '01eb1005-ad21-4c1d-b786-91ba3d3ad4df',                // Application (client) ID of the page's app registration
  files: {                     // where each file is. The publisher's check_access prints the driveId
    'shopfloor.json': { driveId: 'b!CP5eBeDMckS_q3osPK8B-pvyHnGQXiVDrp0d5CZjTQ_RBKizgoXxQZl50P2EN6Oh', path: 'shopfloor.json' },
    // names, for Shop Floor Managers only: SharePoint refuses everyone else. Empty means it isn't set up yet
    // names for the TV on the wall. Only the TV's account and the managers can open it. Empty means it isn't set up yet
    'tv-names.json': { driveId: 'b!CP5eBeDMckS_q3osPK8B-pvyHnGQXiVDrp0d5CZjTQ9csyMubPbVT7EjY4YfDS43', path: 'tv-names.json' },
    'clocking.json': { driveId: 'b!CP5eBeDMckS_q3osPK8B-pvyHnGQXiVDrp0d5CZjTQ-jh8RN7hggR624QjG39t0o', path: 'clocking.json' },
  },
  minutesBetweenSignInTries: 15,   // TV: how often to ask Microsoft again if the sign-in can't be renewed

  secondsPerScreen: 30,        // TV view: how long each screen shows
  minutesBetweenReads: 2,      // how often the data is read again
  secondsBeforeRetry: 60,      // how soon to try again after a failure

  planOldAfterDays: 8,         // warn when the plan hasn't been saved for this long
  publisherLateMinutes: 45,    // warn when nothing has been published for this long in working hours
  readLateMinutes: 15,         // make the warning big when the page hasn't been able to read the data for this long
  clockingOldAfterMinutes: 10, // take the clocking off the screen when Javelin hasn't been read for this long
  workStart: 6,                // working hours, Monday to Friday (24-hour clock)
  workEnd: 18,
};
