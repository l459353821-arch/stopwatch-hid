import { SKINS, HID_ACTIONS, cloneSkin, getHidAction } from './skins.js';
import { LOGICAL_SIZE, renderWatchface, hitTestSector, hitTestThemePicker, brightnessFromSliderX } from './renderer.js';
import { generateFirmwareCpp } from './codegen.js';

const STORAGE_KEY = 'stopwatch_hid_studio_v5';

const PRESET_SWATCHES = [
  '#E87722',
  '#FF5714',
  '#2E6DB4',
  '#0A84FF',
  '#00E5FF',
  '#6E6E6E',
  '#2E333D',
  '#C87D32',
  '#22C55E',
  '#B36BFF',
];

// ======================== State ========================
const appState = {
  activeSkinId: 'tactile_orange',
  customConfigs: {},
  compareOriginal: false,
  selectedSector: 0,
  sim: {
    bleState: 'connected',
    batteryLevel: 84,
    charging: false,
    balance: '12.34',
    balanceMax: 20,
    wavePhase: 0,
    brightness: 220,
    powerLed: false,
    showSafeGuide: false,
    powerState: 'on', // 'on' | 'sleep' | 'off' | 'booting'
    pwrHoldProgress: 0,
    swipeDownProgress: 0,
    themePickerOpen: false,
    themePickerIndex: 0,
    highlightSector: -1,
    hoverSector: -1,
    blueLongPress: false,
    deleteRepeatCount: 0,
    lastActionGlyph: '',
    btnAHeld: false,
    btnBFeedback: '',
  },
};

function initConfigs() {
  for (const s of SKINS) {
    appState.customConfigs[s.id] = cloneSkin(s);
  }
  if (!appState.customConfigs[appState.activeSkinId] && SKINS.length > 0) {
    appState.activeSkinId = SKINS[0].id;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed?.activeSkinId && appState.customConfigs[parsed.activeSkinId]) {
        appState.activeSkinId = parsed.activeSkinId;
      }
      if (parsed?.customConfigs) {
        for (const id of Object.keys(parsed.customConfigs)) {
          if (appState.customConfigs[id]) {
            appState.customConfigs[id] = parsed.customConfigs[id];
          }
        }
      }
    }
  } catch {
    // Ignore corrupt localStorage
  }
}

function saveToStorage() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        activeSkinId: appState.activeSkinId,
        customConfigs: appState.customConfigs,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getActiveConfig() {
  if (appState.compareOriginal) {
    return cloneSkin('original');
  }
  return appState.customConfigs[appState.activeSkinId];
}

// ======================== DOM References ========================
const watchCanvas = document.getElementById('watchCanvas');
const watchCtx = watchCanvas.getContext('2d');
const watchRig = document.getElementById('watchRig');
const hapticBadge = document.getElementById('hapticBadge');
const hidLog = document.getElementById('hidLog');
const skinGrid = document.getElementById('skinGrid');
const activeSkinBadge = document.getElementById('activeSkinBadge');
const powerStateBadge = document.getElementById('powerStateBadge');
const compareIndicator = document.getElementById('compareIndicator');
const btnCompareOrig = document.getElementById('btnCompareOrig');
const cppPreview = document.getElementById('cppPreview');
const backupStatus = document.getElementById('backupStatus');
const btnRestoreFirmware = document.getElementById('btnRestoreFirmware');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

// ======================== HiDPI Setup & Render ========================
function setupHiDpiCanvas(canvas, ctx, logicalSize) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = logicalSize * dpr;
  canvas.height = logicalSize * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function renderWatchCanvasOnly() {
  const cfg = getActiveConfig();
  renderWatchface(watchCtx, cfg, appState.sim, { isThumbnail: false });
}

function renderMainWatch() {
  const cfg = getActiveConfig();
  renderWatchface(watchCtx, cfg, appState.sim, { isThumbnail: false });
  if (document.getElementById('tab-firmware').classList.contains('active')) {
    cppPreview.value = generateFirmwareCpp(cfg, appState.sim);
  }
}

const thumbCanvases = new Map();

function buildSkinCards() {
  skinGrid.innerHTML = '';
  thumbCanvases.clear();

  for (const skin of SKINS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'skin-card' + (skin.id === appState.activeSkinId ? ' active' : '');
    card.dataset.skinId = skin.id;

    const thumb = document.createElement('canvas');
    thumb.className = 'skin-thumb';
    const size = 152;
    thumb.width = size;
    thumb.height = size;
    const tctx = thumb.getContext('2d');
    tctx.setTransform(size / LOGICAL_SIZE, 0, 0, size / LOGICAL_SIZE, 0, 0);
    renderWatchface(tctx, appState.customConfigs[skin.id], {
      ...appState.sim,
      showSafeGuide: false,
      brightness: 255,
      highlightSector: -1,
      hoverSector: -1,
    }, { isThumbnail: true });
    thumbCanvases.set(skin.id, { canvas: thumb, ctx: tctx });

    const title = document.createElement('span');
    title.className = 'skin-title';
    title.textContent = skin.name;

    const tag = document.createElement('span');
    tag.className = 'skin-tag';
    tag.textContent = skin.tag;

    card.append(thumb, title, tag);
    card.addEventListener('click', () => selectSkin(skin.id));
    skinGrid.appendChild(card);
  }
}

function refreshActiveThumb() {
  const entry = thumbCanvases.get(appState.activeSkinId);
  if (!entry) return;
  renderWatchface(
    entry.ctx,
    appState.customConfigs[appState.activeSkinId],
    {
      ...appState.sim,
      showSafeGuide: false,
      brightness: 255,
      highlightSector: -1,
      hoverSector: -1,
    },
    { isThumbnail: true }
  );
}

