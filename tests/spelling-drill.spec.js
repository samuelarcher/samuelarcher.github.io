// @ts-check
// Regression tests for the spelling speed drill.
// Sound and speech are deliberately not checked.
// Tests only use what's on screen; to know the current word they turn on
// "Show Word", or read it from the reveal after a wrong answer.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const PATH = '/drills/spelling/';
const WORDS_DIR = path.join(__dirname, '..', 'drills', 'spelling', 'words');

// Size of each grade's word pool after lowercasing and removing duplicates.
// If you intentionally edit a word list, update these numbers.
const POOL_SIZES = {
  '4th': { core: 552, withChallenge: 642 },
  '5th': { core: 443, withChallenge: 494 },
  '6th': { core: 233, withChallenge: 296 },
  '7th': { core: 338, withChallenge: 380 },
};

const readGradeFile = (grade) => JSON.parse(fs.readFileSync(path.join(WORDS_DIR, `${grade}.json`), 'utf8'));

// Every word the drill could pick for a grade (core + challenge), as the page normalizes them.
const poolFor = (grade) => {
  const { core, challenge } = readGradeFile(grade);
  return [...new Set([...core, ...challenge].map((w) => w.toLowerCase().trim()))];
};

test.beforeEach(async ({ page }) => {
  // Fake, paused clock: review delays and session time only move when a test advances them.
  await page.clock.install();
  await page.goto(PATH);
  await page.clock.pauseAt(Date.now() + 1_000);
  // Word lists load from separate files; wait until the pool is ready.
  await expect(page.locator('#wordCount')).toHaveText(/^Word pool:/);
});

// The word on screen. Only meaningful with "Show Word" on, or right after a wrong answer.
const shownWord = async (page) => (await page.locator('#wordDisplay').textContent()) ?? '';

// Start a drill with "Show Word" on, so the current word is visible.
async function startShowingWord(page) {
  await page.check('#showWordToggle');
  await page.click('#startBtn');
}

async function submit(page, text) {
  await page.fill('#answerInput', text);
  await page.press('#answerInput', 'Enter');
}

async function openTab(page, name) {
  await page.getByRole('button', { name, exact: true }).click();
}

async function addFocusWord(page, word) {
  await openTab(page, 'Focus Words');
  await page.fill('#newWordInput', word);
  await page.press('#newWordInput', 'Enter');
}

