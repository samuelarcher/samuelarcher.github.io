// @ts-check
// Shared regression tests for the multiplication and division speed drills.
// The two pages are near-identical, so every test runs against both.
const { test, expect } = require('@playwright/test');

const DRILLS = [
  {
    name: 'multiplication',
    path: '/multiplication_speed_drill.html',
    storagePrefix: 'multDrill_best_',
    otherPrefix: 'divDrill_best_',
    // Expected answer for the problem currently on screen.
    answer: (page) => page.evaluate(() => currentA * currentB),
    current: (page) => page.evaluate(() => ({ a: currentA, b: currentB })),
    // Generate n problems inside the page and return what each one looked like.
    sample: (page, n) =>
      page.evaluate((n) => {
        const out = [];
        for (let i = 0; i < n; i++) {
          nextProblem();
          out.push({ a: currentA, b: currentB, shown: document.getElementById('problem').textContent });
        }
        return out;
      }, n),
  },
  {
    name: 'division',
    path: '/division_speed_drill.html',
    storagePrefix: 'divDrill_best_',
    otherPrefix: 'multDrill_best_',
    answer: (page) => page.evaluate(() => currentQuotient),
    current: (page) =>
      page.evaluate(() => ({
        dividend: currentDividend,
        divisor: currentDivisor,
        quotient: currentQuotient,
      })),
    sample: (page, n) =>
      page.evaluate((n) => {
        const out = [];
        for (let i = 0; i < n; i++) {
          nextProblem();
          out.push({
            dividend: currentDividend,
            divisor: currentDivisor,
            quotient: currentQuotient,
            shown: document.getElementById('problem').textContent,
          });
        }
        return out;
      }, n),
  },
];