function selectSkin(skinId) {
  if (!appState.customConfigs[skinId]) return;
  appState.compareOriginal = false;
  btnCompareOrig.classList.remove('active');
  compareIndicator.hidden = true;
  appState.activeSkinId = skinId;
  saveToStorage();

  document.querySelectorAll('.skin-card').forEach((el) => {
    el.classList.toggle('active', el.dataset.skinId === skinId);
  });

  syncControlsFromConfig();
  renderMainWatch();
}

// ======================== HID & Haptic Feedback ========================
let hapticTimer = null;
function triggerHaptic(durationMs, label) {
  watchRig.classList.add('vibrating');
  hapticBadge.classList.add('buzz');
  hapticBadge.textContent = label || `马达震动 ${durationMs}ms`;
  clearTimeout(hapticTimer);
  hapticTimer = setTimeout(() => {
    watchRig.classList.remove('vibrating');
    hapticBadge.classList.remove('buzz');
    hapticBadge.textContent = '马达待机';
  }, Math.max(90, durationMs * 2));
}

function logHidEvent(hidText, source, hapticDesc = '') {
  const now = new Date();
  const time = now.toTimeString().slice(0, 8);
  const row = document.createElement('div');
  row.className = 'hid-entry';
  row.innerHTML = `
    <span class="hid-tag">${hidText}</span>
    <span class="hid-src">${source}${hapticDesc ? ' · ' + hapticDesc : ''}</span>
    <span class="hid-time">${time}</span>
  `;
  hidLog.prepend(row);
  while (hidLog.children.length > 40) {
    hidLog.removeChild(hidLog.lastChild);
  }
}

function fireSectorAction(sectorIdx, sourceLabel, hapticMs) {
  const cfg = getActiveConfig();
  const sec = cfg.sectors[sectorIdx];
  const act = getHidAction(sec.actionId);
  appState.sim.lastActionGlyph = act.shortGlyph;
  triggerHaptic(hapticMs, `震动 ${hapticMs}ms`);
  logHidEvent(act.hidDesc, `${sourceLabel} (${sec.label || '扇区' + (sectorIdx + 1)})`, `震动 ${hapticMs}ms`);
}

// ======================== Touch Interaction on Watch Canvas ========================
const touchState = {
  active: false,
  sector: -1,
  startMs: 0,
  startX: 0,
  startY: 0,
  swipeCandidate: false,
  swipeTriggered: false,
  pickerTracking: false,
  draggingBrightness: false,
  pickerStartX: 0,
  pickerStartY: 0,
  singleFired: false,
  longPress: false,
  debounceTimer: null,
  holdTimer: null,
  repeatTimer: null,
  flashTimer: null,
};

function getCanvasCoords(e) {
  const rect = watchCanvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_SIZE;
  const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_SIZE;
  return { x, y };
}

function clearTouchTimers() {
  clearTimeout(touchState.debounceTimer);
  clearTimeout(touchState.holdTimer);
  clearInterval(touchState.repeatTimer);
}

function openThemePicker(sourceText = '顶部下滑打开设置界面', hapticMs = 30) {
  if (appState.sim.powerState !== 'on') return;
  clearTimeout(touchState.flashTimer);
  clearTouchTimers();
  touchState.active = false;
  touchState.sector = -1;
  touchState.swipeCandidate = false;
  touchState.swipeTriggered = false;
  touchState.longPress = false;
  touchState.singleFired = false;
  appState.sim.swipeDownProgress = 0;
  appState.sim.highlightSector = -1;
  appState.sim.hoverSector = -1;
  appState.sim.blueLongPress = false;
  appState.sim.deleteRepeatCount = 0;

  const curIdx = SKINS.findIndex((s) => s.id === appState.activeSkinId);
  appState.sim.themePickerIndex = curIdx >= 0 ? curIdx : 0;
  appState.sim.themePickerOpen = true;
  triggerHaptic(hapticMs, `设置界面 ${hapticMs}ms`);
  logHidEvent('SETTINGS OPEN', sourceText, `震动 ${hapticMs}ms`);
  renderMainWatch();
}

function handleThemePickerAction(action, sourcePrefix = '表盘触摸') {
  if (!appState.sim.themePickerOpen || !action) return;
  if (action === 'prev') {
    appState.sim.themePickerIndex = (appState.sim.themePickerIndex - 1 + SKINS.length) % SKINS.length;
    triggerHaptic(15, '切换预览 15ms');
    logHidEvent('THEME PREV', `${sourcePrefix} 预览「${SKINS[appState.sim.themePickerIndex].name}」`);
    renderMainWatch();
  } else if (action === 'next') {
    appState.sim.themePickerIndex = (appState.sim.themePickerIndex + 1) % SKINS.length;
    triggerHaptic(15, '切换预览 15ms');
    logHidEvent('THEME NEXT', `${sourcePrefix} 预览「${SKINS[appState.sim.themePickerIndex].name}」`);
    renderMainWatch();
  } else if (action === 'power_led') {
    appState.sim.powerLed = !appState.sim.powerLed;
    triggerHaptic(18, '绿灯开关 18ms');
    logHidEvent('POWER LED', `硬件电源绿灯${appState.sim.powerLed ? '已开启' : '已关闭'}`);
    renderMainWatch();
  } else if (action === 'brightness') {
    const cur = appState.sim.brightness;
    const next = cur < 140 ? 180 : cur < 230 ? 255 : 100;
    appState.sim.brightness = next;
    document.getElementById('simBrightness').value = next;
    document.getElementById('simBrightnessVal').textContent = String(next);
    triggerHaptic(15, '亮度调节 15ms');
    logHidEvent('BRIGHTNESS', `${sourcePrefix} 亮度 ${Math.round((next / 255) * 100)}%`);
    renderMainWatch();
  } else if (action === 'save') {
    const idx = appState.sim.themePickerIndex;
    const chosen = SKINS[idx];
    appState.sim.themePickerOpen = false;
    if (chosen) {
      selectSkin(chosen.id);
      triggerHaptic(40, '保存主题 40ms');
      logHidEvent('THEME SAVED', `已保存并应用「${chosen.name}」`, '震动 40ms');
      showToast(`已保存并应用表盘主题「${chosen.name}」`);
    } else {
      renderMainWatch();
    }
  } else if (action === 'cancel') {
    appState.sim.themePickerOpen = false;
    renderMainWatch();
  }
}

