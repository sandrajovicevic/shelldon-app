(function () {
  'use strict';

  // ---------- DOM ----------
  var shellWrap = document.getElementById('shellWrap');
  var shellFigure = document.getElementById('shellFigure');
  var bubble = document.getElementById('bubble');
  var bubbleText = document.getElementById('bubbleText');
  var clawCardText = document.getElementById('clawCardText');
  var clawAside = document.getElementById('clawAside');
  var countdownWrap = document.getElementById('countdownWrap');
  var countdownFill = document.getElementById('countdownFill');
  var countdownCaption = document.getElementById('countdownCaption');
  var countdownDigits = document.getElementById('countdownDigits');
  var postActions = document.getElementById('postActions');
  var didItBtn = document.getElementById('didItBtn');
  var skipBtn = document.getElementById('skipBtn');
  var rerollBtn = document.getElementById('rerollBtn');
  var optionInput = document.getElementById('optionInput');
  var addBtn = document.getElementById('addBtn');
  var chipsEl = document.getElementById('chips');
  var entryHint = document.getElementById('entryHint');
  var askBtn = document.getElementById('askBtn');
  var streakCount = document.getElementById('streakCount');
  var modeButtons = document.querySelectorAll('.mode-btn');
  var entrySection = document.getElementById('entry');
  var helpBtn = document.getElementById('helpBtn');
  var closeHelp = document.getElementById('closeHelp');
  var helpModal = document.getElementById('helpModal');
  var bellBtn = document.getElementById('bellBtn');
  var backupBtn = document.getElementById('backupBtn');
  var backupModal = document.getElementById('backupModal');
  var backupExport = document.getElementById('backupExport');
  var backupImport = document.getElementById('backupImport');
  var copyBackupBtn = document.getElementById('copyBackupBtn');
  var restoreBackupBtn = document.getElementById('restoreBackupBtn');
  var backupError = document.getElementById('backupError');
  var closeBackup = document.getElementById('closeBackup');
  var queueSection = document.getElementById('queueSection');
  var queueList = document.getElementById('queueList');
  var remindToggleBtn = document.getElementById('remindToggleBtn');
  var remindPanel = document.getElementById('remindPanel');
  var timeChips = document.querySelectorAll('#remindPanel .time-chip');
  var stepOneInput = document.getElementById('stepOneInput');

  // breakdown + focus
  var breakdownBtn = document.getElementById('breakdownBtn');
  var focusBtn = document.getElementById('focusBtn');
  var stepScene = document.getElementById('stepScene');
  var stepLabel = document.getElementById('stepLabel');
  var stepText = document.getElementById('stepText');
  var focusScene = document.getElementById('focusScene');
  var focusTaskEl = document.getElementById('focusTask');
  var focusLine = document.getElementById('focusLine');
  var breakdownPanel = document.getElementById('breakdownPanel');
  var breakdownPrompt = document.getElementById('breakdownPrompt');
  var starterChips = document.getElementById('starterChips');
  var stepInput = document.getElementById('stepInput');
  var stepSetBtn = document.getElementById('stepSetBtn');
  var stepActions = document.getElementById('stepActions');
  var stepDoneNextBtn = document.getElementById('stepDoneNextBtn');
  var stepFinishBtn = document.getElementById('stepFinishBtn');
  var breakdownQuitBtn = document.getElementById('breakdownQuitBtn');
  var focusPanel = document.getElementById('focusPanel');
  var focusChoose = document.getElementById('focusChoose');
  var focusRunning = document.getElementById('focusRunning');
  var focusPauseBtn = document.getElementById('focusPauseBtn');
  var focusDoneBtn = document.getElementById('focusDoneBtn');
  var focusGiveUpBtn = document.getElementById('focusGiveUpBtn');
  var focusQuitBtn = document.getElementById('focusQuitBtn');
  var focusChips = document.querySelectorAll('[data-focus]');

  var MAX_OPTIONS = 5;
  var MIN_OPTIONS = 2;
  var COMMIT_SECONDS = 10;
  var SNOOZE_MINUTES = 15;

  // Public by design (this is what "public" means for VAPID). Filled in after the
  // Worker is deployed -- see worker/wrangler.toml for the matching private key.
  var VAPID_PUBLIC_KEY = 'BDa0yzmp2vLuI7FJknJbX3K3LIiPQgs5lWNOhdsQihim92F3v5ChApv14pFGZIQiNX5XZHDNXiRkAEXJO8_rIQI';
  var WORKER_URL = 'https://shelldon-reminders.fairwolfmaiden.workers.dev';

  function isWorkerConfigured() {
    return WORKER_URL.indexOf('YOUR_SUBDOMAIN') === -1;
  }

  // ---------- Voice lines ----------
  var IDLE_PROMPTS = {
    task: "Give me something to work with. I can't read minds. I can barely read.",
    life: "What are we deciding today? Food, outfit, whatever. Just say it.",
  };

  var SHAKE_LINES = [
    'Hold on.', 'Processing your chaos.', "Don't rush art.", 'One second.', 'Thinking. Barely.',
  ];

  var REVEAL_PREFIXES = [
    'The Shell Has Spoken:', 'Fine. Decided:', "Here. It's:", 'Verdict:', 'The Shell Commands:',
  ];

  var REVEAL_ASIDES = [
    'Was that so hard?', "You're welcome.", "Don't overthink it now.", 'Go. Before you change your mind.', "That's it. That's the whole answer.",
  ];

  var REROLL_ASIDES = [
    "Fine. One more.", "Last time. I mean it.", "Okay, okay. Again:",
  ];

  var DID_IT_LINES = [
    "Look at you, functioning.", "See? Not so bad.", "Noted. Reluctantly impressed.", "Good. Next.",
  ];

  var SKIP_LINES = [
    "Didn't happen. Shocking. We'll try again later.", 'Skipped. The world keeps turning.', 'Noted. No judgment. Much.',
  ];

  var NOT_ENOUGH_LINES = [
    'Two options minimum. I need something to choose between.', "One option isn't a decision, that's just a plan.",
  ];

  function snoozeLine(count) {
    if (count <= 1) return "Fine. One more. I'm keeping a tally.";
    if (count === 2) return "That's two. I'm still counting.";
    return "That's " + count + " now. Impressive, in a concerning way.";
  }

  // ---------- State ----------
  var mode = 'task';
  var options = [];
  var lastPickIndex = -1;
  var rerollUsed = false;
  var countdownTimer = null;
  var phase = 'entry'; // entry -> deciding -> revealed -> locked
  var queueRefreshTimer = null;

  // ---------- Shell rendering ----------
  // Illustrated hero art. Only the idle pose exists today; other expression
  // states fall back to it until their art is added. Wiring is expression-aware
  // so dropping in hero-<state>.png later is all it'll take.
  var HERO_ART = {
    idle: 'assets/hero-idle.png',
    shake: 'assets/hero-idle.png',
    reveal: 'assets/hero-idle.png',
    annoyed: 'assets/hero-idle.png',
    fed_up: 'assets/hero-idle.png',
    pleased: 'assets/hero-idle.png',
  };
  var currentHeroSrc = null;

  function setShellState(state) {
    shellFigure.setAttribute('data-state', state);
    var src = HERO_ART[state] || HERO_ART.idle;
    if (src !== currentHeroSrc) {
      shellFigure.src = src;
      currentHeroSrc = src;
    }
  }

  // ---------- Audio (procedural chiptune, no assets) ----------
  var audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, startOffset, duration, type) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.value = freq;
    var t0 = ctx.currentTime + startOffset;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.12, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function playShakeSound() {
    tone(220, 0, 0.08);
    tone(180, 0.12, 0.08);
    tone(220, 0.24, 0.08);
    tone(180, 0.36, 0.08);
  }

  function playRevealSound() {
    tone(392, 0, 0.09);
    tone(494, 0.09, 0.09);
    tone(659, 0.18, 0.16);
  }

  function playClickSound() {
    tone(300, 0, 0.05, 'square');
  }

  function playDoneSound() {
    tone(523, 0, 0.08);
    tone(659, 0.08, 0.08);
    tone(784, 0.16, 0.2);
  }

  function playSkipSound() {
    tone(220, 0, 0.15, 'triangle');
  }

  // ---------- Streak (localStorage) ----------
  var STORE_KEY = 'shelldon_v1';

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function daysBetween(a, b) {
    var da = new Date(a + 'T00:00:00');
    var db = new Date(b + 'T00:00:00');
    return Math.round((db - da) / 86400000);
  }

  function applyDefaults(raw) {
    var s = (raw && typeof raw === 'object') ? raw : {};
    if (typeof s.streak !== 'number') s.streak = 0;
    if (!s.lastActive) s.lastActive = null;
    if (!Array.isArray(s.commitments)) s.commitments = [];
    if (typeof s.pushEnabled !== 'boolean') s.pushEnabled = false;
    if (!s.deviceId) {
      s.deviceId = (window.crypto && window.crypto.randomUUID)
        ? window.crypto.randomUUID()
        : (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
    }
    return s;
  }

  function loadStore() {
    var raw;
    try {
      var stored = localStorage.getItem(STORE_KEY);
      raw = stored ? JSON.parse(stored) : {};
    } catch (e) {
      raw = {};
    }
    return applyDefaults(raw);
  }

  function saveStore(store) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (e) {}
  }

  var store = loadStore();
  saveStore(store); // persists a freshly generated deviceId (or other migrated defaults) immediately

  function getDeviceId() { return store.deviceId; }

  // ---------- Backup / restore (no accounts -- just a copyable code) ----------
  function encodeBackup(s) {
    return window.btoa(unescape(encodeURIComponent(JSON.stringify(s))));
  }

  function decodeBackup(code) {
    var parsed = JSON.parse(decodeURIComponent(escape(window.atob(code.trim()))));
    if (!parsed || typeof parsed !== 'object') throw new Error('bad backup shape');
    return parsed;
  }

  function restoreFromBackup(code) {
    var parsed = decodeBackup(code); // throws on malformed input; caller handles the error
    var restored = applyDefaults(parsed);
    Object.keys(store).forEach(function (k) { delete store[k]; });
    Object.assign(store, restored);
    saveStore(store);
    bellBtn.classList.toggle('active', store.pushEnabled);
    renderStreak();
    resetToEntry();
    renderQueue();
  }

  (function reconcileStreakOnLoad() {
    if (store.lastActive) {
      var gap = daysBetween(store.lastActive, todayStr());
      if (gap > 1) {
        store.streak = 0;
        saveStore(store);
      }
    }
    renderStreak();
  })();

  function renderStreak() {
    streakCount.textContent = String(store.streak);
  }

  function registerActedOn() {
    var today = todayStr();
    if (store.lastActive === today) {
      // already counted today, no change
    } else if (store.lastActive && daysBetween(store.lastActive, today) === 1) {
      store.streak += 1;
      store.lastActive = today;
    } else {
      store.streak = 1;
      store.lastActive = today;
    }
    saveStore(store);
    renderStreak();
  }

  // ---------- Commitments & reminders ----------
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function computeDueAt(opts) {
    if (opts.mins) return Date.now() + opts.mins * 60000;
    var now = new Date();
    if (opts.preset === 'tonight') {
      if (now.getHours() >= 20) return Date.now() + 2 * 60 * 60000;
      var tonight = new Date();
      tonight.setHours(20, 0, 0, 0);
      return tonight.getTime();
    }
    if (opts.preset === 'tomorrow') {
      var tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(9, 0, 0, 0);
      return tomorrow.getTime();
    }
    return Date.now() + 60 * 60000;
  }

  function formatDueLabel(ms) {
    var d = new Date(ms);
    var now = new Date();
    var timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return timeStr;
    var tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    if (d.toDateString() === tomorrow.toDateString()) return 'tomorrow ' + timeStr;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + timeStr;
  }

  function minutesOverdue(dueAt) {
    return Math.floor((Date.now() - dueAt) / 60000);
  }

  function severityState(c) {
    var mins = minutesOverdue(c.dueAt);
    if (mins >= 120 || c.snoozeCount >= 3) return 'fed_up';
    return 'annoyed';
  }

  function getOverdueCommitments() {
    var now = Date.now();
    return store.commitments
      .filter(function (c) { return c.status === 'pending' && c.dueAt <= now; })
      .sort(function (a, b) { return a.dueAt - b.dueAt; });
  }

  function buildPushMessage(c) {
    var base = c.text + '.';
    if (c.stepOne) base += ' Step one: ' + c.stepOne + '.';
    return base + ' Still waiting.';
  }

  function postCommitmentToWorker(c) {
    if (!isWorkerConfigured() || !store.pushEnabled) return;
    fetch(WORKER_URL + '/commitments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: getDeviceId(), id: c.id, dueAt: c.dueAt, message: buildPushMessage(c) }),
    }).catch(function () {});
  }

  function cancelWorkerCommitment(id) {
    if (!isWorkerConfigured()) return;
    var url = WORKER_URL + '/commitments/' + encodeURIComponent(id) + '?deviceId=' + encodeURIComponent(getDeviceId());
    fetch(url, { method: 'DELETE' }).catch(function () {});
  }

  function refreshIdleFace() {
    if (phase !== 'entry') return;
    var overdue = getOverdueCommitments();
    if (overdue.length === 0) {
      setShellState('idle');
      return;
    }
    var worst = overdue[0];
    overdue.forEach(function (c) {
      if (severityState(c) === 'fed_up') worst = c;
    });
    setShellState(severityState(worst));
  }

  function resolveQueueItem(id, status) {
    var c = store.commitments.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    c.status = status;
    saveStore(store);
    cancelWorkerCommitment(id);
    if (status === 'done') {
      registerActedOn();
      setBubble(pick(DID_IT_LINES), true);
      playDoneSound();
    } else {
      setBubble(pick(SKIP_LINES), true);
      playSkipSound();
    }
    renderQueue();
  }

  function snoozeQueueItem(id) {
    var c = store.commitments.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    c.dueAt = Date.now() + SNOOZE_MINUTES * 60000;
    c.snoozeCount = (c.snoozeCount || 0) + 1;
    saveStore(store);
    postCommitmentToWorker(c);
    setBubble(snoozeLine(c.snoozeCount), true);
    playClickSound();
    renderQueue();
  }

  function renderQueue() {
    var overdue = getOverdueCommitments();
    queueList.innerHTML = '';
    if (overdue.length === 0) {
      queueSection.classList.add('hidden');
      refreshIdleFace();
      return;
    }
    queueSection.classList.remove('hidden');
    overdue.forEach(function (c) {
      var li = document.createElement('li');
      li.className = 'queue-item';

      var textP = document.createElement('p');
      textP.className = 'queue-item-text';
      textP.textContent = c.text + (c.stepOne ? ' — step one: ' + c.stepOne : '');

      var metaP = document.createElement('p');
      metaP.className = 'queue-item-meta';
      var mins = minutesOverdue(c.dueAt);
      var overdueLabel = mins < 60 ? mins + 'm overdue' : Math.floor(mins / 60) + 'h overdue';
      metaP.textContent = overdueLabel + (c.snoozeCount > 0 ? ' · snoozed ' + c.snoozeCount + 'x' : '');

      var actions = document.createElement('div');
      actions.className = 'queue-item-actions';

      var doneBtn = document.createElement('button');
      doneBtn.className = 'pixel-btn';
      doneBtn.textContent = '✅ DONE';
      doneBtn.addEventListener('click', function () { resolveQueueItem(c.id, 'done'); });

      var snoozeBtn = document.createElement('button');
      snoozeBtn.className = 'pixel-btn';
      snoozeBtn.textContent = '😴 +15M';
      snoozeBtn.addEventListener('click', function () { snoozeQueueItem(c.id); });

      var skipBtnQ = document.createElement('button');
      skipBtnQ.className = 'pixel-btn';
      skipBtnQ.textContent = '⏭';
      skipBtnQ.addEventListener('click', function () { resolveQueueItem(c.id, 'skipped'); });

      actions.appendChild(doneBtn);
      actions.appendChild(snoozeBtn);
      actions.appendChild(skipBtnQ);
      li.appendChild(textP);
      li.appendChild(metaP);
      li.appendChild(actions);
      queueList.appendChild(li);
    });
    refreshIdleFace();
  }

  function scheduleReminder(opts) {
    if (phase !== 'revealed' && phase !== 'locked') return;
    if (lastPickIndex < 0 || !options[lastPickIndex]) return;

    var dueAt = computeDueAt(opts);
    var c = {
      id: uid(),
      text: options[lastPickIndex],
      stepOne: stepOneInput.value.trim() || null,
      dueAt: dueAt,
      createdAt: Date.now(),
      status: 'pending',
      snoozeCount: 0,
    };
    store.commitments.push(c);
    saveStore(store);
    postCommitmentToWorker(c);

    clearInterval(countdownTimer);
    setBubble("Fine. I'll bug you at " + formatDueLabel(dueAt) + '.', true);
    playClickSound();
    postActions.classList.add('hidden');
    countdownWrap.classList.add('hidden');
    remindPanel.classList.add('hidden');
    remindToggleBtn.classList.remove('active');
    stepOneInput.value = '';
    setTimeout(function () { resetToEntry(); renderQueue(); }, 1400);
  }

  // ---------- Push subscription ----------
  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var rawData = window.atob(base64);
    var outputArray = new Uint8Array(rawData.length);
    for (var i = 0; i < rawData.length; i++) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  function isIOSDevice() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isInstalledStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function subscribePush() {
    if (isIOSDevice() && !isInstalledStandalone()) {
      setBubble("Install me first: tap Share, then \"Add to Home Screen.\" Reopen me from there and I'll be ready to nudge you.", false);
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      if (isIOSDevice()) {
        setBubble("Your iOS version is too old for this. Update to iOS 16.4+ for reminders.", false);
      } else {
        setBubble("Your browser won't do push. Noted. Moving on.", false);
      }
      return;
    }
    if (!isWorkerConfigured()) {
      setBubble("Reminders aren't wired up yet. Ask again later.", false);
      return;
    }
    Notification.requestPermission().then(function (permission) {
      if (permission !== 'granted') {
        setBubble('Fine. Be that way. No nudges then.', false);
        return;
      }
      navigator.serviceWorker.ready
        .then(function (reg) {
          return reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
          });
        })
        .then(function (sub) {
          return fetch(WORKER_URL + '/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceId: getDeviceId(), subscription: sub }),
          });
        })
        .then(function () {
          store.pushEnabled = true;
          saveStore(store);
          bellBtn.classList.add('active');
          setBubble("Fine. I'll bug you when it's time. Don't make me regret this.", false);
        })
        .catch(function () {
          setBubble('Something broke setting that up. Try again in a bit.', false);
        });
    });
  }

  // ---------- Helpers ----------
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  // The CRT screen shows exactly one of: plain text, the claw card,
  // a breakdown step, or the focus sprint.
  function setScreenMode(mode) {
    bubble.classList.remove('card-mode', 'step-mode', 'focus-mode');
    if (mode === 'card') bubble.classList.add('card-mode');
    else if (mode === 'step') bubble.classList.add('step-mode');
    else if (mode === 'focus') bubble.classList.add('focus-mode');
  }

  function setBubble(text, isVerdict) {
    setScreenMode('text');
    bubbleText.textContent = text;
    bubble.classList.toggle('verdict', !!isVerdict);
  }

  // Reveal: the claw drops in holding a card with the picked task.
  function showCard(choice, asideText) {
    clawCardText.textContent = choice;
    clawAside.textContent = asideText;
    bubble.classList.add('verdict');
    setScreenMode('text'); // reset so the drop animation restarts even on a re-roll
    void bubble.offsetWidth;
    setScreenMode('card');
  }

  function updateAskAvailability() {
    askBtn.disabled = options.length < MIN_OPTIONS;
    if (options.length >= MAX_OPTIONS) {
      optionInput.disabled = true;
      addBtn.disabled = true;
      entryHint.textContent = 'That’s enough options. Ask the shell already.';
    } else {
      optionInput.disabled = false;
      addBtn.disabled = false;
      entryHint.textContent = options.length < MIN_OPTIONS
        ? 'Add ' + (MIN_OPTIONS - options.length) + ' more to unlock the shell.'
        : 'Add up to ' + (MAX_OPTIONS - options.length) + ' more, or just ask.';
    }
  }

  function renderChips() {
    chipsEl.innerHTML = '';
    options.forEach(function (opt, i) {
      var li = document.createElement('li');
      li.className = 'chip';
      var span = document.createElement('span');
      span.textContent = opt;
      var btn = document.createElement('button');
      btn.textContent = '✕';
      btn.setAttribute('aria-label', 'Remove ' + opt);
      btn.addEventListener('click', function () {
        options.splice(i, 1);
        renderChips();
        updateAskAvailability();
      });
      li.appendChild(span);
      li.appendChild(btn);
      chipsEl.appendChild(li);
    });
    updateAskAvailability();
  }

  function resetToEntry() {
    phase = 'entry';
    options = [];
    lastPickIndex = -1;
    rerollUsed = false;
    renderChips();
    countdownWrap.classList.add('hidden');
    postActions.classList.add('hidden');
    remindPanel.classList.add('hidden');
    remindToggleBtn.classList.remove('active');
    shellWrap.classList.remove('awaiting-commit');
    breakdownPanel.classList.add('hidden');
    focusPanel.classList.add('hidden');
    endFocusCleanup();
    stepOneInput.value = '';
    entrySection.classList.remove('hidden');
    setBubble(IDLE_PROMPTS[mode], false);
    clearInterval(countdownTimer);
    refreshIdleFace();
  }

  // ---------- Core decide flow ----------
  function addOption() {
    var val = optionInput.value.trim();
    if (!val) return;
    if (options.length >= MAX_OPTIONS) return;
    if (options.some(function (o) { return o.toLowerCase() === val.toLowerCase(); })) {
      optionInput.value = '';
      return;
    }
    options.push(val);
    optionInput.value = '';
    renderChips();
    optionInput.focus();
  }

  function askShelldon() {
    if (phase === 'deciding') return;
    if (options.length < MIN_OPTIONS) {
      setBubble(pick(NOT_ENOUGH_LINES), false);
      return;
    }
    if (phase === 'revealed' || phase === 'locked') return; // resolve current one first

    phase = 'deciding';
    ensureAudio();
    setShellState('shake');
    setBubble(pick(SHAKE_LINES), false);
    entrySection.classList.add('hidden');
    shellWrap.classList.remove('revealing');
    shellWrap.classList.add('shaking');
    playShakeSound();
    if (navigator.vibrate) navigator.vibrate([30, 40, 30, 40, 30]);

    setTimeout(function () { reveal(false); }, 620);
  }

  function reveal(isReroll) {
    shellWrap.classList.remove('shaking');
    var idx = Math.floor(Math.random() * options.length);
    if (isReroll && options.length > 1) {
      while (idx === lastPickIndex) idx = Math.floor(Math.random() * options.length);
    }
    lastPickIndex = idx;
    var choice = options[idx];

    var aside = isReroll ? pick(REROLL_ASIDES) : pick(REVEAL_ASIDES);
    showCard(choice, aside);
    setShellState('reveal');
    shellWrap.classList.add('revealing');
    playRevealSound();

    phase = 'revealed';
    shellWrap.classList.add('awaiting-commit');
    postActions.classList.remove('hidden');
    didItBtn.disabled = false;
    skipBtn.disabled = false;
    rerollBtn.disabled = rerollUsed;
    rerollBtn.title = rerollUsed ? "No. You asked, I answered. We're done here." : '';
    remindPanel.classList.add('hidden');
    remindToggleBtn.classList.remove('active');
    stepOneInput.value = '';
    startCountdown();
  }

  function startCountdown() {
    clearInterval(countdownTimer);
    countdownWrap.classList.remove('hidden');
    var remaining = COMMIT_SECONDS;
    countdownFill.style.width = '100%';
    countdownFill.style.background = '';
    countdownCaption.textContent = 'LOCK IT IN';
    countdownDigits.textContent = String(remaining).padStart(2, '0');
    countdownDigits.classList.remove('led-locked');

    countdownTimer = setInterval(function () {
      remaining -= 1;
      var pct = Math.max(0, (remaining / COMMIT_SECONDS) * 100);
      countdownFill.style.width = pct + '%';
      if (remaining <= 0) {
        clearInterval(countdownTimer);
        phase = 'locked';
        countdownCaption.textContent = 'LOCKED IN';
        countdownDigits.textContent = '--';
        countdownDigits.classList.add('led-locked');
        countdownFill.style.background = 'var(--led)';
        rerollBtn.disabled = true;
        rerollBtn.title = 'Too late for that.';
        setShellState('idle');
      } else {
        countdownDigits.textContent = String(remaining).padStart(2, '0');
      }
    }, 1000);
  }

  function handleReroll() {
    if (!shellWrap.classList.contains('awaiting-commit')) return;
    if (rerollUsed || rerollBtn.disabled) return;
    rerollUsed = true;
    playClickSound();
    reveal(true);
  }

  function handleDidIt() {
    if (!shellWrap.classList.contains('awaiting-commit')) return;
    clearInterval(countdownTimer);
    shellWrap.classList.remove('awaiting-commit');
    registerActedOn();
    setShellState('pleased');
    setBubble(pick(DID_IT_LINES), true);
    playDoneSound();
    postActions.classList.add('hidden');
    countdownWrap.classList.add('hidden');
    setTimeout(resetToEntry, 1400);
  }

  function handleSkip() {
    if (!shellWrap.classList.contains('awaiting-commit')) return;
    clearInterval(countdownTimer);
    shellWrap.classList.remove('awaiting-commit');
    setShellState('annoyed');
    setBubble(pick(SKIP_LINES), true);
    playSkipSound();
    postActions.classList.add('hidden');
    countdownWrap.classList.add('hidden');
    setTimeout(resetToEntry, 1400);
  }

  // ---------- Breakdown (one step at a time) ----------
  var STARTER_STEPS = [
    'Gather what you need',
    'Clear a space to work',
    'Do the ugliest 2 minutes',
    'Just open/find the thing',
    'Set a 5-min timer and start',
    'Put your phone across the room',
    'Write the very first sentence',
    'Stand up and walk to it',
  ];
  var NEXT_STEP_PROMPTS = [
    "Good. What's the next tiny move?",
    'One down. Next smallest thing?',
    "Keep going. What's next?",
    "Don't stop now. Next step?",
  ];
  var BREAKDOWN_DONE = [
    'You did the whole thing. Look at you.', 'Finished. I had my doubts.', 'Done. One step at a time. Told you.',
  ];
  var currentChoice = function () { return (lastPickIndex >= 0 && options[lastPickIndex]) || 'this'; };
  var stepCount = 1;

  function shuffle(arr) { return arr.slice().sort(function () { return Math.random() - 0.5; }); }

  function renderStarterChips(first) {
    starterChips.innerHTML = '';
    shuffle(STARTER_STEPS).slice(0, 4).forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'starter-chip';
      b.type = 'button';
      b.textContent = s;
      b.addEventListener('click', function () { setStep(s); });
      starterChips.appendChild(b);
    });
  }

  function leaveRevealForTool() {
    clearInterval(countdownTimer);
    shellWrap.classList.remove('awaiting-commit');
    countdownWrap.classList.add('hidden');
    postActions.classList.add('hidden');
    remindPanel.classList.add('hidden');
    remindToggleBtn.classList.remove('active');
  }

  function enterBreakdown() {
    if (phase !== 'revealed' && phase !== 'locked') return;
    phase = 'breakdown';
    leaveRevealForTool();
    focusPanel.classList.add('hidden');
    stepCount = 1;
    breakdownPrompt.textContent = "What's the very first move on “" + currentChoice() + "”? Pick one or tell me.";
    renderStarterChips(true);
    stepInput.value = '';
    stepActions.classList.add('hidden');
    stepLabel.textContent = 'STEP 1';
    stepText.textContent = 'Pick a first move below ↓';
    setScreenMode('step');
    bubble.classList.add('verdict');
    breakdownPanel.classList.remove('hidden');
    setShellState('idle');
  }

  function setStep(text) {
    text = (text || '').trim();
    if (!text) return;
    stepText.textContent = '→ ' + text;
    stepInput.value = '';
    stepActions.classList.remove('hidden');
    playClickSound();
  }

  function stepNext() {
    stepCount += 1;
    stepLabel.textContent = 'STEP ' + stepCount;
    stepText.textContent = 'Pick the next move below ↓';
    breakdownPrompt.textContent = pick(NEXT_STEP_PROMPTS);
    renderStarterChips(false);
    stepInput.value = '';
    stepActions.classList.add('hidden');
    playClickSound();
  }

  function stepFinish() {
    registerActedOn();
    setShellState('pleased');
    breakdownPanel.classList.add('hidden');
    setBubble(pick(BREAKDOWN_DONE), true);
    playDoneSound();
    setTimeout(resetToEntry, 1500);
  }

  function quitToReveal() {
    breakdownPanel.classList.add('hidden');
    focusPanel.classList.add('hidden');
    endFocusCleanup();
    phase = 'revealed';
    setScreenMode('card');
    postActions.classList.remove('hidden');
    shellWrap.classList.add('awaiting-commit');
    setShellState('reveal');
  }

  // ---------- Body-doubling focus sprint ----------
  var FOCUS_START = [
    "I'm right here. Go.", "Clock's running. So are you.", "No tabs. No snacks. Just this.", "Start. I'm watching. Fondly.",
  ];
  var FOCUS_HALFWAY = [
    'Halfway. Don’t you dare open another tab.', 'Still here. Still going. Good.', 'Halfway there. Keep moving.',
  ];
  var FOCUS_NUDGES = [
    'Eyes on it.', 'Still with me?', 'Keep going.', 'Almost. Hold on.',
  ];
  var FOCUS_END = [
    "Time. Did you actually do it?", "That's the buzzer. Well?", "Time's up. Progress?",
  ];
  var FOCUS_DONE = [
    'Look at you, functioning.', 'See? Body doubling works.', 'Good. That wasn’t so bad.',
  ];
  var FOCUS_GIVEUP = [
    'Fine. We stop. No drama.', 'Okay. Rest. Try again later.', 'Stopped. The world keeps turning.',
  ];
  var focusState = { remaining: 0, duration: 0, timer: null, paused: false, ended: false, lastFrac: 0 };

  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function enterFocus() {
    if (phase !== 'revealed' && phase !== 'locked') return;
    phase = 'focus';
    leaveRevealForTool();
    breakdownPanel.classList.add('hidden');
    focusScene.classList.remove('done');
    focusTaskEl.textContent = currentChoice();
    focusLine.textContent = 'How long are we sitting here?';
    setScreenMode('focus');
    bubble.classList.add('verdict');
    focusChoose.classList.remove('hidden');
    focusRunning.classList.add('hidden');
    focusPanel.classList.remove('hidden');
    setShellState('idle');
  }

  function renderFocusDigits() {
    countdownCaption.textContent = focusState.ended ? "TIME'S UP" : 'FOCUS';
    countdownDigits.textContent = fmtTime(Math.max(0, focusState.remaining));
    countdownDigits.classList.add('led-time');
    countdownDigits.classList.toggle('led-locked', focusState.ended);
  }

  function startSprint(mins) {
    focusChoose.classList.add('hidden');
    focusRunning.classList.remove('hidden');
    focusState = { remaining: mins * 60, duration: mins * 60, timer: null, paused: false, ended: false, lastFrac: 0 };
    focusPauseBtn.textContent = '⏸ PAUSE';
    focusScene.classList.remove('done');
    focusLine.textContent = pick(FOCUS_START);
    countdownWrap.classList.remove('hidden');
    renderFocusDigits();
    ensureAudio();
    tone(392, 0, 0.1); tone(523, 0.1, 0.14);
    if (navigator.vibrate) navigator.vibrate(30);
    focusState.timer = setInterval(focusTick, 1000);
  }

  function focusTick() {
    if (focusState.paused || focusState.ended) return;
    focusState.remaining -= 1;
    if (focusState.remaining <= 0) { endFocusTimer(); return; }
    renderFocusDigits();
    var frac = 1 - focusState.remaining / focusState.duration;
    if (focusState.lastFrac < 0.5 && frac >= 0.5) focusLine.textContent = pick(FOCUS_HALFWAY);
    else if (focusState.lastFrac < 0.25 && frac >= 0.25) focusLine.textContent = pick(FOCUS_NUDGES);
    else if (focusState.lastFrac < 0.8 && frac >= 0.8) focusLine.textContent = pick(FOCUS_NUDGES);
    focusState.lastFrac = frac;
  }

  function endFocusTimer() {
    focusState.ended = true;
    clearInterval(focusState.timer);
    focusState.remaining = 0;
    renderFocusDigits();
    focusScene.classList.add('done');
    focusLine.textContent = pick(FOCUS_END);
    focusPauseBtn.textContent = '➕ 5 MORE';
    playDoneSound();
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
  }

  function endFocusCleanup() {
    clearInterval(focusState.timer);
    countdownWrap.classList.add('hidden');
    countdownDigits.classList.remove('led-time', 'led-locked');
    focusScene.classList.remove('done');
  }

  function focusPauseOrExtend() {
    if (focusState.ended) {
      // "+5 more" after the buzzer
      focusState.remaining = 5 * 60;
      focusState.duration += 5 * 60;
      focusState.ended = false;
      focusState.lastFrac = 1;
      focusScene.classList.remove('done');
      focusPauseBtn.textContent = '⏸ PAUSE';
      focusLine.textContent = 'Fine. Five more.';
      renderFocusDigits();
      focusState.timer = setInterval(focusTick, 1000);
      return;
    }
    focusState.paused = !focusState.paused;
    focusPauseBtn.textContent = focusState.paused ? '▶ RESUME' : '⏸ PAUSE';
    if (focusState.paused) focusLine.textContent = "Paused. I'll wait. Not forever.";
    else focusLine.textContent = pick(FOCUS_NUDGES);
  }

  function focusDone() {
    endFocusCleanup();
    focusPanel.classList.add('hidden');
    registerActedOn();
    setShellState('pleased');
    setBubble(pick(FOCUS_DONE), true);
    playDoneSound();
    setTimeout(resetToEntry, 1500);
  }

  function focusGiveUp() {
    endFocusCleanup();
    focusPanel.classList.add('hidden');
    setShellState('annoyed');
    setBubble(pick(FOCUS_GIVEUP), true);
    playSkipSound();
    setTimeout(resetToEntry, 1500);
  }

  // ---------- Wire up ----------
  addBtn.addEventListener('click', addOption);
  optionInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addOption(); }
  });

  askBtn.addEventListener('click', askShelldon);
  shellWrap.addEventListener('click', askShelldon);

  didItBtn.addEventListener('click', handleDidIt);
  skipBtn.addEventListener('click', handleSkip);
  rerollBtn.addEventListener('click', handleReroll);

  breakdownBtn.addEventListener('click', enterBreakdown);
  focusBtn.addEventListener('click', enterFocus);
  stepSetBtn.addEventListener('click', function () { setStep(stepInput.value); });
  stepInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); setStep(stepInput.value); } });
  stepDoneNextBtn.addEventListener('click', stepNext);
  stepFinishBtn.addEventListener('click', stepFinish);
  breakdownQuitBtn.addEventListener('click', quitToReveal);
  focusChips.forEach(function (btn) {
    btn.addEventListener('click', function () { startSprint(parseInt(btn.getAttribute('data-focus'), 10)); });
  });
  focusPauseBtn.addEventListener('click', focusPauseOrExtend);
  focusDoneBtn.addEventListener('click', focusDone);
  focusGiveUpBtn.addEventListener('click', focusGiveUp);
  focusQuitBtn.addEventListener('click', quitToReveal);

  modeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      mode = btn.getAttribute('data-mode');
      modeButtons.forEach(function (b) {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      });
      resetToEntry();
    });
  });

  helpBtn.addEventListener('click', function () { helpModal.classList.remove('hidden'); });
  closeHelp.addEventListener('click', function () { helpModal.classList.add('hidden'); });
  helpModal.addEventListener('click', function (e) { if (e.target === helpModal) helpModal.classList.add('hidden'); });

  backupBtn.addEventListener('click', function () {
    backupExport.value = encodeBackup(store);
    backupImport.value = '';
    backupError.classList.add('hidden');
    backupModal.classList.remove('hidden');
  });
  closeBackup.addEventListener('click', function () { backupModal.classList.add('hidden'); });
  backupModal.addEventListener('click', function (e) { if (e.target === backupModal) backupModal.classList.add('hidden'); });

  copyBackupBtn.addEventListener('click', function () {
    var restoreLabel = copyBackupBtn.textContent;
    function flash(label) {
      copyBackupBtn.textContent = label;
      setTimeout(function () { copyBackupBtn.textContent = restoreLabel; }, 1500);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(backupExport.value).then(function () { flash('COPIED!'); }).catch(function () {
        backupExport.select();
        flash('SELECTED -- PRESS CTRL+C');
      });
    } else {
      backupExport.select();
      flash('SELECTED -- PRESS CTRL+C');
    }
  });

  restoreBackupBtn.addEventListener('click', function () {
    try {
      restoreFromBackup(backupImport.value);
      backupError.classList.add('hidden');
      backupModal.classList.add('hidden');
      setBubble("Fine. You're all caught up again.", false);
    } catch (e) {
      backupError.classList.remove('hidden');
    }
  });

  remindToggleBtn.addEventListener('click', function () {
    var willShow = remindPanel.classList.contains('hidden');
    remindPanel.classList.toggle('hidden', !willShow);
    remindToggleBtn.classList.toggle('active', willShow);
  });

  timeChips.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var mins = btn.getAttribute('data-mins');
      var preset = btn.getAttribute('data-preset');
      scheduleReminder(mins ? { mins: parseInt(mins, 10) } : { preset: preset });
    });
  });

  bellBtn.addEventListener('click', subscribePush);

  // ---------- Init ----------
  setBubble(IDLE_PROMPTS[mode], false);
  updateAskAvailability();
  if (store.pushEnabled) bellBtn.classList.add('active');
  renderQueue();
  queueRefreshTimer = setInterval(renderQueue, 30000);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('service-worker.js').catch(function () {});
    });
  }
})();
