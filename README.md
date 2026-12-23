# Shop floor page

A static page with two screens: job status, and who is on what this week and next.
**This repo holds no company data, and none may be added to it.** That includes examples, comments,
screenshots and commit messages. The data comes from a file the publisher writes.

| File | What it does |
|---|---|
| `index.html`, `style.css` | The page and its look |
| `app.js` | Draws the tables, reads the data again every 2 minutes, runs the TV view |
| `logic.js` | The rules: dates, past SAT, warnings, which days to show |
| `data.js` | Decides where the data comes from: SharePoint, this PC or made up |
| `signin.js` | Signs in with Microsoft and reads files from SharePoint |
| `problem.js` | What the page says when it can't show the data |
| `vendor/` | Microsoft's sign-in library, version 5.32.0, unchanged from npm |
| `config.js` | Settings such as timings and working hours |
| `sample.js` | Made-up data |
| `tests/` | Open `tests/tests.html` to check the rules. `signin_test.py` tests signing in |

## Trying it on your PC

The page needs a small web server. In this folder:

    python -m http.server 8080 --bind 127.0.0.1

Then open:

- `http://localhost:8080/` for phones and laptops
- `http://localhost:8080/?tv=1` for the TV view
- `http://localhost:8080/?case=old-plan` to see a warning. Others are `stopped`, `warnings`, `weekend`,
  `clocking-old`, `clocking-closed`, `tv-names-many`, `tv-names-off`, `not-manager`,
  `signed-out`, `no-access`, `unreachable`, `bad-data` and `hostile`

## Signing in

Until `tenantId` and `clientId` are filled in in `config.js`, the page shows made-up data everywhere.
After that the real address always signs in. On `localhost`, add `?data=live` to try it.
The tenant, client and drive IDs aren't secret. There is no password or key in this repo and none is needed.

## Adding a screen

Add a section to `index.html`, a drawing function to `app.js`, and give `getData` the screen's own file name.
The TV only shows what is in the `screens` list in `app.js`.