function updateBrightnessFromWatchX(x) {
  const next = brightnessFromSliderX(x);
  appState.sim.brightness = next;
  document.getElementById('simBrightness').value = next;
  document.getElementById('simBrightnessVal').textContent = String(next);
}

function endTouch(e) {
  if (appState.sim.themePickerOpen && touchState.draggingBrightness) {
    touchState.draggingBrightness = false;
    if (e) updateBrightnessFromWatchX(getCanvasCoords(e).x);
    triggerHaptic(15, '亮度调节 15ms');
    logHidEvent('BRIGHTNESS', `亮度条调节至 ${Math.round((appState.sim.brightness / 255) * 100)}%`);
    renderMainWatch();
    return;
  }

  if (appState.sim.themePickerOpen && touchState.pickerTracking) {
    touchState.pickerTracking = false;
    const { x, y } = e ? getCanvasCoords(e) : { x: touchState.pickerStartX, y: touchState.pickerStartY };
    const dx = x - touchState.pickerStartX;
    const dy = y - touchState.pickerStartY;
    if (dy <= -60 && Math.abs(dy) > Math.abs(dx)) {
      handleThemePickerAction('cancel', '上滑关闭');
    } else if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) {
      handleThemePickerAction(dx < 0 ? 'next' : 'prev', '左右滑动');
    } else {
      const hit = hitTestThemePicker(x, y);
      if (hit) handleThemePickerAction(hit, '表盘点击');
    }
    return;
  }

  if (!touchState.active) {
    if (appState.sim.swipeDownProgress > 0) {
      appState.sim.swipeDownProgress = 0;
      renderMainWatch();
    }
    return;
  }

  const cfg = getActiveConfig();
  const secIdx = touchState.sector;
  const sec = secIdx >= 0 ? cfg.sectors[secIdx] : null;
  const wasSwipeCandidate = touchState.swipeCandidate;
  const wasSwipeTriggered = touchState.swipeTriggered;

  clearTouchTimers();
  appState.sim.swipeDownProgress = 0;

  if (wasSwipeCandidate && !wasSwipeTriggered && sec && !touchState.singleFired) {
    // User tapped near top without swiping down: fire normal sector tap cleanly
    appState.sim.highlightSector = secIdx;
    fireSectorAction(secIdx, sec.longPressRepeat ? '扇区单击抬手' : '扇区点击', 20);
  } else if (!wasSwipeCandidate && sec && sec.longPressRepeat && !touchState.longPress && !touchState.singleFired) {
    touchState.singleFired = true;
    fireSectorAction(secIdx, '扇区单击抬手', 20);
  }

  touchState.active = false;
  touchState.sector = -1;
  touchState.swipeCandidate = false;
  touchState.swipeTriggered = false;
  touchState.longPress = false;
  touchState.singleFired = false;
  appState.sim.blueLongPress = false;
  appState.sim.deleteRepeatCount = 0;

  clearTimeout(touchState.flashTimer);
  touchState.flashTimer = setTimeout(() => {
    appState.sim.highlightSector = -1;
    renderMainWatch();
  }, 130);
}

watchCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (appState.sim.powerState !== 'on') return;
  if (watchCanvas.setPointerCapture) {
    try {
      watchCanvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointerId
    }
  }
  const { x, y } = getCanvasCoords(e);

  if (appState.sim.themePickerOpen) {
    if (hitTestThemePicker(x, y) === 'brightness_slider') {
      touchState.draggingBrightness = true;
      touchState.pickerTracking = false;
      updateBrightnessFromWatchX(x);
      renderWatchCanvasOnly();
      return;
    }
    touchState.pickerTracking = true;
    touchState.pickerStartX = x;
    touchState.pickerStartY = y;
    return;
  }

  const cfg = getActiveConfig();
  const sector = hitTestSector(x, y, cfg);
  const topSwipe = y <= 95;
  if (sector < 0 && !topSwipe) return;

  clearTimeout(touchState.flashTimer);
  clearTouchTimers();

  touchState.active = true;
  touchState.sector = sector;
  touchState.startMs = performance.now();
  touchState.startX = x;
  touchState.startY = y;
  touchState.swipeCandidate = topSwipe;
  touchState.swipeTriggered = false;
  touchState.singleFired = false;
  touchState.longPress = false;
  appState.sim.deleteRepeatCount = 0;
  appState.sim.swipeDownProgress = 0;

  if (topSwipe) {
    // Defer sector action while watching for downward swipe
    return;
  }

  appState.sim.highlightSector = sector;
  triggerHaptic(25, '命中震动 25ms');

  const sec = cfg.sectors[sector];
  if (sec.longPressRepeat) {
    renderMainWatch();
    touchState.holdTimer = setTimeout(() => {
      if (!touchState.active) return;
      touchState.longPress = true;
      appState.sim.blueLongPress = true;
      appState.sim.deleteRepeatCount = 1;
      fireSectorAction(sector, '长按连发', 20);
      renderMainWatch();

      touchState.repeatTimer = setInterval(() => {
        if (!touchState.active) return;
        appState.sim.deleteRepeatCount += 1;
        fireSectorAction(sector, `连发 ×${appState.sim.deleteRepeatCount}`, 12);
        renderMainWatch();
      }, 100);
    }, 200);
  } else {
    touchState.singleFired = true;
    fireSectorAction(sector, '扇区点击', 25);
    renderMainWatch();
  }
});

