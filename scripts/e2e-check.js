// Quick golden-path smoke test using the pre-installed Chromium.
// Not a permanent test suite -- just a manual verification driver.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = 8934;

const MIME = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
};

const server = http.createServer((req, res) => {
  let filePath = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (filePath.endsWith('/')) filePath = path.join(filePath, 'index.html');
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

(async () => {
  await new Promise((resolve) => server.listen(PORT, resolve));
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
  const context = await browser.newContext({ viewport: { width: 420, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push('pageerror: ' + err.message));

  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-1-idle.png') });

  // add three options
  for (const opt of ['Laundry', 'Emails', 'Walk the dog']) {
    await page.fill('#optionInput', opt);
    await page.click('#addBtn');
  }
  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-2-options.png') });

  const askDisabled = await page.getAttribute('#askBtn', 'disabled');
  console.log('askBtn disabled after 3 options (expect null):', askDisabled);

  await page.click('#askBtn');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-3-shaking.png') });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-4-reveal.png') });

  const bubble = await page.textContent('#clawCardText');
  console.log('claw card task:', bubble);
  const cardMode = await page.getAttribute('#bubble', 'class');
  console.log('screen in card-mode at reveal (should contain card-mode):', cardMode);

  const postActionsHidden = await page.getAttribute('#postActions', 'class');
  console.log('postActions class (should not contain hidden):', postActionsHidden);

  // reroll once
  await page.click('#rerollBtn');
  await page.waitForTimeout(200);
  const bubbleAfterReroll = await page.textContent('#clawCardText');
  console.log('claw card task after reroll:', bubbleAfterReroll);
  const rerollDisabled = await page.getAttribute('#rerollBtn', 'disabled');
  console.log('rerollBtn disabled after use (expect "" or "disabled"):', rerollDisabled);

  // mark done -> check streak increments
  const streakBefore = await page.textContent('#streakCount');
  await page.click('#didItBtn');
  await page.waitForTimeout(1600); // resets after 1.4s
  const streakAfter = await page.textContent('#streakCount');
  console.log('streak before/after Did it:', streakBefore, '->', streakAfter);

  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-5-after-reset.png') });

  // entry should be reset
  const chipCount = await page.$$eval('#chips .chip', (els) => els.length);
  console.log('chips after reset (expect 0):', chipCount);

  // switch mode
  await page.click('[data-mode="life"]');
  const idleText = await page.textContent('#bubbleText');
  console.log('life mode idle prompt:', idleText);
  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-6-life-mode.png') });

  // localStorage persistence check via reload
  await page.reload();
  const streakPersisted = await page.textContent('#streakCount');
  console.log('streak persisted after reload:', streakPersisted);

  // ---- Remind flow: schedule a reminder for the current decision ----
  await page.click('[data-mode="task"]');
  for (const opt of ['Dishes', 'Vacuum']) {
    await page.fill('#optionInput', opt);
    await page.click('#addBtn');
  }
  await page.click('#askBtn');
  await page.waitForTimeout(900);
  await page.click('#remindToggleBtn');
  await page.fill('#stepOneInput', 'open the dishwasher');
  await page.click('[data-mins="15"]');
  await page.waitForTimeout(1600); // resets after 1.4s
  const bubbleAfterRemind = await page.textContent('#bubbleText');
  console.log('bubble after scheduling reminder:', bubbleAfterRemind);
  const commitmentsAfterSchedule = await page.evaluate(() => JSON.parse(localStorage.getItem('shelldon_v1')).commitments.length);
  console.log('commitments stored after scheduling (expect 1):', commitmentsAfterSchedule);

  // ---- Inject an overdue commitment directly (avoids waiting real minutes) ----
  await page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem('shelldon_v1'));
    store.commitments = [{
      id: 'overdue-test-1',
      text: 'Reply to emails',
      stepOne: null,
      dueAt: Date.now() - 10 * 60000, // 10 min overdue -> expect 'annoyed'
      createdAt: Date.now() - 20 * 60000,
      status: 'pending',
      snoozeCount: 0,
    }];
    localStorage.setItem('shelldon_v1', JSON.stringify(store));
  });
  await page.reload();
  await page.waitForTimeout(200);

  const queueVisible = await page.getAttribute('#queueSection', 'class');
  console.log('queue section class after overdue injected (should not contain hidden):', queueVisible);
  const queueItemCount = await page.$$eval('#queueList .queue-item', (els) => els.length);
  console.log('queue item count (expect 1):', queueItemCount);
  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-7-overdue-queue.png') });

  // snooze it, confirm dueAt pushed out and count incremented
  await page.click('.queue-item-actions >> text=😴 +15M');
  await page.waitForTimeout(200);
  const afterSnooze = await page.evaluate(() => JSON.parse(localStorage.getItem('shelldon_v1')).commitments[0]);
  console.log('after snooze -> snoozeCount (expect 1), dueAt in future (expect true):', afterSnooze.snoozeCount, afterSnooze.dueAt > Date.now());
  const queueHiddenAfterSnooze = await page.getAttribute('#queueSection', 'class');
  console.log('queue section class after snoozing the only item (expect hidden):', queueHiddenAfterSnooze);

  // inject a heavily-overdue + repeatedly-snoozed commitment -> expect 'fed_up' face
  await page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem('shelldon_v1'));
    store.commitments = [{
      id: 'overdue-test-2',
      text: 'Call the dentist',
      stepOne: null,
      dueAt: Date.now() - 3 * 60 * 60000, // 3 hours overdue
      createdAt: Date.now() - 4 * 60 * 60000,
      status: 'pending',
      snoozeCount: 4,
    }];
    localStorage.setItem('shelldon_v1', JSON.stringify(store));
  });
  await page.reload();
  await page.waitForTimeout(200);
  const heroSrc = await page.getAttribute('#shellFigure', 'src');
  console.log('hero image present for fed_up state (src ends with .png):', /\.png$/.test(heroSrc));
  await page.screenshot({ path: path.join(ROOT, 'scripts', 'shot-8-fedup-face.png') });

  // resolve it via Done -> streak should increment, queue should clear
  const streakBeforeQueueDone = await page.textContent('#streakCount');
  await page.click('.queue-item-actions >> text=✅ DONE');
  await page.waitForTimeout(200);
  const streakAfterQueueDone = await page.textContent('#streakCount');
  console.log('streak before/after resolving overdue item via Done:', streakBeforeQueueDone, '->', streakAfterQueueDone);
  const queueHiddenAfterDone = await page.getAttribute('#queueSection', 'class');
  console.log('queue section class after resolving last item (expect hidden):', queueHiddenAfterDone);

  // ---- Backup / restore round trip ----
  const streakBeforeBackup = await page.textContent('#streakCount');
  await page.click('#backupBtn');
  await page.waitForTimeout(100);
  const backupCode = await page.inputValue('#backupExport');
  console.log('backup code generated (non-empty):', backupCode.length > 0);

  await page.click('#copyBackupBtn');
  await page.waitForTimeout(100);
  const copyBtnLabel = await page.textContent('#copyBackupBtn');
  console.log('copy button label after click (expect COPIED!):', copyBtnLabel);

  // wipe local state entirely, then restore from the saved code
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const streakAfterWipe = await page.textContent('#streakCount');
  console.log('streak after wiping localStorage (expect 0):', streakAfterWipe);

  await page.click('#backupBtn');
  await page.fill('#backupImport', backupCode);
  await page.click('#restoreBackupBtn');
  await page.waitForTimeout(200);
  const streakAfterRestore = await page.textContent('#streakCount');
  console.log('streak before backup / after wipe+restore (expect equal):', streakBeforeBackup, '->', streakAfterRestore);
  const backupModalHidden = await page.getAttribute('#backupModal', 'class');
  console.log('backup modal class after successful restore (expect hidden):', backupModalHidden);

  // garbage input should show the inline error, not throw
  await page.click('#backupBtn');
  await page.fill('#backupImport', 'not a real backup code {{{');
  await page.click('#restoreBackupBtn');
  await page.waitForTimeout(100);
  const backupErrorClass = await page.getAttribute('#backupError', 'class');
  console.log('backup error visible on garbage input (should not contain hidden):', backupErrorClass);
  await page.click('#closeBackup');

  // ---- breakdown: one step at a time ----
  await page.click('[data-mode="task"]');
  for (const opt of ['Clean the kitchen', 'Do laundry']) { await page.fill('#optionInput', opt); await page.click('#addBtn'); }
  await page.click('#shellWrap');
  await page.waitForTimeout(900);
  await page.click('#breakdownBtn');
  await page.waitForTimeout(150);
  const stepPanelVisible = await page.getAttribute('#breakdownPanel', 'class');
  console.log('breakdown panel shown (not hidden):', stepPanelVisible);
  await page.click('.starter-chip');
  await page.waitForTimeout(100);
  const stepAfterChip = await page.textContent('#stepText');
  console.log('step text after picking a starter (starts with arrow):', /^→/.test(stepAfterChip.trim()));
  await page.click('#stepDoneNextBtn');
  const stepLabel2 = await page.textContent('#stepLabel');
  console.log('step label after next (expect STEP 2):', stepLabel2);
  const streakBeforeBd = await page.textContent('#streakCount');
  await page.click('#stepFinishBtn');
  await page.waitForTimeout(1600);
  const streakAfterBd = await page.textContent('#streakCount');
  console.log('streak before/after finishing breakdown:', streakBeforeBd, '->', streakAfterBd);

  // ---- focus sprint ----
  for (const opt of ['Reply to emails', 'Pay bills']) { await page.fill('#optionInput', opt); await page.click('#addBtn'); }
  await page.click('#shellWrap');
  await page.waitForTimeout(900);
  await page.click('#focusBtn');
  await page.waitForTimeout(120);
  await page.click('[data-focus="5"]');
  await page.waitForTimeout(1200);
  const focusDigits = await page.textContent('#countdownDigits');
  console.log('focus countdown ticking (mm:ss below 05:00):', /^0[0-4]:\d\d$/.test(focusDigits.trim()), focusDigits);
  await page.click('#focusPauseBtn');
  await page.waitForTimeout(100);
  const pausedLabel = await page.textContent('#focusPauseBtn');
  console.log('pause button label after pausing (expect RESUME):', pausedLabel);
  const streakBeforeFocus = await page.textContent('#streakCount');
  await page.click('#focusDoneBtn');
  await page.waitForTimeout(1600);
  const streakAfterFocus = await page.textContent('#streakCount');
  console.log('streak before/after focus "I did it":', streakBeforeFocus, '->', streakAfterFocus);
  const focusPanelHidden = await page.getAttribute('#focusPanel', 'class');
  console.log('focus panel hidden after done:', focusPanelHidden);

  // ---- iOS detection: simulate iPhone Safari, not installed ----
  await context.close();
  const iosContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const iosPage = await iosContext.newPage();
  await iosPage.goto(`http://localhost:${PORT}/index.html`);
  await iosPage.click('#bellBtn');
  await iosPage.waitForTimeout(100);
  const iosBubble = await iosPage.textContent('#bubbleText');
  console.log('bubble on simulated iPhone Safari (not installed) after tapping bell:', iosBubble);
  await iosContext.close();

  console.log('console errors:', consoleErrors);

  await browser.close();
  server.close();
})();