async function useFocusMode(page) {
  await openTab(page, 'Speed Drill');
  await page.check('input[name="mode"][value="focus"]');
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const focusItem = (page, word) =>
  page.locator('.focus-item').filter({
    has: page.locator('.focus-word', { hasText: new RegExp(`^${escapeRegExp(word)}$`) }),
  });

test.describe('word lists', () => {
  for (const [grade, sizes] of Object.entries(POOL_SIZES)) {
    test(`${grade} grade pool sizes`, async ({ page }) => {
      await page.selectOption('#gradeSelect', grade);
      await expect(page.locator('#wordCount')).toHaveText(`Word pool: ${sizes.core} words (core only)`);
      await page.check('#challengeToggle');
      await expect(page.locator('#wordCount')).toHaveText(
        `Word pool: ${sizes.withChallenge} words (including challenge)`
      );
    });

    test(`${grade} grade word list file is well formed`, () => {
      const data = readGradeFile(grade);
      expect(Object.keys(data).sort()).toEqual(['challenge', 'core']);
      for (const list of [data.core, data.challenge]) {
        expect(Array.isArray(list)).toBe(true);
        expect(list.length).toBeGreaterThan(0);
        // Letters, with single apostrophes or spaces between them. No stray spaces.
        for (const w of list) expect(w).toMatch(/^[A-Za-z]+(?:[' ][A-Za-z]+)*$/);
      }
    });
  }

  test('every grade in the dropdown has a word list file', async ({ page }) => {
    const grades = await page.locator('#gradeSelect option').evaluateAll((os) => os.map((o) => o.value));
    expect([...grades].sort()).toEqual(Object.keys(POOL_SIZES).sort());
    for (const grade of grades) expect(fs.existsSync(path.join(WORDS_DIR, `${grade}.json`))).toBe(true);
  });

  test('Start is disabled and an error shows if the word list fails to load', async ({ page }) => {
    await page.route('**/words/*.json', (route) => route.abort());
    await page.reload();
    await expect(page.locator('#wordCount')).toHaveText(/Couldn't load the word list/);
    await expect(page.locator('#startBtn')).toBeDisabled();
  });

  test('a grade whose list loads after a failure can still be used', async ({ page }) => {
    await page.route('**/words/5th.json', (route) => route.abort());
    await page.selectOption('#gradeSelect', '5th');
    await expect(page.locator('#wordCount')).toHaveText(/Couldn't load the word list/);
    await page.unroute('**/words/5th.json');
    await page.selectOption('#gradeSelect', '6th');
    await page.selectOption('#gradeSelect', '5th');
    await expect(page.locator('#wordCount')).toHaveText(`Word pool: ${POOL_SIZES['5th'].core} words (core only)`);
    await expect(page.locator('#startBtn')).toBeEnabled();
  });
});

test.describe('drilling', () => {
  test('answer box is disabled until the drill starts', async ({ page }) => {
    await expect(page.locator('#answerInput')).toBeDisabled();
    await page.click('#startBtn');
    await expect(page.locator('#answerInput')).toBeEnabled();
    await expect(page.locator('#startBtn')).toHaveText('Stop Drill');
    await expect(page.locator('#wordDisplay')).toHaveText('🔊 Listen...');
  });

  test('Show Word displays a word from the grade list', async ({ page }) => {
    await startShowingWord(page);
    expect(poolFor('4th')).toContain(await shownWord(page));
  });

  test('a correct answer ignores case and surrounding spaces', async ({ page }) => {
    await startShowingWord(page);
    await submit(page, `  ${(await shownWord(page)).toUpperCase()} `);
    await expect(page.locator('#feedback')).toHaveClass(/correct/);
    await expect(page.locator('#correctCount')).toHaveText('1');
    await expect(page.locator('#totalCount')).toHaveText('1');
    await expect(page.locator('#streak')).toHaveText('1');
  });

  test('after a correct answer the next word comes after 250ms', async ({ page }) => {
    await startShowingWord(page);
    await submit(page, await shownWord(page));
    await page.clock.runFor(200);
    await expect(page.locator('#feedback')).not.toHaveText('');
    await page.clock.runFor(100);
    await expect(page.locator('#feedback')).toHaveText('');
    await expect(page.locator('#answerInput')).toHaveValue('');
  });

  test('praise is plain "Correct!" when celebration is off', async ({ page }) => {
    await page.uncheck('#celebrateToggle');
    await startShowingWord(page);
    await submit(page, await shownWord(page));
    await expect(page.locator('#feedback')).toHaveText('Correct!');
  });

  test('a wrong answer reveals the word, resets the streak and waits for the review time', async ({
    page,
  }) => {
    await page.fill('#reviewSeconds', '2');
    await startShowingWord(page);
    await submit(page, await shownWord(page));
    await page.clock.runFor(300);
    const word = await shownWord(page);
    await submit(page, 'zzzz');

    await expect(page.locator('#feedback')).toHaveText(`Wrong — correct spelling: ${word}`);
    await expect(page.locator('#wordDisplay')).toHaveText(word);
    await expect(page.locator('#streak')).toHaveText('0');
    await expect(page.locator('#correctCount')).toHaveText('1');
    await expect(page.locator('#totalCount')).toHaveText('2');

    await page.clock.runFor(1_900);
    await expect(page.locator('#feedback')).toHaveText(`Wrong — correct spelling: ${word}`);
    await page.clock.runFor(200);
    await expect(page.locator('#feedback')).toHaveText('');
  });

  test('a missed word is revealed and added to the focus list', async ({ page }) => {
    await page.click('#startBtn');
    await submit(page, 'zzzz');
    const word = await shownWord(page);
    expect(poolFor('4th')).toContain(word);
    await openTab(page, 'Focus Words');
    await expect(focusItem(page, word)).toContainText('Missed 1× · Streak 0');
  });

  test('Stop Drill disables the answer box', async ({ page }) => {
    await page.click('#startBtn');
    await page.click('#startBtn');
    await expect(page.locator('#wordDisplay')).toHaveText('Drill stopped');
    await expect(page.locator('#answerInput')).toBeDisabled();
    await expect(page.locator('#startBtn')).toHaveText('Start Drill');
  });

  test('session info shows elapsed time and rate', async ({ page }) => {
    await startShowingWord(page);
    await page.clock.runFor(30_000);
    await submit(page, await shownWord(page));
    await expect(page.locator('#sessionInfo')).toHaveText('Session: 30s · ~2 correct/min');
  });
});

test.describe('focus words', () => {
  test('focus mode only picks focus words', async ({ page }) => {
    await addFocusWord(page, 'rhythm');
    await addFocusWord(page, 'gauge');
    await useFocusMode(page);
    await page.fill('#reviewSeconds', '1');
    await startShowingWord(page);
    for (let i = 0; i < 15; i++) {
      expect(['rhythm', 'gauge']).toContain(await shownWord(page));
      await submit(page, 'zzzz');
      await page.clock.runFor(1_100);
    }
  });

  test('focus mode with no focus words falls back to the full list', async ({ page }) => {
    await useFocusMode(page);
    await startShowingWord(page);
    expect(poolFor('4th')).toContain(await shownWord(page));
  });

  test('three correct answers in a row remove a focus word', async ({ page }) => {
    await addFocusWord(page, 'rhythm');
    await useFocusMode(page);
    await page.click('#startBtn');
    for (let i = 1; i <= 2; i++) {
      await submit(page, 'rhythm');
      await page.clock.runFor(300);
      await openTab(page, 'Focus Words');
      await expect(focusItem(page, 'rhythm')).toContainText(`Streak ${i}`);
      await openTab(page, 'Speed Drill');
    }
    await submit(page, 'rhythm');
    await openTab(page, 'Focus Words');
    await expect(page.locator('#focusList')).toContainText('No focus words yet');
  });

  test('a miss resets the correct streak and words missed 3+ times are highlighted', async ({ page }) => {
    await page.fill('#reviewSeconds', '1');
    await addFocusWord(page, 'rhythm');
    await useFocusMode(page);
    await page.click('#startBtn');
    await submit(page, 'rhythm');
    await page.clock.runFor(300);
    await submit(page, 'rythm');
    await page.clock.runFor(1_100);
    await openTab(page, 'Focus Words');
    await expect(focusItem(page, 'rhythm')).toContainText('Missed 2× · Streak 0');
    await expect(focusItem(page, 'rhythm')).not.toHaveClass(/high/);

    await openTab(page, 'Speed Drill');
    await submit(page, 'rythm');
    await openTab(page, 'Focus Words');
    await expect(focusItem(page, 'rhythm')).toContainText('Missed 3×');
    await expect(focusItem(page, 'rhythm')).toHaveClass(/high/);
  });

  test('adding an existing word increases its miss count', async ({ page }) => {
    await addFocusWord(page, 'Rhythm ');
    await addFocusWord(page, 'rhythm');
    await expect(page.locator('.focus-item')).toHaveCount(1);
    await expect(focusItem(page, 'rhythm')).toContainText('Missed 2×');
  });

  test('the focus list is sorted by miss count', async ({ page }) => {
    await addFocusWord(page, 'gauge');
    await addFocusWord(page, 'rhythm');
    await addFocusWord(page, 'rhythm');
    await expect(page.locator('.focus-word')).toHaveText(['rhythm', 'gauge']);
  });

  test('a focus word can be edited', async ({ page }) => {
    await addFocusWord(page, 'rythm');
    await addFocusWord(page, 'rythm');
    page.once('dialog', (d) => d.accept('Rhythm'));
    await focusItem(page, 'rythm').getByRole('button', { name: 'Edit' }).click();
    await expect(page.locator('.focus-word')).toHaveText(['rhythm']);
    await expect(focusItem(page, 'rhythm')).toContainText('Missed 2×');
  });

  test('a focus word can be deleted, and cancelling keeps it', async ({ page }) => {
    await addFocusWord(page, 'rhythm');
    page.once('dialog', (d) => d.dismiss());
    await focusItem(page, 'rhythm').getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('.focus-item')).toHaveCount(1);
    page.once('dialog', (d) => d.accept());
    await focusItem(page, 'rhythm').getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('.focus-item')).toHaveCount(0);
  });

  // Was a known bug: the old inline onclick="deleteFocusWord('couldn't')" broke on the apostrophe.
  test('words with apostrophes can be edited and deleted', async ({ page }) => {
    await addFocusWord(page, "couldnt");
    page.once('dialog', (d) => d.accept("couldn't"));
    await focusItem(page, 'couldnt').getByRole('button', { name: 'Edit' }).click();
    await expect(page.locator('.focus-word')).toHaveText(["couldn't"]);
    page.once('dialog', (d) => d.accept());
    await focusItem(page, "couldn't").getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('.focus-item')).toHaveCount(0);
  });

  test('focus words are shown as text, not HTML', async ({ page }) => {
    await addFocusWord(page, '<b>bold</b>');
    await expect(page.locator('.focus-word')).toHaveText(['<b>bold</b>']);
    await expect(page.locator('.focus-word b')).toHaveCount(0);
  });

  test('Clear All asks first, then empties the list', async ({ page }) => {
    await addFocusWord(page, 'rhythm');
    await addFocusWord(page, 'gauge');
    page.once('dialog', (d) => d.dismiss());
    await page.click('#clearFocusBtn');
    await expect(page.locator('.focus-item')).toHaveCount(2);
    page.once('dialog', (d) => d.accept());
    await page.click('#clearFocusBtn');
    await expect(page.locator('#focusList')).toContainText('No focus words yet');
  });

  test('focus words survive a reload', async ({ page }) => {
    await addFocusWord(page, 'rhythm');
    await page.reload();
    await openTab(page, 'Focus Words');
    await expect(page.locator('.focus-word')).toHaveText(['rhythm']);
  });
});

test.describe('grades and settings', () => {
  test('defaults to 4th grade', async ({ page }) => {
    await expect(page.locator('#gradeSelect')).toHaveValue('4th');
  });

  test('an unknown saved grade falls back to 4th grade', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('spellingGrade', '9th'));
    await page.reload();
    await expect(page.locator('#gradeSelect')).toHaveValue('4th');
    await expect(page.locator('#wordCount')).toHaveText(`Word pool: ${POOL_SIZES['4th'].core} words (core only)`);
  });

  test('each grade keeps its own focus list', async ({ page }) => {
    await addFocusWord(page, 'rhythm');
    await page.selectOption('#gradeSelect', '5th');
    await expect(page.locator('#focusList')).toContainText('No focus words yet');
    await addFocusWord(page, 'gauge');
    await page.selectOption('#gradeSelect', '4th');
    await expect(page.locator('.focus-word')).toHaveText(['rhythm']);
  });

  test('changing grade switches the words drilled', async ({ page }) => {
    await page.selectOption('#gradeSelect', '7th');
    await expect(page.locator('#wordCount')).toHaveText(`Word pool: ${POOL_SIZES['7th'].core} words (core only)`);
    await startShowingWord(page);
    expect(poolFor('7th')).toContain(await shownWord(page));
  });

  test('the chosen grade is remembered after a reload', async ({ page }) => {
    await page.selectOption('#gradeSelect', '6th');
    await page.reload();
    await expect(page.locator('#gradeSelect')).toHaveValue('6th');
    await expect(page.locator('#wordCount')).toHaveText(
      `Word pool: ${POOL_SIZES['6th'].core} words (core only)`
    );
  });

  test('changing grade stops a running drill', async ({ page }) => {
    await page.click('#startBtn');
    await page.selectOption('#gradeSelect', '7th');
    await expect(page.locator('#answerInput')).toBeDisabled();
    await expect(page.locator('#startBtn')).toHaveText('Start Drill');
    await expect(page.locator('#wordDisplay')).toHaveText('Grade changed — ready');
  });

  test('the celebration setting is remembered after a reload', async ({ page }) => {
    await expect(page.locator('#celebrateToggle')).toBeChecked();
    await page.uncheck('#celebrateToggle');
    await page.reload();
    await expect(page.locator('#celebrateToggle')).not.toBeChecked();
  });

  test('tabs switch between the drill and focus panels', async ({ page }) => {
    await expect(page.locator('#drill')).toBeVisible();
    await openTab(page, 'Focus Words');
    await expect(page.locator('#focus')).toBeVisible();
    await expect(page.locator('#drill')).toBeHidden();
    await openTab(page, 'Speed Drill');
    await expect(page.locator('#drill')).toBeVisible();
  });
});

// KNOWN BUGS. Each test describes the correct behaviour and is marked
// `test.fail` because the page currently gets it wrong. When a bug is fixed,
// the test will report "unexpectedly passed": delete its `test.fail()` line.
test.describe('known bugs', () => {
  const quick = { timeout: 1_000 };

  test('answers are not accepted while a wrong answer is being reviewed', async ({ page }) => {
    test.fail();
    await startShowingWord(page);
    const word = await shownWord(page);
    await submit(page, 'zzzz');
    // The correct spelling is now on screen; typing it should not earn credit.
    await page.fill('#answerInput', word, { timeout: 1_000 }).catch(() => {});
    await page.press('#answerInput', 'Enter', { timeout: 1_000 }).catch(() => {});
    await expect(page.locator('#totalCount')).toHaveText('1', quick);
    await expect(page.locator('#correctCount')).toHaveText('0', quick);
  });

  test('session rate never shows Infinity or NaN', async ({ page }) => {
    test.fail();
    await startShowingWord(page);
    // Answer within the first second of the session.
    await submit(page, await shownWord(page));
    await expect(page.locator('#sessionInfo')).not.toContainText(/Infinity|NaN/, quick);
  });

  test('stopping and restarting does not skip the new first word', async ({ page }) => {
    test.fail();
    await startShowingWord(page);
    await submit(page, await shownWord(page));
    // Stop and restart before the 250ms "next word" delay runs out.
    await page.click('#startBtn');
    await page.click('#startBtn');
    await page.fill('#answerInput', 'abc');
    await page.clock.runFor(300);
    // A stale timer from the previous session would clear this and show a new word.
    await expect(page.locator('#answerInput')).toHaveValue('abc', quick);
  });
});