watchCanvas.addEventListener('pointermove', (e) => {
  if (appState.sim.powerState !== 'on') {
    watchCanvas.style.cursor = 'default';
    return;
  }
  const { x, y } = getCanvasCoords(e);
  if (appState.sim.themePickerOpen) {
    if (touchState.draggingBrightness) {
      updateBrightnessFromWatchX(x);
      renderWatchCanvasOnly();
      watchCanvas.style.cursor = 'grabbing';
      return;
    }
    const hit = hitTestThemePicker(x, y);
    watchCanvas.style.cursor = hit === 'brightness_slider' ? 'ew-resize' : hit ? 'pointer' : 'default';
    return;
  }

  if (touchState.active && touchState.swipeCandidate && !touchState.swipeTriggered) {
    const dx = x - touchState.startX;
    const dy = y - touchState.startY;
    if (dy >= 55 && dy > Math.abs(dx)) {
      touchState.swipeTriggered = true;
      openThemePicker('顶部下滑打开设置界面', 30);
      return;
    }
    const nextProg = dy > 6 ? Math.min(1, dy / 55) : 0;
    if (Math.abs(nextProg - appState.sim.swipeDownProgress) > 0.02) {
      appState.sim.swipeDownProgress = nextProg;
      renderWatchCanvasOnly();
    }
    return;
  }

  const sector = hitTestSector(x, y, getActiveConfig());
  if (sector !== appState.sim.hoverSector) {
    appState.sim.hoverSector = sector;
    watchCanvas.style.cursor = sector >= 0 || y <= 95 ? 'pointer' : 'default';
    renderMainWatch();
  }
});

watchCanvas.addEventListener('pointerleave', () => {
  if (appState.sim.hoverSector !== -1) {
    appState.sim.hoverSector = -1;
    renderMainWatch();
  }
});

watchCanvas.addEventListener('pointerup', endTouch);
watchCanvas.addEventListener('pointercancel', endTouch);

// ======================== Physical Buttons (KEY A, KEY B & PWR Red) ========================
const physBtnA = document.getElementById('physBtnA');
const physBtnB = document.getElementById('physBtnB');
const physBtnPwr = document.getElementById('physBtnPwr');

function updatePowerBadge() {
  const st = appState.sim.powerState;
  powerStateBadge.className = `power-pill ${st}`;
  if (st === 'on') powerStateBadge.textContent = '亮屏运行';
  else if (st === 'sleep') powerStateBadge.textContent = '息屏省电';
  else if (st === 'off') powerStateBadge.textContent = '已关机';
  else powerStateBadge.textContent = '开机启动中';
}

function pressBtnA() {
  if (appState.sim.powerState === 'off' || appState.sim.powerState === 'booting') return;
  if (appState.sim.themePickerOpen) {
    physBtnA.classList.add('pressed');
    handleThemePickerAction('prev', 'KEY A');
    return;
  }
  if (appState.sim.btnAHeld) return;
  appState.sim.btnAHeld = true;
  appState.sim.lastActionGlyph = '⌥';
  physBtnA.classList.add('pressed');
  logHidEvent('Right Option DOWN', 'KEY A (GPIO2 按住)');
  renderMainWatch();
}

function releaseBtnA() {
  physBtnA.classList.remove('pressed');
  if (!appState.sim.btnAHeld) return;
  appState.sim.btnAHeld = false;
  logHidEvent('Right Option UP', 'KEY A (GPIO2 松开)');
  renderMainWatch();
}

physBtnA.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pressBtnA();
});
physBtnA.addEventListener('pointerup', releaseBtnA);
physBtnA.addEventListener('pointerleave', releaseBtnA);
physBtnA.addEventListener('pointercancel', releaseBtnA);

const btnBState = {
  down: false,
  held: false,
  singlePending: false,
  releaseMs: 0,
  holdTimer: null,
  singleTimer: null,
  feedbackTimer: null,
};

function showBtnBFeedback(text) {
  appState.sim.btnBFeedback = text;
  clearTimeout(btnBState.feedbackTimer);
  renderMainWatch();
  btnBState.feedbackTimer = setTimeout(() => {
    appState.sim.btnBFeedback = '';
    renderMainWatch();
  }, 900);
}

function pressBtnB() {
  if (appState.sim.powerState === 'off' || appState.sim.powerState === 'booting') return;
  if (appState.sim.themePickerOpen) {
    physBtnB.classList.add('pressed');
    handleThemePickerAction('next', 'KEY B');
    return;
  }
  if (btnBState.down) return;
  btnBState.down = true;
  physBtnB.classList.add('pressed');
  const now = performance.now();

  if (btnBState.singlePending && now - btnBState.releaseMs < 300) {
    btnBState.singlePending = false;
    clearTimeout(btnBState.singleTimer);
    btnBState.held = true;
    appState.sim.lastActionGlyph = '⇧↵';
    logHidEvent('Shift + Return', 'KEY B 双击 (<300ms)');
    showBtnBFeedback('⇧↵ NEWLINE');
  } else {
    btnBState.held = false;
    btnBState.holdTimer = setTimeout(() => {
      if (!btnBState.down) return;
      btnBState.held = true;
      appState.sim.lastActionGlyph = '⌘Z';
      logHidEvent('Cmd + Z (Undo)', 'KEY B 长按 (700ms)');
      showBtnBFeedback('⌘Z UNDO');
    }, 700);
  }
}

