// Spelling Speed Drill.
// Word lists live in words/<grade>.json as { "core": [...], "challenge": [...] }
// and are loaded when the page opens or the grade changes.

const $ = (id) => document.getElementById(id);

const GRADES = [...$('gradeSelect').options].map((o) => o.value);
const PRAISE = ['Nice!', 'Great!', 'Awesome!', 'Yes!', 'Perfect!', 'Well done!'];

let currentGrade = localStorage.getItem('spellingGrade');
if (!GRADES.includes(currentGrade)) currentGrade = GRADES[0];

let CORE_WORDS = [];
let CHALLENGE_WORDS = [];
let wordsReady = false;

let focusWords = {};
let currentWord = '';
let correct = 0;
let total = 0;
let streak = 0;
let drillActive = false;
let sessionStart = null;

// ---------- Word lists ----------

const wordListCache = {};

function fetchGradeWords(grade) {
  if (!wordListCache[grade]) {
    const url = new URL(`./words/${grade}.json`, import.meta.url);
    wordListCache[grade] = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
        return res.json();
      })
      .catch((err) => {
        delete wordListCache[grade]; // allow a retry later
        throw err;
      });
  }
  return wordListCache[grade];
}

async function loadGradeWords(grade) {
  wordsReady = false;
  CORE_WORDS = [];
  CHALLENGE_WORDS = [];
  $('startBtn').disabled = true;
  $('wordCount').textContent = 'Loading word pool…';
  try {
    const data = await fetchGradeWords(grade);
    if (grade !== currentGrade) return; // grade changed again while loading
    CORE_WORDS = data.core || [];
    CHALLENGE_WORDS = data.challenge || [];
    wordsReady = true;
    $('startBtn').disabled = false;
    updateWordCount();
  } catch (err) {
    if (grade !== currentGrade) return;
    console.error(err);
    $('wordCount').textContent = "Couldn't load the word list. Check your connection and reload the page.";
  }
}

// ---------- Focus words (saved per grade) ----------

function getStorageKey() { return 'spellingFocusWords_' + currentGrade + '_v1'; }

function loadFocus() {
  try {
    const raw = localStorage.getItem(getStorageKey());
    focusWords = raw ? JSON.parse(raw) : {};
  } catch (e) {
    focusWords = {};
  }
}

function saveFocus() {
  localStorage.setItem(getStorageKey(), JSON.stringify(focusWords));
}

// ---------- Drill ----------

function getActiveWordList() {
  const includeChallenge = $('challengeToggle').checked;
  let list = [...new Set(CORE_WORDS.map((w) => w.toLowerCase().trim()))];
  if (includeChallenge) {
    list = [...new Set([...list, ...CHALLENGE_WORDS.map((w) => w.toLowerCase().trim())])];
  }
  return list.filter(Boolean);
}

function updateWordCount() {
  if (!wordsReady) return;
  const list = getActiveWordList();
  $('wordCount').textContent =
    `Word pool: ${list.length} words` + ($('challengeToggle').checked ? ' (including challenge)' : ' (core only)');
}

function getMode() {
  return document.querySelector('input[name="mode"]:checked')?.value || 'all';
}

function pickWord() {
  const mode = getMode();
  if (mode === 'focus' && Object.keys(focusWords).length > 0) {
    // Words missed more often are picked more often
    const entries = Object.entries(focusWords);
    const weights = entries.map(([, d]) => Math.max(1, d.missCount || 1));
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    for (let i = 0; i < entries.length; i++) {
      r -= weights[i];
      if (r <= 0) return entries[i][0];
    }
    return entries[0][0];
  }
  const list = getActiveWordList();
  return list[Math.floor(Math.random() * list.length)];
}

function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.85;
  u.pitch = 1;
  u.lang = 'en-US';
  speechSynthesis.speak(u);
}

function showWord() {
  currentWord = pickWord();
  const display = $('wordDisplay');
  const showWordOn = $('showWordToggle').checked;
  display.textContent = showWordOn ? currentWord : '🔊 Listen...';
  display.style.color = showWordOn ? '#2563eb' : '#64748b';
  $('answerInput').value = '';
  $('answerInput').disabled = false;
  $('answerInput').focus();
  $('feedback').textContent = '';
  $('feedback').className = 'feedback';
  speak(currentWord);
}

function updateStats() {
  $('correctCount').textContent = correct;
  $('totalCount').textContent = total;
  $('streak').textContent = streak;
  if (sessionStart) {
    const elapsed = Math.floor((Date.now() - sessionStart) / 1000);
    const wpm = total > 0 ? Math.round((correct / elapsed) * 60) : 0;
    $('sessionInfo').textContent = `Session: ${elapsed}s · ~${wpm} correct/min`;
  }
}

function playSuccessSound() {
  if (!$('celebrateToggle').checked) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523, ctx.currentTime); // C5
    osc.frequency.setValueAtTime(659, ctx.currentTime + 0.08); // E5
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (e) { /* ignore if audio blocked */ }
}

function recordResult(isCorrect) {
  total++;
  if (isCorrect) {
    correct++;
    streak++;
    if (focusWords[currentWord]) {
      focusWords[currentWord].correctStreak = (focusWords[currentWord].correctStreak || 0) + 1;
      focusWords[currentWord].lastPracticed = Date.now();
      if (focusWords[currentWord].correctStreak >= 3) {
        delete focusWords[currentWord];
      }
    }
    const praise = $('celebrateToggle').checked
      ? PRAISE[Math.floor(Math.random() * PRAISE.length)]
      : 'Correct!';
    $('feedback').textContent = praise;
    $('feedback').className = 'feedback correct';
    playSuccessSound();
  } else {
    streak = 0;
    if (!focusWords[currentWord]) {
      focusWords[currentWord] = { missCount: 0, correctStreak: 0 };
    }
    focusWords[currentWord].missCount = (focusWords[currentWord].missCount || 0) + 1;
    focusWords[currentWord].correctStreak = 0;
    focusWords[currentWord].lastPracticed = Date.now();
    // Always reveal the word when wrong
    const display = $('wordDisplay');
    display.textContent = currentWord;
    display.style.color = '#dc2626';
    $('feedback').textContent = `Wrong — correct spelling: ${currentWord}`;
    $('feedback').className = 'feedback wrong';
  }
  saveFocus();
  updateStats();
  renderFocusList();
}

