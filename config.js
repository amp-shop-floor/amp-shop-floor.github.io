// Settings for the page. Nothing secret goes in here: anyone can read this file.
export const config = {
  secondsPerScreen: 30,        // TV view: how long each screen shows
  minutesBetweenReads: 5,      // how often the data is read again
  secondsBeforeRetry: 60,      // how soon to try again after a failure

  planOldAfterDays: 8,         // warn when the plan hasn't been saved for this long
  publisherLateMinutes: 45,    // warn when nothing has been published for this long in working hours
  workStart: 6,                // working hours, Monday to Friday (24-hour clock)
  workEnd: 18,
};
