# Shop floor page

A static page with two screens: job status, and who is on what this week and next.
**This repo holds no company data, and none may be added to it.** That includes examples, comments,
screenshots and commit messages. The data comes from a file the publisher writes.

| File | What it does |
|---|---|
| `index.html`, `style.css` | The page and its look |
| `app.js` | Draws the tables, reads the data again every 5 minutes, runs the TV view |
| `logic.js` | The rules: dates, past SAT, warnings, which days to show |
| `data.js` | Gets the data. Sign-in will be added here |
| `config.js` | Settings such as timings and working hours |
| `sample.js` | Made-up data |
| `tests/` | Open `tests/tests.html` to check the rules |

## Trying it on your PC

The page needs a small web server. In this folder:

    python -m http.server 8080 --bind 127.0.0.1

Then open:

- `http://localhost:8080/` for phones and laptops
- `http://localhost:8080/?tv=1` for the TV view
- `http://localhost:8080/?case=old-plan` to see a warning. Others are `stopped`, `warnings`, `weekend`,
  `signed-out`, `no-access`, `unreachable`, `bad-data` and `hostile`

## Adding a screen

Add a section to `index.html`, a drawing function to `app.js`, and give `getData` the screen's own file name.
The TV only shows what is in the `screens` list in `app.js`.
