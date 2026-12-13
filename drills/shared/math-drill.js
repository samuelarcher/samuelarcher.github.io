// Shared logic for the timed math speed drills (multiplication, division).
//
// Each app calls startMathDrillApp() with:
//   storagePrefix  localStorage key prefix for personal bests, e.g. "multDrill_best_"
//   makeProblem    (maxFactor, focus) => { question: "8 × 7", answer: 56 }
//                  focus is 0 for "all tables", otherwise the number to focus on.
//
// The page must contain the setup / quiz / results markup with the element ids used below.

let audioCtx = null;

function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

export function playTone(freq, duration = 0.12, type = 'sine') {
  try {
    const ctx = getAudio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (e) { /* ignore if audio blocked */ }
}

export function startMathDrillApp({ storagePrefix, makeProblem }) {
  const $ = (id) => document.getElementById(id);

  let duration = 60;
  let timeLeft = 60;
  let timerInterval = null;
  let correct = 0;
  let wrong = 0;
  let maxFactor = 12;
  let focus = 0;
  let missed = [];
  let current = { question: '', answer: 0 };

  function startDrill() {
    duration = parseInt($('duration').value, 10);
    maxFactor = parseInt($('maxFactor').value, 10);
    focus = parseInt($('focus').value, 10);
    timeLeft = duration;
    correct = 0;
    wrong = 0;
    missed = [];

    $('setup').style.display = 'none';
    $('results').style.display = 'none';
    $('quiz').style.display = 'block';

    nextProblem();
    updateTimerDisplay();
    updateStats();

    const answerEl = $('answer');
    answerEl.value = '';
    // Focus after a short delay so mobile keyboards open reliably
    setTimeout(() => answerEl.focus(), 50);

    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      timeLeft--;
      updateTimerDisplay();
      if (timeLeft <= 0) endDrill();
    }, 1000);
  }

  function nextProblem() {
    current = makeProblem(maxFactor, focus);
    $('problem').textContent = `${current.question} =`;
    const input = $('answer');
    input.value = '';
    input.classList.remove('wrong-flash');
  }

  function checkAnswer() {
    const input = $('answer');
    const raw = input.value.trim();
    if (raw === '') return;
    const ans = parseInt(raw, 10);
    const expected = current.answer;

    if (ans === expected) {
      correct++;
      playTone(880, 0.1);
    } else {
      wrong++;
      missed.push({ question: current.question, given: isNaN(ans) ? raw : ans, expected });
      playTone(220, 0.2, 'square');
      input.classList.add('wrong-flash');
    }
    updateStats();
    nextProblem();
    input.focus();
  }

  function updateStats() {
    const total = correct + wrong;
    $('stats').innerHTML =
      `Correct: <strong>${correct}</strong> &nbsp;|&nbsp; Wrong: ${wrong} &nbsp;|&nbsp; Total: ${total}`;
  }

  function updateTimerDisplay() {
    const m = Math.floor(timeLeft / 60);
    const s = timeLeft % 60;
    const el = $('timer');
    el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    el.classList.toggle('low', timeLeft <= 10 && timeLeft > 0);
  }

  function endDrill() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    const total = correct + wrong;
    const accuracy = total ? Math.round((correct / total) * 100) : 0;
    const perMinute = duration > 0 ? ((correct / duration) * 60).toFixed(1) : 0;

    $('quiz').style.display = 'none';
    $('results').style.display = 'block';

    $('bigScore').textContent = correct;
    $('scoreDetails').textContent = `correct out of ${total} attempt${total === 1 ? '' : 's'}`;
    $('accuracy').textContent = `Accuracy: ${accuracy}%`;
    $('rate').textContent = `Speed: ${perMinute} correct per minute`;

    // High score, kept separately for each combination of settings
    const key = `${storagePrefix}${duration}_${maxFactor}_${focus}`;
    const prev = parseInt(localStorage.getItem(key) || '0', 10);
    let bestMsg = '';
    if (correct > prev) {
      localStorage.setItem(key, correct);
      bestMsg = '🎉 New personal best!';
    } else if (prev > 0) {
      bestMsg = `Best so far: ${prev}`;
    }
    $('bestNote').textContent = bestMsg;

    // Missed review
    if (missed.length) {
      $('missedList').innerHTML = missed.map((m) =>
        `<div>${m.question} = ${m.expected} &nbsp;(you typed ${m.given})</div>`
      ).join('');
      $('missedBox').style.display = 'block';
    } else {
      $('missedBox').style.display = 'none';
    }

    playTone(523, 0.15);
    setTimeout(() => playTone(659, 0.15), 160);
    setTimeout(() => playTone(784, 0.25), 320);
  }

  function backToSetup() {
    if (timerInterval) clearInterval(timerInterval);
    $('results').style.display = 'none';
    $('quiz').style.display = 'none';
    $('setup').style.display = 'block';
  }

  $('startBtn').addEventListener('click', startDrill);
  $('submitBtn').addEventListener('click', checkAnswer);
  $('tryAgainBtn').addEventListener('click', startDrill);
  $('changeSettingsBtn').addEventListener('click', backToSetup);
  $('answer').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      checkAnswer();
    }
  });
  $('duration').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') startDrill();
  });
}

// Random whole number from 1 to max, inclusive.
export function randInt(max) {
  return Math.floor(Math.random() * max) + 1;
}