function checkAnswer() {
  if (!drillActive) return;
  const input = $('answerInput').value.trim().toLowerCase();
  if (!input) return;
  const isCorrect = input === currentWord;
  recordResult(isCorrect);
  // Advance after review time (configurable for wrong answers)
  const reviewMs = isCorrect
    ? 250
    : Math.round(parseFloat($('reviewSeconds').value || 3) * 1000);
  setTimeout(() => {
    if (drillActive) showWord();
  }, Math.max(200, reviewMs));
}

function startDrill() {
  if (!wordsReady) return;
  drillActive = true;
  correct = 0;
  total = 0;
  streak = 0;
  sessionStart = Date.now();
  $('startBtn').textContent = 'Stop Drill';
  $('startBtn').classList.remove('success');
  $('startBtn').classList.add('danger');
  showWord();
  updateStats();
}

function stopDrill() {
  drillActive = false;
  $('wordDisplay').textContent = 'Drill stopped';
  $('answerInput').disabled = true;
  $('startBtn').textContent = 'Start Drill';
  $('startBtn').classList.remove('danger');
  $('startBtn').classList.add('success');
  $('feedback').textContent = '';
}

// ---------- Focus list UI ----------

function renderFocusList() {
  const list = $('focusList');
  const entries = Object.entries(focusWords)
    .sort((a, b) => (b[1].missCount || 0) - (a[1].missCount || 0));
  list.replaceChildren();
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No focus words yet. Miss some in the drill or add your own!';
    list.append(li);
    return;
  }
  for (const [word, data] of entries) {
    const li = document.createElement('li');
    li.className = 'focus-item' + (data.missCount >= 3 ? ' high' : '');

    const info = document.createElement('div');
    const wordEl = document.createElement('div');
    wordEl.className = 'focus-word';
    wordEl.textContent = word;
    const meta = document.createElement('div');
    meta.className = 'focus-meta';
    meta.textContent = `Missed ${data.missCount || 0}× · Streak ${data.correctStreak || 0}`;
    info.append(wordEl, meta);

    const actions = document.createElement('div');
    actions.className = 'focus-actions';
    const editBtn = document.createElement('button');
    editBtn.className = 'secondary';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => editFocusWord(word));
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'danger';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => deleteFocusWord(word));
    actions.append(editBtn, deleteBtn);

    li.append(info, actions);
    list.append(li);
  }
}

function editFocusWord(oldWord) {
  const newWord = prompt('Update spelling for this focus word:', oldWord);
  if (newWord && newWord.trim() && newWord.trim().toLowerCase() !== oldWord) {
    const clean = newWord.trim().toLowerCase();
    focusWords[clean] = focusWords[oldWord] || { missCount: 1, correctStreak: 0 };
    delete focusWords[oldWord];
    saveFocus();
    renderFocusList();
  }
}

function deleteFocusWord(word) {
  if (confirm(`Remove "${word}" from focus list?`)) {
    delete focusWords[word];
    saveFocus();
    renderFocusList();
  }
}

function addCustomWord() {
  const input = $('newWordInput');
  const word = input.value.trim().toLowerCase();
  if (!word) return;
  if (!focusWords[word]) {
    focusWords[word] = { missCount: 1, correctStreak: 0, lastPracticed: Date.now() };
  } else {
    focusWords[word].missCount = (focusWords[word].missCount || 0) + 1;
  }
  saveFocus();
  input.value = '';
  renderFocusList();
}

// ---------- Event listeners ----------

$('startBtn').addEventListener('click', () => {
  if (drillActive) stopDrill();
  else startDrill();
});
$('speakBtn').addEventListener('click', () => {
  if (currentWord) speak(currentWord);
});
$('answerInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') checkAnswer();
});
$('addWordBtn').addEventListener('click', addCustomWord);
$('newWordInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addCustomWord();
});
$('clearFocusBtn').addEventListener('click', () => {
  if (confirm('Clear all focus words? This cannot be undone.')) {
    focusWords = {};
    saveFocus();
    renderFocusList();
  }
});
$('challengeToggle').addEventListener('change', updateWordCount);

// Tabs
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    $(tab.dataset.tab).classList.add('active');
    if (tab.dataset.tab === 'focus') {
      loadFocus();
      renderFocusList();
    }
  });
});

$('gradeSelect').addEventListener('change', (e) => {
  currentGrade = e.target.value;
  localStorage.setItem('spellingGrade', currentGrade);
  loadFocus();
  renderFocusList();
  if (drillActive) stopDrill();
  $('wordDisplay').textContent = 'Grade changed — ready';
  loadGradeWords(currentGrade);
});

$('celebrateToggle').checked = localStorage.getItem('celebrateOn') !== 'false';
$('celebrateToggle').addEventListener('change', (e) => {
  localStorage.setItem('celebrateOn', e.target.checked ? 'true' : 'false');
});

// ---------- Start up ----------

$('gradeSelect').value = currentGrade;
loadFocus();
renderFocusList();
updateStats();
loadGradeWords(currentGrade);