function releaseBtnB() {
  physBtnB.classList.remove('pressed');
  if (!btnBState.down) return;
  btnBState.down = false;
  clearTimeout(btnBState.holdTimer);

  if (!btnBState.held) {
    btnBState.singlePending = true;
    btnBState.releaseMs = performance.now();
    btnBState.singleTimer = setTimeout(() => {
      if (!btnBState.singlePending) return;
      btnBState.singlePending = false;
      appState.sim.lastActionGlyph = '↵';
      logHidEvent('Return (回车)', 'KEY B 单击');
      showBtnBFeedback('↵ RETURN');
    }, 300);
  }
  btnBState.held = false;
}

physBtnB.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pressBtnB();
});
physBtnB.addEventListener('pointerup', releaseBtnB);
physBtnB.addEventListener('pointerleave', releaseBtnB);
physBtnB.addEventListener('pointercancel', releaseBtnB);

// Bottom-left Red Button (PWR: short press sleep/wake, long press power off/on)
const pwrState = {
  down: false,
  longHandled: false,
  startMs: 0,
  rafId: null,
  savedBleState: 'connected',
};

function stopPwrProgressLoop() {
  if (pwrState.rafId !== null) {
    cancelAnimationFrame(pwrState.rafId);
    pwrState.rafId = null;
  }
  appState.sim.pwrHoldProgress = 0;
}

function completePowerLongPress() {
  pwrState.longHandled = true;
  stopPwrProgressLoop();
  if (appState.sim.powerState === 'off') {
    appState.sim.powerState = 'booting';
    updatePowerBadge();
    triggerHaptic(150, '开机自检震动 ×2');
    logHidEvent('M5PM1 POWER ON', '红键长按开机 · 自检震动 ×2');
    renderMainWatch();
    setTimeout(() => {
      appState.sim.powerState = 'on';
      appState.sim.bleState = pwrState.savedBleState || 'connected';
      document.getElementById('simBleState').value = appState.sim.bleState;
      updatePowerBadge();
      renderMainWatch();
    }, 650);
  } else {
    pwrState.savedBleState = appState.sim.bleState;
    appState.sim.powerState = 'off';
    appState.sim.bleState = 'disconnected';
    appState.sim.highlightSector = -1;
    appState.sim.themePickerOpen = false;
    stopThemeHold();
    appState.sim.btnAHeld = false;
    document.getElementById('simBleState').value = 'disconnected';
    updatePowerBadge();
    triggerHaptic(120, '关机震动 120ms');
    logHidEvent('M5.Power.powerOff()', '红键长按关机');
    renderMainWatch();
  }
}

function stepPwrProgress() {
  if (!pwrState.down || pwrState.longHandled) return;
  const holdMs = getActiveConfig()?.power?.holdMs ?? 1200;
  const elapsed = performance.now() - pwrState.startMs;
  if (elapsed >= holdMs) {
    completePowerLongPress();
    return;
  }
  // Show visual ring after 160ms so short taps don't flicker
  appState.sim.pwrHoldProgress = elapsed > 160 ? Math.min(1, (elapsed - 160) / (holdMs - 160)) : 0;
  renderMainWatch();
  pwrState.rafId = requestAnimationFrame(stepPwrProgress);
}

function pressBtnPwr() {
  if (pwrState.down || appState.sim.powerState === 'booting') return;
  pwrState.down = true;
  pwrState.longHandled = false;
  pwrState.startMs = performance.now();
  physBtnPwr.classList.add('pressed');
  pwrState.rafId = requestAnimationFrame(stepPwrProgress);
}

function releaseBtnPwr() {
  if (!pwrState.down) return;
  pwrState.down = false;
  physBtnPwr.classList.remove('pressed');
  stopPwrProgressLoop();

  if (!pwrState.longHandled) {
    if (appState.sim.powerState === 'on') {
      appState.sim.powerState = 'sleep';
      appState.sim.highlightSector = -1;
      appState.sim.hoverSector = -1;
      appState.sim.themePickerOpen = false;
      stopThemeHold();
      updatePowerBadge();
      logHidEvent('Display.sleep()', '红键短按息屏（触摸已锁定，BLE 保持）');
    } else if (appState.sim.powerState === 'sleep') {
      appState.sim.powerState = 'on';
      updatePowerBadge();
      triggerHaptic(20, '唤醒震动 20ms');
      logHidEvent('Display.wakeup()', '红键短按亮屏');
    }
  }
  renderMainWatch();
}

physBtnPwr.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pressBtnPwr();
});
physBtnPwr.addEventListener('pointerup', releaseBtnPwr);
physBtnPwr.addEventListener('pointerleave', releaseBtnPwr);
physBtnPwr.addEventListener('pointercancel', releaseBtnPwr);

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.repeat) return;
  if (e.key === 'a' || e.key === 'A') pressBtnA();
  if (e.key === 'b' || e.key === 'B') pressBtnB();
  if (e.key === 'p' || e.key === 'P') pressBtnPwr();
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'a' || e.key === 'A') releaseBtnA();
  if (e.key === 'b' || e.key === 'B') releaseBtnB();
  if (e.key === 'p' || e.key === 'P') releaseBtnPwr();
});

// ======================== Customizer Controls Sync ========================
function populateHidActionsSelect() {
  const sel = document.getElementById('secAction');
  sel.innerHTML = '';
  for (const act of HID_ACTIONS) {
    const opt = document.createElement('option');
    opt.value = act.id;
    opt.textContent = act.label;
    sel.appendChild(opt);
  }
}

function buildSwatches() {
  const row = document.getElementById('secSwatches');
  row.innerHTML = '';
  for (const hex of PRESET_SWATCHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch-dot';
    btn.style.background = hex;
    btn.title = hex;
    btn.addEventListener('click', () => {
      const cfg = appState.customConfigs[appState.activeSkinId];
      cfg.sectors[appState.selectedSector].color = hex;
      document.getElementById('secColor').value = hex;
      onConfigMutated();
    });
    row.appendChild(btn);
  }
}