for (const drill of DRILLS) {
  test.describe(`${drill.name} drill`, () => {
    test.beforeEach(async ({ page }) => {
      // Fake, paused clock: the countdown only moves when a test advances it.
      await page.clock.install();
      await page.goto(drill.path);
      await page.clock.pauseAt(Date.now() + 1_000);
    });

    async function start(page, { duration, maxFactor, focus } = {}) {
      if (duration) await page.selectOption('#duration', String(duration));
      if (maxFactor) await page.selectOption('#maxFactor', String(maxFactor));
      if (focus !== undefined) await page.selectOption('#focus', String(focus));
      await page.getByRole('button', { name: 'Start Drill' }).click();
    }

    async function answerCorrectly(page) {
      await page.fill('#answer', String(await drill.answer(page)));
      await page.press('#answer', 'Enter');
    }

    async function answerWrongly(page) {
      await page.fill('#answer', String((await drill.answer(page)) + 1));
      await page.press('#answer', 'Enter');
    }

    test('starts on the setup screen with sensible defaults', async ({ page }) => {
      await expect(page.locator('#setup')).toBeVisible();
      await expect(page.locator('#quiz')).toBeHidden();
      await expect(page.locator('#results')).toBeHidden();
      await expect(page.locator('#duration')).toHaveValue('60');
      await expect(page.locator('#maxFactor')).toHaveValue('12');
      await expect(page.locator('#focus')).toHaveValue('0');
    });

    test('Start Drill shows the quiz with a fresh timer and stats', async ({ page }) => {
      await start(page, { duration: 90 });
      await expect(page.locator('#setup')).toBeHidden();
      await expect(page.locator('#quiz')).toBeVisible();
      await expect(page.locator('#timer')).toHaveText('01:30');
      await expect(page.locator('#stats')).toHaveText('Correct: 0 | Wrong: 0 | Total: 0');
    });

    test('correct and wrong answers update the stats', async ({ page }) => {
      await start(page);
      await answerCorrectly(page);
      await expect(page.locator('#stats')).toHaveText('Correct: 1 | Wrong: 0 | Total: 1');
      await answerWrongly(page);
      await expect(page.locator('#stats')).toHaveText('Correct: 1 | Wrong: 1 | Total: 2');
      await expect(page.locator('#answer')).toHaveValue('');
    });

    test('the Submit button works the same as Enter', async ({ page }) => {
      await start(page);
      await page.fill('#answer', String(await drill.answer(page)));
      await page.getByRole('button', { name: /Submit/ }).click();
      await expect(page.locator('#stats')).toHaveText('Correct: 1 | Wrong: 0 | Total: 1');
    });

    test('an empty answer is ignored', async ({ page }) => {
      await start(page);
      const before = await page.locator('#problem').textContent();
      await page.press('#answer', 'Enter');
      await expect(page.locator('#stats')).toHaveText('Correct: 0 | Wrong: 0 | Total: 0');
      await expect(page.locator('#problem')).toHaveText(before ?? '');
    });

    test('generated problems stay within the chosen tables', async ({ page }) => {
      await start(page, { maxFactor: 10 });
      for (const { shown, ...p } of await drill.sample(page, 500)) {
        if (drill.name === 'multiplication') {
          expect(p.a).toBeGreaterThanOrEqual(1);
          expect(p.a).toBeLessThanOrEqual(10);
          expect(p.b).toBeGreaterThanOrEqual(1);
          expect(p.b).toBeLessThanOrEqual(10);
          expect(shown).toBe(`${p.a} × ${p.b} =`);
        } else {
          expect(p.divisor).toBeGreaterThanOrEqual(1);
          expect(p.divisor).toBeLessThanOrEqual(10);
          expect(p.quotient).toBeGreaterThanOrEqual(1);
          expect(p.quotient).toBeLessThanOrEqual(10);
          expect(p.dividend).toBe(p.divisor * p.quotient);
          expect(shown).toBe(`${p.dividend} ÷ ${p.divisor} =`);
        }
      }
    });

    test('focus mode always uses the chosen number', async ({ page }) => {
      await start(page, { focus: 7 });
      for (const p of await drill.sample(page, 200)) {
        if (drill.name === 'multiplication') {
          expect([p.a, p.b]).toContain(7);
        } else {
          expect(p.divisor).toBe(7);
          expect(p.dividend % 7).toBe(0);
        }
      }
    });

    test('the timer counts down, turns red at 10s, and ends the drill at 0', async ({ page }) => {
      await start(page, { duration: 30 });
      await page.clock.runFor(19_000);
      await expect(page.locator('#timer')).toHaveText('00:11');
      await expect(page.locator('#timer')).not.toHaveClass(/low/);
      await page.clock.runFor(1_000);
      await expect(page.locator('#timer')).toHaveText('00:10');
      await expect(page.locator('#timer')).toHaveClass(/low/);
      await page.clock.runFor(10_000);
      await expect(page.locator('#quiz')).toBeHidden();
      await expect(page.locator('#results')).toBeVisible();
      // The countdown must stop once the drill ends.
      await page.clock.runFor(5_000);
      expect(await page.evaluate(() => timeLeft)).toBe(0);
    });

    test('results show score, accuracy, speed and missed problems', async ({ page }) => {
      await start(page, { duration: 30 });
      await answerCorrectly(page);
      await answerCorrectly(page);
      await answerCorrectly(page);
      const missed = await drill.current(page);
      const expected = await drill.answer(page);
      await page.fill('#answer', String(expected + 1));
      await page.press('#answer', 'Enter');
      await page.clock.runFor(30_000);

      await expect(page.locator('#bigScore')).toHaveText('3');
      await expect(page.locator('#scoreDetails')).toHaveText('correct out of 4 attempts');
      await expect(page.locator('#accuracy')).toHaveText('Accuracy: 75%');
      await expect(page.locator('#rate')).toHaveText('Speed: 6.0 correct per minute');
      await expect(page.locator('#missedBox')).toBeVisible();
      const line =
        drill.name === 'multiplication'
          ? `${missed.a} × ${missed.b} = ${expected}`
          : `${missed.dividend} ÷ ${missed.divisor} = ${expected}`;
      await expect(page.locator('#missedList')).toContainText(`${line} (you typed ${expected + 1})`);
    });

    test('results handle zero attempts and a single attempt', async ({ page }) => {
      await start(page, { duration: 30 });
      await page.clock.runFor(30_000);
      await expect(page.locator('#scoreDetails')).toHaveText('correct out of 0 attempts');
      await expect(page.locator('#accuracy')).toHaveText('Accuracy: 0%');
      await expect(page.locator('#missedBox')).toBeHidden();

      await page.getByRole('button', { name: /Try Again/ }).click();
      await answerCorrectly(page);
      await page.clock.runFor(30_000);
      await expect(page.locator('#scoreDetails')).toHaveText('correct out of 1 attempt');
      await expect(page.locator('#accuracy')).toHaveText('Accuracy: 100%');
    });

    test('personal best is saved per settings and reported on later runs', async ({ page }) => {
      const key = `${drill.storagePrefix}30_12_0`;
      await start(page, { duration: 30 });
      await answerCorrectly(page);
      await answerCorrectly(page);
      await page.clock.runFor(30_000);
      await expect(page.locator('#bestNote')).toHaveText('🎉 New personal best!');
      expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('2');

      await page.getByRole('button', { name: /Try Again/ }).click();
      await answerCorrectly(page);
      await page.clock.runFor(30_000);
      await expect(page.locator('#bestNote')).toHaveText('Best so far: 2');
      expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('2');
    });

    test('personal best is not shared with the other math drill', async ({ page }) => {
      await page.evaluate((k) => localStorage.setItem(k, '99'), `${drill.otherPrefix}30_12_0`);
      await start(page, { duration: 30 });
      await answerCorrectly(page);
      await page.clock.runFor(30_000);
      await expect(page.locator('#bestNote')).toHaveText('🎉 New personal best!');
    });

    test('Try Again resets the stats and keeps the settings', async ({ page }) => {
      await start(page, { duration: 30 });
      await answerCorrectly(page);
      await page.clock.runFor(30_000);
      await page.getByRole('button', { name: /Try Again/ }).click();
      await expect(page.locator('#quiz')).toBeVisible();
      await expect(page.locator('#timer')).toHaveText('00:30');
      await expect(page.locator('#stats')).toHaveText('Correct: 0 | Wrong: 0 | Total: 0');
    });

    test('Change Settings returns to setup and the old timer stays stopped', async ({ page }) => {
      await start(page, { duration: 30 });
      await page.clock.runFor(30_000);
      await page.getByRole('button', { name: 'Change Settings' }).click();
      await expect(page.locator('#setup')).toBeVisible();
      await expect(page.locator('#results')).toBeHidden();
      await page.clock.runFor(60_000);
      await expect(page.locator('#setup')).toBeVisible();
      await expect(page.locator('#results')).toBeHidden();
    });

    // KNOWN BUG: parseInt("56.9") === 56, so a decimal answer is marked correct.
    // Remove `test.fail` once checkAnswer rejects non-integer input.
    test('a decimal answer is not marked correct', async ({ page }) => {
      test.fail();
      await start(page);
      await page.fill('#answer', `${await drill.answer(page)}.9`);
      await page.press('#answer', 'Enter');
      await expect(page.locator('#stats')).toHaveText('Correct: 0 | Wrong: 1 | Total: 1', {
        timeout: 1_000,
      });
    });
  });
}
