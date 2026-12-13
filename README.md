# samuelarcher.github.io

Speed drill practice apps for kids, published with GitHub Pages at
<https://samuelarcher.github.io/>.

The apps are plain HTML, CSS and JavaScript (ES modules) with no build step
and no external dependencies. Progress and settings are saved in the browser's
`localStorage`, so nothing leaves the device.

## The apps

| App | Folder | URL | Grades |
|---|---|---|---|
| Multiplication Speed Drill | `drills/multiplication/` | `/drills/multiplication/` | 3rd |
| Division Speed Drill | `drills/division/` | `/drills/division/` | 3rd |
| Spelling Speed Drill | `drills/spelling/` | `/drills/spelling/` | 4th–7th |

### Multiplication and division

Timed drills (30 seconds to 5 minutes). Choose tables up to 10 or 12, and
optionally focus on a single number. Type the answer and press Enter. When
time runs out, the results screen shows the score, accuracy, correct answers
per minute and the problems that were missed. A personal best is saved for
each combination of settings (`multDrill_best_*` / `divDrill_best_*`).
Division problems are always built from the times tables, so every answer is
a whole number.

### Spelling

An untimed drill. The word is spoken aloud (or shown, with **Show Word**) and
the child types the spelling. Answers ignore case and surrounding spaces.

- **Grades:** each grade has a core list and an optional challenge list.
- **Wrong answers:** the correct spelling is shown for a review time you can
  set, and the word is added to the **Focus Words** list.
- **Focus Mode:** drills only focus words, picking frequently missed words
  more often. A word leaves the list after 3 correct answers in a row.
- **Saved per browser:** the chosen grade, the celebration setting, and a
  separate focus list for each grade.

## Site layout

- `index.md` is the public homepage (links to the apps).
- `drills/<name>/` holds each app: `index.html` (markup only), plus its
  own CSS and `main.js`. A new app goes in its own folder under `drills/`,
  plus a link in `index.md` and tests in `tests/`.
- `drills/shared/` holds code shared between apps:
  - `math-drill.js` runs a timed math drill (timer, scoring, results,
    personal bests, sounds). Each math app's `main.js` only supplies a
    problem generator and a storage key prefix, so adding e.g. an addition
    drill is a small `main.js` plus a copy of the markup.
  - `math-drill.css` is the shared layout. Each math app's `theme.css` sets
    its colors and problem font size through CSS variables.
- `drills/spelling/words/<grade>.json` holds the word lists (see below).
- `redirects/` keeps the old app URLs (such as `/spelling-speed-drill.html`)
  working, using the `jekyll-redirect-from` plugin. Each file there maps one
  old URL to its new location.
- `README.md` (this file) is for the repository only and is excluded from the
  published site.
- `_config.yaml` sets the Jekyll theme, enables the redirect plugin, and lists
  the files that should not be published (tests and tooling).

## Running locally

```sh
npm install
npm run serve        # http://localhost:4173/drills/multiplication/
```

The apps must be served over HTTP: opening the HTML files directly
(`file://`) won't work, because browsers block ES modules and word-list
loading from local files. The local server doesn't run Jekyll, so the homepage
and the old-URL redirects only work on the published site.

## Tests

Regression tests use [Playwright](https://playwright.dev/) and run the real
pages in Chromium.

```sh
npm install
npx playwright install chromium   # first time only
npm test                           # run everything (about a minute)
npm run test:headed                # watch the tests run in a browser window
npm run test:report                # open the HTML report from the last run
```

- `tests/math-drills.spec.js` runs the same tests against both the
  multiplication and division pages.
- `tests/spelling-drill.spec.js` covers the spelling page.
- Tests use a paused fake clock, so countdowns and delays only move when a
  test advances them. Sound and speech are not checked.
- Each test starts with empty `localStorage`.
- Tests only use what a user can see and do (on-screen text, clicks, typing),
  never the apps' internal variables, so restructuring the JavaScript doesn't
  break them as long as the behaviour stays the same.

GitHub Actions (`.github/workflows/tests.yml`) runs the tests on every push to
`main` and every pull request. The HTML report is saved as a downloadable
artifact on each run.

### Known-bug tests

Some tests describe the correct behaviour for bugs that haven't been fixed
yet. They are marked with `test.fail()`, so they pass while the bug exists.
When you fix one, that test will report **"unexpectedly passed"**: delete its
`test.fail()` line so it becomes a normal regression test.

Current known bugs:

- **Math:** a decimal answer such as `56.9` is accepted as `56`.
- **Spelling:** during the wrong-answer review the child can type the revealed
  word and get credit for it.
- **Spelling:** the speed shows `~Infinity correct/min` if the first answer
  comes within the first second.
- **Spelling:** stopping and quickly restarting the drill skips the first word.

## Spelling word lists

Each grade has a file in `drills/spelling/words/`, named after the grade's
value in the page's grade dropdown (`4th.json` … `7th.json`):

```json
{
  "core": ["against", "agree", "..."],
  "challenge": ["directory", "readiness", "..."]
}
```

- `core` is always drilled; `challenge` is added when **Include Challenge
  Words** is ticked.
- Words are lowercased and duplicates removed when loaded, so capitalization
  (`February`) and repeats in the files are harmless.
- Words may contain letters, apostrophes and single spaces (`all right`,
  `o'clock`).
- A grade's file is only downloaded when that grade is selected.

To add a grade, add an `<option>` to `#gradeSelect` in
`drills/spelling/index.html` and a matching `words/<value>.json` file.

The tests check that every file is well formed and that each grade's pool size
matches `POOL_SIZES` at the top of `tests/spelling-drill.spec.js`. If you
intentionally add or remove words, update those numbers.