function syncControlsFromConfig() {
  const cfg = appState.customConfigs[appState.activeSkinId];
  activeSkinBadge.textContent = cfg.name;

  // Geometry & Layout
  const g = cfg.geometry;
  document.getElementById('layoutMode').value = cfg.layoutMode || 'pie';
  const padR = g.padRadius ?? 48;
  document.getElementById('geoPadRadius').value = padR;
  document.getElementById('geoPadRadiusVal').textContent = `${padR} px`;
  const holdMs = cfg.power?.holdMs ?? 1200;
  document.getElementById('pwrHoldMs').value = holdMs;
  document.getElementById('pwrHoldMsVal').textContent = `${holdMs} ms`;

  document.getElementById('geoOuterRadius').value = g.outerRadius;
  document.getElementById('geoOuterRadiusVal').textContent = `${g.outerRadius} px`;
  document.getElementById('geoInnerRadius').value = g.innerRadius;
  document.getElementById('geoInnerRadiusVal').textContent = `${g.innerRadius} px`;
  document.getElementById('geoRotation').value = g.rotationDeg;
  document.getElementById('geoRotationVal').textContent = `${g.rotationDeg}°`;
  document.getElementById('geoGap').value = g.sectorGapDeg;
  document.getElementById('geoGapVal').textContent = `${g.sectorGapDeg}°`;
  document.getElementById('geoBorder').value = g.borderWidth;
  document.getElementById('geoBorderVal').textContent = `${g.borderWidth} px`;
  document.getElementById('geoShowRing').checked = Boolean(g.showOuterRing);
  document.getElementById('geoShowTicks').checked = Boolean(g.showTicks);

  // Center & bottom
  document.getElementById('centerMode').value = cfg.center.mode;
  document.getElementById('centerText').value = cfg.center.text;
  document.getElementById('centerBleDot').checked = Boolean(cfg.center.showBleDot);
  document.getElementById('statusBottomY').value = cfg.status.bottomY;
  document.getElementById('statusBottomYVal').textContent = `${cfg.status.bottomY} px`;

  // Sector
  const sec = cfg.sectors[appState.selectedSector];
  document.getElementById('secLabel').value = sec.label || '';
  document.getElementById('secSublabel').value = sec.sublabel || '';
  document.getElementById('secIcon').value = sec.icon || 'none';
  document.getElementById('secLabelMode').value = sec.labelMode || 'icon+text';
  document.getElementById('secColor').value = sec.color;
  document.getElementById('secAccentColor').value = sec.accentColor || sec.color;
  document.getElementById('secTextColor').value = sec.textColor || '#FFFFFF';
  document.getElementById('secAction').value = sec.actionId;
  document.getElementById('secRepeat').checked = Boolean(sec.longPressRepeat);

  // Colors & status
  document.getElementById('colBg').value = cfg.colors.bg;
  document.getElementById('colRing').value = cfg.colors.ring;
  document.getElementById('colDivider').value = cfg.colors.divider;
  document.getElementById('colFlash').value = cfg.colors.flash;
  document.getElementById('colCenterBg').value = cfg.colors.centerBg;
  document.getElementById('colCenterText').value = cfg.colors.centerText;
  document.getElementById('colDs').value = cfg.colors.dsColor;

  document.getElementById('stBleTop').checked = Boolean(cfg.status.showBleTop);
  document.getElementById('stBleClipped').checked = Boolean(cfg.status.showClippedBleOriginal);
  document.getElementById('stBattery').checked = Boolean(cfg.status.showBattery);
  document.getElementById('stBalance').checked = Boolean(cfg.status.showBalance);
  document.getElementById('stBalanceStyle').value = cfg.status.balanceStyle || 'classic';
  document.getElementById('stBtnHints').checked = Boolean(cfg.status.showBtnHints);
  document.getElementById('simBalanceMax').value = String(appState.sim.balanceMax);
}

function onConfigMutated() {
  if (appState.compareOriginal) {
    appState.compareOriginal = false;
    btnCompareOrig.classList.remove('active');
    compareIndicator.hidden = true;
  }
  saveToStorage();
  refreshActiveThumb();
  renderMainWatch();
}

