# samuelarcher.github.io

Speed drill practice apps for kids, published with GitHub Pages at
<https://samuelarcher.github.io/>.

Each app is a single self-contained HTML file with no build step and no
external dependencies. Progress and settings are saved in the browser's
`localStorage`, so nothing leaves the device.

## The apps

| App | File | URL | Grades |
|---|---|---|---|
| Multiplication Speed Drill | `drills/multiplication/index.html` | `/drills/multiplication/` | 3rd |
| Division Speed Drill | `drills/division/index.html` | `/drills/division/` | 3rd |
| Spelling Speed Drill | `drills/spelling/index.html` | `/drills/spelling/` | 4th–7th |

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
- `drills/<name>/index.html` holds each app. A new app goes in its own folder
  under `drills/`, plus a link in `index.md` and tests in `tests/`.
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

You can also open the HTML files directly in a browser. Note that the
"Home" link points to `/`, which only works when the site is served. The
local server doesn't run Jekyll, so the homepage and the old-URL redirects
only work on the published site.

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
- **Spelling:** focus words with apostrophes (`couldn't`, `o'clock`) can't
  be edited or deleted.
- **Spelling:** during the wrong-answer review the child can type the revealed
  word and get credit for it.
- **Spelling:** the speed shows `~Infinity correct/min` if the first answer
  comes within the first second.
- **Spelling:** stopping and quickly restarting the drill skips the first word.

### Word list changes

`tests/spelling-drill.spec.js` checks the size of each grade's word pool
(`POOL_SIZES` at the top of the file). If you intentionally add or remove
words, update those numbers.