function bindEditorEvents() {
  // Right panel tabs
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === btn));
      document.querySelectorAll('.tab-pane').forEach((p) => {
        p.classList.toggle('active', p.id === `tab-${target}`);
      });
      if (target === 'firmware') {
        cppPreview.value = generateFirmwareCpp(getActiveConfig(), appState.sim);
        checkFirmwareBackupStatus();
      }
    });
  });

  // Sector selector pills
  document.querySelectorAll('.sector-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.selectedSector = Number(btn.dataset.sector);
      document.querySelectorAll('.sector-pill').forEach((p) => p.classList.toggle('active', p === btn));
      syncControlsFromConfig();
    });
  });

  // Hardware simulator
  document.getElementById('simBleState').addEventListener('change', (e) => {
    appState.sim.bleState = e.target.value;
    renderMainWatch();
  });
  document.getElementById('simBattery').addEventListener('input', (e) => {
    appState.sim.batteryLevel = Number(e.target.value);
    document.getElementById('simBatteryVal').textContent = `${appState.sim.batteryLevel}%`;
    renderMainWatch();
  });
  document.getElementById('simCharging').addEventListener('change', (e) => {
    appState.sim.charging = e.target.checked;
    renderMainWatch();
  });
  document.getElementById('simBalance').addEventListener('input', (e) => {
    appState.sim.balance = e.target.value;
    renderMainWatch();
  });
  document.getElementById('simBalanceMax').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    appState.sim.balanceMax = Number.isFinite(val) && val > 0 ? val : 20;
    renderMainWatch();
  });
  document.getElementById('btnClearBalance').addEventListener('click', () => {
    appState.sim.balance = '';
    document.getElementById('simBalance').value = '';
    renderMainWatch();
  });
  document.getElementById('btnOpenThemePicker').addEventListener('click', () => {
    if (appState.sim.powerState !== 'on') {
      showToast('请先唤醒屏幕再切换主题');
      return;
    }
    openThemePicker('工具栏快捷打开表盘主题切换', 30);
  });
  document.getElementById('simBrightness').addEventListener('input', (e) => {
    appState.sim.brightness = Number(e.target.value);
    document.getElementById('simBrightnessVal').textContent = String(appState.sim.brightness);
    renderMainWatch();
  });
  document.getElementById('simSafeGuide').addEventListener('change', (e) => {
    appState.sim.showSafeGuide = e.target.checked;
    renderMainWatch();
  });

  // Geometry controls
  const bindRange = (id, labelId, suffix, setter) => {
    document.getElementById(id).addEventListener('input', (e) => {
      const val = Number(e.target.value);
      document.getElementById(labelId).textContent = `${val}${suffix}`;
      setter(appState.customConfigs[appState.activeSkinId], val);
      onConfigMutated();
    });
  };
  bindRange('geoPadRadius', 'geoPadRadiusVal', ' px', (c, v) => (c.geometry.padRadius = v));
  bindRange('pwrHoldMs', 'pwrHoldMsVal', ' ms', (c, v) => {
    c.power = c.power || {};
    c.power.holdMs = v;
  });
  bindRange('geoOuterRadius', 'geoOuterRadiusVal', ' px', (c, v) => (c.geometry.outerRadius = v));
  bindRange('geoInnerRadius', 'geoInnerRadiusVal', ' px', (c, v) => (c.geometry.innerRadius = v));
  bindRange('geoRotation', 'geoRotationVal', '°', (c, v) => (c.geometry.rotationDeg = v));
  bindRange('geoGap', 'geoGapVal', '°', (c, v) => (c.geometry.sectorGapDeg = v));
  bindRange('geoBorder', 'geoBorderVal', ' px', (c, v) => (c.geometry.borderWidth = v));
  bindRange('statusBottomY', 'statusBottomYVal', ' px', (c, v) => (c.status.bottomY = v));

  document.getElementById('layoutMode').addEventListener('change', (e) => {
    const cfg = appState.customConfigs[appState.activeSkinId];
    cfg.layoutMode = e.target.value;
    if (cfg.layoutMode === 'themed_pie') {
      cfg.geometry.sectorGapDeg = 0;
      cfg.geometry.borderWidth = 0;
      cfg.geometry.showOuterRing = false;
      if (cfg.geometry.outerRadius > 194) {
        cfg.geometry.outerRadius = 178;
      }
      syncControlsFromConfig();
    } else if (cfg.layoutMode !== 'pie') {
      cfg.geometry.sectorGapDeg = 0;
      cfg.geometry.borderWidth = 0;
      cfg.geometry.showOuterRing = false;
      syncControlsFromConfig();
    }
    onConfigMutated();
  });
  document.getElementById('geoShowRing').addEventListener('change', (e) => {
    appState.customConfigs[appState.activeSkinId].geometry.showOuterRing = e.target.checked;
    onConfigMutated();
  });
  document.getElementById('geoShowTicks').addEventListener('change', (e) => {
    appState.customConfigs[appState.activeSkinId].geometry.showTicks = e.target.checked;
    onConfigMutated();
  });
  document.getElementById('centerMode').addEventListener('change', (e) => {
    appState.customConfigs[appState.activeSkinId].center.mode = e.target.value;
    onConfigMutated();
  });
  document.getElementById('centerText').addEventListener('input', (e) => {
    appState.customConfigs[appState.activeSkinId].center.text = e.target.value;
    onConfigMutated();
  });
  document.getElementById('centerBleDot').addEventListener('change', (e) => {
    appState.customConfigs[appState.activeSkinId].center.showBleDot = e.target.checked;
    onConfigMutated();
  });

  // Sector controls
  const bindSector = (id, event, getter) => {
    document.getElementById(id).addEventListener(event, (e) => {
      const sec = appState.customConfigs[appState.activeSkinId].sectors[appState.selectedSector];
      getter(sec, e.target);
      onConfigMutated();
    });
  };
  bindSector('secLabel', 'input', (s, t) => (s.label = t.value));
  bindSector('secSublabel', 'input', (s, t) => (s.sublabel = t.value));
  bindSector('secIcon', 'change', (s, t) => (s.icon = t.value));
  bindSector('secLabelMode', 'change', (s, t) => (s.labelMode = t.value));
  bindSector('secColor', 'input', (s, t) => (s.color = t.value));
  bindSector('secAccentColor', 'input', (s, t) => (s.accentColor = t.value));
  bindSector('secTextColor', 'input', (s, t) => (s.textColor = t.value));
  bindSector('secAction', 'change', (s, t) => (s.actionId = t.value));
  bindSector('secRepeat', 'change', (s, t) => (s.longPressRepeat = t.checked));

  // Colors & Status controls
  const bindColor = (id, key) => {
    document.getElementById(id).addEventListener('input', (e) => {
      appState.customConfigs[appState.activeSkinId].colors[key] = e.target.value;
      onConfigMutated();
    });
  };
  bindColor('colBg', 'bg');
  bindColor('colRing', 'ring');
  bindColor('colDivider', 'divider');
  bindColor('colFlash', 'flash');
  bindColor('colCenterBg', 'centerBg');
  bindColor('colCenterText', 'centerText');
  bindColor('colDs', 'dsColor');

  const bindStatusToggle = (id, key) => {
    document.getElementById(id).addEventListener('change', (e) => {
      appState.customConfigs[appState.activeSkinId].status[key] = e.target.checked;
      onConfigMutated();
    });
  };
  bindStatusToggle('stBleTop', 'showBleTop');
  bindStatusToggle('stBleClipped', 'showClippedBleOriginal');
  bindStatusToggle('stBattery', 'showBattery');
  bindStatusToggle('stBalance', 'showBalance');
  bindStatusToggle('stBtnHints', 'showBtnHints');
  document.getElementById('stBalanceStyle').addEventListener('change', (e) => {
    appState.customConfigs[appState.activeSkinId].status.balanceStyle = e.target.value;
    onConfigMutated();
  });

  // Topbar actions
  btnCompareOrig.addEventListener('click', () => {
    appState.compareOriginal = !appState.compareOriginal;
    btnCompareOrig.classList.toggle('active', appState.compareOriginal);
    compareIndicator.hidden = !appState.compareOriginal;
    renderMainWatch();
  });

  document.getElementById('btnResetSkin').addEventListener('click', () => {
    appState.customConfigs[appState.activeSkinId] = cloneSkin(appState.activeSkinId);
    saveToStorage();
    syncControlsFromConfig();
    refreshActiveThumb();
    renderMainWatch();
    showToast(`已重置「${appState.customConfigs[appState.activeSkinId].name}」到默认参数`);
  });

  document.getElementById('btnExportJson').addEventListener('click', () => {
    const cfg = getActiveConfig();
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `stopwatch-skin-${cfg.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('已导出当前表盘 JSON 配置');
  });

  const fileImportInput = document.getElementById('fileImportInput');
  document.getElementById('btnImportJson').addEventListener('click', () => fileImportInput.click());
  fileImportInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed?.geometry || !Array.isArray(parsed?.sectors) || parsed.sectors.length !== 3) {
        throw new Error('JSON 格式不匹配');
      }
      appState.customConfigs[appState.activeSkinId] = parsed;
      onConfigMutated();
      syncControlsFromConfig();
      showToast('已导入自定义表盘配置');
    } catch (err) {
      showToast('导入失败：' + (err?.message || 'JSON 无效'));
    } finally {
      fileImportInput.value = '';
    }
  });

  document.getElementById('btnJumpCode').addEventListener('click', () => {
    document.querySelector('.tab[data-tab="firmware"]').click();
  });

  document.getElementById('btnClearLog').addEventListener('click', () => {
    hidLog.innerHTML = '';
  });

  // Firmware tab buttons
  document.getElementById('btnCopyCpp').addEventListener('click', async () => {
    const code = generateFirmwareCpp(getActiveConfig(), appState.sim);
    cppPreview.value = code;
    try {
      await navigator.clipboard.writeText(code);
      showToast('已复制 M5GFX C++ 固件代码到剪贴板');
    } catch {
      cppPreview.select();
      document.execCommand('copy');
      showToast('已复制代码');
    }
  });

  document.getElementById('btnDownloadCpp').addEventListener('click', () => {
    const code = generateFirmwareCpp(getActiveConfig(), appState.sim);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'main.cpp';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('已下载 main.cpp');
  });

  document.getElementById('btnWriteFirmware').addEventListener('click', async () => {
    const code = generateFirmwareCpp(getActiveConfig(), appState.sim);
    cppPreview.value = code;
    try {
      const res = await fetch('/api/save-firmware', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '写入失败');
      checkFirmwareBackupStatus();
      showToast(
        data.backupCreated
          ? '已备份原版到 src/main.cpp.orig，并写入新表盘代码！'
          : '已更新本地 src/main.cpp！'
      );
    } catch (err) {
      showToast('写入失败：' + err.message);
    }
  });

  btnRestoreFirmware.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/restore-firmware', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '恢复失败');
      checkFirmwareBackupStatus();
      showToast('已将 src/main.cpp 恢复为原版固件');
    } catch (err) {
      showToast('恢复失败：' + err.message);
    }
  });
}

async function checkFirmwareBackupStatus() {
  try {
    const res = await fetch('/api/firmware');
    const data = await res.json();
    if (data.ok) {
      btnRestoreFirmware.disabled = !data.hasBackup;
      backupStatus.textContent = data.hasBackup
        ? '本地备份状态：已存在原版备份 src/main.cpp.orig（可随时一键还原）'
        : '本地备份状态：当前 src/main.cpp 为初始版本（首次写入时会自动备份）';
    }
  } catch {
    backupStatus.textContent = '本地固件 API 未连接（仅支持预览和下载）';
  }
}

// ======================== Boot ========================
initConfigs();
setupHiDpiCanvas(watchCanvas, watchCtx, LOGICAL_SIZE);
populateHidActionsSelect();
buildSwatches();
buildSkinCards();
bindEditorEvents();
syncControlsFromConfig();
updatePowerBadge();
renderMainWatch();
checkFirmwareBackupStatus();

logHidEvent('BLE KB OK', '系统初始化 (StopWatchHID 就绪)');

setInterval(() => {
  if (getActiveConfig().center.mode === 'clock' && !appState.sim.themePickerOpen) {
    renderWatchCanvasOnly();
  }
}, 1000);

// Lightweight ~30fps liquid wave animation loop for DeepSeek wave progress bar
let lastWaveFrameMs = 0;
function animateLiquidWave(ts) {
  if (ts - lastWaveFrameMs >= 33) {
    const dt = lastWaveFrameMs ? Math.min(80, ts - lastWaveFrameMs) : 33;
    lastWaveFrameMs = ts;
    const cfg = getActiveConfig();
    if (
      appState.sim.powerState === 'on' &&
      !appState.sim.themePickerOpen &&
      cfg?.status?.balanceStyle === 'wave' &&
      cfg?.status?.showBalance
    ) {
      appState.sim.wavePhase = (appState.sim.wavePhase + dt * 0.0032) % (Math.PI * 200);
      renderWatchCanvasOnly();
    }
  }
  requestAnimationFrame(animateLiquidWave);
}
requestAnimationFrame(animateLiquidWave);
