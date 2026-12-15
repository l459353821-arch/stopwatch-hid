import { SKINS, getHidAction } from './skins.js';

const BUILTIN_SKIN_ASCII_NAMES = {
  tactile_orange: 'Tactile Orange',
  tactile_mono: 'Tactile Mono',
  oz_emerald: 'Emerald Oz',
  fresh_meadow: 'Fresh Meadow',
  undersea_bubble: 'Undersea Bubble',
  sakura_garden: 'Sakura Garden',
  sunset_ocean: 'Sunset Ocean',
  starry_camp: 'Starry Camp',
  seamless_minimal: 'Seamless Minimal',
  original: 'Original Classic',
};

// NOTE: All M5GFX/LovyanGFX 24-bit RGB888 literals MUST have the `U` suffix (uint32_t);
// signed `int32_t` literals are silently truncated to 16-bit RGB565 (causing green tints).
function hexToCpp(hex, fallback = '0xFFFFFFU') {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '0x' + clean.toUpperCase() + 'U';
  }
  return fallback;
}

function escapeCppStr(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ');
}

function asciiGlyphForCpp(act) {
  const map = {
    cmd_c: 'Cmd+C',
    ctrl_c: 'Ctrl+C',
    backspace: 'DEL',
    cmd_v: 'Cmd+V',
    ctrl_v: 'Ctrl+V',
    cmd_z: 'Cmd+Z',
    ctrl_z: 'Ctrl+Z',
    cmd_x: 'Cmd+X',
    cmd_a: 'Cmd+A',
    return: 'RET',
    shift_return: 'S+RET',
    space: 'SPC',
  };
  return map[act?.id] || act?.hidDesc || 'KEY';
}

export function generateFirmwareCpp(config, simState = {}) {
  const g = config.geometry;
  const c = config.colors;
  const st = config.status;
  const cen = config.center;
  const s0 = config.sectors[0];
  const s1 = config.sectors[1];
  const s2 = config.sectors[2];

  const a0 = getHidAction(s0.actionId);
  const a1 = getHidAction(s1.actionId);
  const a2 = getHidAction(s2.actionId);

  const brightness = Math.max(30, Math.min(255, Math.round(simState.brightness ?? 180)));
  const isOriginal = config.style === 'original';
  const layoutMode = config.layoutMode || 'pie';
  const scenicTheme = config.scenicTheme || 'none';
  const padRadius = Math.round(g.padRadius || 48);
  const pwrHoldMs = Math.max(600, Math.min(3000, Math.round(config.power?.holdMs ?? 1200)));
  const balanceMax = Number(simState.balanceMax || 20).toFixed(1);
  const balanceWave = st.balanceStyle === 'wave';

  const defaultSkinIdx = Math.max(
    0,
    SKINS.findIndex((sk) => sk.id === config.id)
  );
  const builtInSkinsCpp = SKINS.map((preset) => {
    const src = preset.id === config.id ? config : preset;
    const sc = src.colors || preset.colors;
    const sg = src.geometry || preset.geometry;
    const sst = src.status || preset.status;
    const secs = src.sectors || preset.sectors;
    const asciiName = BUILTIN_SKIN_ASCII_NAMES[preset.id] || preset.id;
    const lm = src.layoutMode || preset.layoutMode || 'pie';
    const theme = src.scenicTheme || preset.scenicTheme || 'none';
    const classic = src.style === 'original' ? 'true' : 'false';
    const wave = sst.balanceStyle === 'wave' ? 'true' : 'false';
    return `  { "${escapeCppStr(preset.id)}", "${escapeCppStr(asciiName)}", "${escapeCppStr(lm)}", "${escapeCppStr(theme)}", ${classic}, ${wave}, ${Math.round(sg.outerRadius ?? 178)}, ${Math.round(sg.innerRadius ?? 42)}, ${sg.showOuterRing ? 'true' : 'false'}, ${sg.showTicks ? 'true' : 'false'}, ${hexToCpp(sc.bg, '0x000000U')}, ${hexToCpp(sc.ring, '0xFFFFFFU')}, ${hexToCpp(sc.divider, '0xFFFFFFU')}, ${hexToCpp(sc.flash, '0xFFFFFFU')}, ${hexToCpp(sc.centerBg, '0x000000U')}, ${hexToCpp(sc.centerText, '0xFFFFFFU')}, ${hexToCpp(sc.dsColor, '0x00A3FFU')}, { ${hexToCpp(secs[0].color)}, ${hexToCpp(secs[1].color)}, ${hexToCpp(secs[2].color)} }, { ${hexToCpp(secs[0].accentColor)}, ${hexToCpp(secs[1].accentColor)}, ${hexToCpp(secs[2].accentColor)} }, { ${hexToCpp(secs[0].textColor)}, ${hexToCpp(secs[1].textColor)}, ${hexToCpp(secs[2].textColor)} } }`;
  }).join(',\n');

  return `/*
 * StopWatchHID — M5Stack StopWatch BLE 键盘固件（由 Web Watchface Studio 生成）
 *
 * 当前皮肤：${escapeCppStr(config.name)} (${escapeCppStr(config.id)})
 * 布局模式：${escapeCppStr(layoutMode)} | 主题：${escapeCppStr(scenicTheme)}
 * 屏幕分辨率：466x466 圆形 AMOLED (CO5300)
 * 物理按键：
 *   - BtnA (GPIO2，黄键)：按住 = 右 Option，松开释放
 *   - BtnB (GPIO1，蓝键)：单击回车 / 双击 Shift+回车 / 长按700ms 撤销(Cmd+Z)
 *   - PWR (左下角红键，M5PM1)：短按息屏/亮屏，长按 ${pwrHoldMs}ms 关机（关机后长按开机）
 * 震动马达：M5IOE1 PWM1 -> IO9/G9 + 3V3_L3B 电源轨 (G8)
 */
#include <Arduino.h>
#include <M5Unified.h>
#include <Preferences.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <BleKeyboard.h>
#include <NimBLEDevice.h>
#include <esp_bt.h>
#include "skin_assets.h"

// ===================== BLE 键盘 + DeepSeek 余额接收 =====================
static char gBalance[32] = {0};
static volatile bool gBalanceDirty = false;
static portMUX_TYPE gBalanceMux = portMUX_INITIALIZER_UNLOCKED;

class BalanceCharCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c) override {
    std::string v = c->getValue();
    if (v.size() >= sizeof(gBalance)) v.resize(sizeof(gBalance) - 1);
    portENTER_CRITICAL(&gBalanceMux);
    strncpy(gBalance, v.c_str(), sizeof(gBalance) - 1);
    gBalance[sizeof(gBalance) - 1] = '\\0';
    portEXIT_CRITICAL(&gBalanceMux);
    gBalanceDirty = true;
    Serial.printf("[Balance] %s\\n", gBalance);
  }
};
static BalanceCharCallbacks gBalanceCallbacks;

static volatile bool     gBleApplyParamsPending = false;
static volatile uint32_t gBleConnectMs          = 0;
static bool              gScreenAsleep          = false;
static void updateBleAdvertisingForPowerMode(bool lowPower);

class DebugBleKeyboard : public BleKeyboard {
 public:
  DebugBleKeyboard(std::string name, std::string mfr, uint8_t battery)
      : BleKeyboard(name, mfr, battery) {}

 protected:
  void onStarted(BLEServer* pServer) override {
    NimBLEService* svc = pServer->createService(NimBLEUUID((uint16_t)0xFFF0));
    NimBLECharacteristic* ch = svc->createCharacteristic(
        NimBLEUUID((uint16_t)0xFFF1), NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
    ch->setCallbacks(&gBalanceCallbacks);
    svc->start();
    Serial.println("[Balance] GATT 0xFFF0 ready (balance 0xFFF1)");
  }
  void onConnect(BLEServer* pServer) override {
    BleKeyboard::onConnect(pServer);
    gBleApplyParamsPending = true;
    gBleConnectMs = millis();
    if (gScreenAsleep) {
      NimBLEDevice::stopAdvertising();
    } else {
      NimBLEDevice::startAdvertising();
    }
  }
  void onDisconnect(BLEServer* pServer) override {
    BleKeyboard::onDisconnect(pServer);
    updateBleAdvertisingForPowerMode(gScreenAsleep);
  }
};

DebugBleKeyboard bleKeyboard("StopWatchHID", "M5Stack", 100);

static void updateBleAdvertisingForPowerMode(bool lowPower) {
  NimBLEServer* srv = NimBLEDevice::getServer();
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  if (!adv) return;
  size_t connCount = srv ? srv->getConnectedCount() : 0;
  if (lowPower && connCount > 0) {
    if (adv->isAdvertising()) NimBLEDevice::stopAdvertising();
    return;
  }
  if (adv->isAdvertising()) NimBLEDevice::stopAdvertising();
  if (lowPower) {
    // 息屏断连时使用低功耗慢速广播 (200ms - 300ms，单位 0.625ms)
    adv->setMinInterval(320);
    adv->setMaxInterval(480);
  } else {
    // 亮屏快速广播 (30ms - 60ms)
    adv->setMinInterval(48);
    adv->setMaxInterval(96);
  }
  NimBLEDevice::startAdvertising();
}

static void applyBlePowerProfile(bool lowPower) {
  // 息屏深度省电降至 -3dBm（桌面 2-4m 稳连），亮屏恢复 +3dBm
  NimBLEDevice::setPower(lowPower ? ESP_PWR_LVL_N3 : ESP_PWR_LVL_P3, ESP_BLE_PWR_TYPE_DEFAULT);
  NimBLEDevice::setPower(lowPower ? ESP_PWR_LVL_N3 : ESP_PWR_LVL_P3, ESP_BLE_PWR_TYPE_ADV);
  NimBLEServer* srv = NimBLEDevice::getServer();
  if (srv) {
    const auto peers = srv->getPeerDevices();
    for (uint16_t handle : peers) {
      if (lowPower) {
        // Apple BLE 合规深度省电参数: 30-50ms 间隔, latency=12 (空闲约 650ms 心跳一次, 按键仍 30-50ms 秒发), 5s 超时防断连
        srv->updateConnParams(handle, 24, 40, 12, 500);
      } else {
        // 亮屏高速响应参数: 15-30ms 间隔, latency=0, 4s 超时
        srv->updateConnParams(handle, 12, 24, 0, 400);
      }
    }
  }
  updateBleAdvertisingForPowerMode(lowPower);
}

// ===================== 表盘皮肤与几何参数 =====================
static int32_t  kCx            = 233;
static int32_t  kCy            = 233;
static int32_t  kRadius        = ${Math.round(g.outerRadius)};
static int32_t  kInnerRadius   = ${Math.round(g.innerRadius)};
static int32_t  kPadRadius     = ${padRadius};
constexpr float kRotationDeg   = ${Number(g.rotationDeg).toFixed(1)}f;
constexpr float kSectorGapDeg  = ${isOriginal || layoutMode !== 'pie' ? '0.0f' : Number(g.sectorGapDeg).toFixed(1) + 'f'};
constexpr int   kBorderWidth   = ${Math.round(g.borderWidth || 0)};
constexpr bool  kShowOuterRing = ${g.showOuterRing ? 'true' : 'false'};
constexpr bool  kShowTicks     = ${g.showTicks ? 'true' : 'false'};
constexpr uint8_t kBrightness  = ${brightness};
static const char* kLayoutMode = "${escapeCppStr(layoutMode)}";
static const char* kScenicTheme = "${escapeCppStr(scenicTheme)}";

// 色彩定义
constexpr uint32_t kColorBg            = ${hexToCpp(c.bg, '0x000000U')};
constexpr uint32_t kColorRing          = ${hexToCpp(c.ring, '0xFFFFFFU')};
constexpr uint32_t kColorDivider       = ${hexToCpp(c.divider, '0xFFFFFFU')};
constexpr uint32_t kColorFlash         = ${hexToCpp(c.flash, '0xFFFFFFU')};
constexpr uint32_t kColorCenterBg      = ${hexToCpp(c.centerBg, '0x000000U')};
constexpr uint32_t kColorCenterText    = ${hexToCpp(c.centerText, '0xFFFFFFU')};
constexpr uint32_t kColorBleConn       = ${hexToCpp(c.bleConnected, '0x00FF00U')};
constexpr uint32_t kColorBleAdv        = ${hexToCpp(c.bleAdvertising, '0xFFB020U')};
constexpr uint32_t kColorDs            = ${hexToCpp(c.dsColor, '0x00A3FFU')};
constexpr uint32_t kColorBatNormal     = ${hexToCpp(c.batteryNormal, '0xFFFFFFU')};
constexpr uint32_t kColorBatCharge     = ${hexToCpp(c.batteryCharge, '0x00FF00U')};
constexpr uint32_t kColorBatLow        = ${hexToCpp(c.batteryLow, '0xFF0000U')};
constexpr uint32_t kColorGray          = 0x6E6E6EU;

// 中心与状态栏设置
constexpr bool  kClassicLayout         = ${isOriginal ? 'true' : 'false'};
constexpr bool  kShowBleTop            = ${st.showBleTop ? 'true' : 'false'};
constexpr bool  kShowClippedBleOrig    = ${st.showClippedBleOriginal ? 'true' : 'false'};
constexpr bool  kShowBattery           = ${st.showBattery ? 'true' : 'false'};
constexpr bool  kShowBalance           = ${st.showBalance ? 'true' : 'false'};
constexpr bool  kBalanceWave           = ${balanceWave ? 'true' : 'false'};
constexpr float kBalanceMax            = ${balanceMax}f;
constexpr int32_t kBottomY             = ${Math.round(st.bottomY || 416)};
static const char* kCenterMode         = "${escapeCppStr(cen.mode)}";
static const char* kCenterText         = "${escapeCppStr(cen.text || 'StopWatch')}";
constexpr bool  kShowCenterBleDot      = ${cen.showBleDot ? 'true' : 'false'};

// ===================== 内置 10 套皮肤 + NVS 持久化 + 表端长按换肤 =====================
struct BuiltInSkin {
  const char* id;
  const char* name;
  const char* layoutMode;
  const char* scenicTheme;
  bool classicLayout;
  bool balanceWave;
  int32_t outerRadius;
  int32_t innerRadius;
  bool showOuterRing;
  bool showTicks;
  uint32_t bg;
  uint32_t ring;
  uint32_t divider;
  uint32_t flash;
  uint32_t centerBg;
  uint32_t centerText;
  uint32_t dsColor;
  uint32_t secColor[3];
  uint32_t secAccent[3];
  uint32_t secText[3];
};

static const BuiltInSkin kBuiltInSkins[${SKINS.length}] = {
${builtInSkinsCpp}
};
constexpr int kBuiltInSkinCount = sizeof(kBuiltInSkins) / sizeof(kBuiltInSkins[0]);
constexpr int16_t kTopSwipeStartY   = 105;
constexpr int16_t kTopSwipeTriggerDy = 58;

static Preferences gPrefs;
static int      gActiveSkin             = ${defaultSkinIdx};
static uint8_t  gBrightness             = kBrightness;
static bool     gPowerLedOn             = false;
static bool     gWaveAnimEnabled        = true;
static uint8_t  gAutoOffPreset          = 2;      // 0=不开, 1=1h, 2=2h, 3=3h
static uint32_t gLastActivityMs         = 0;
constexpr uint32_t kAutoSleepIdleMs     = 30000;  // 亮屏无操作 30 秒自动息屏
static constexpr uint32_t kAutoOffMsTable[4] = { 0UL, 3600000UL, 7200000UL, 10800000UL };
static bool     gThemePickerOpen        = false;
static bool     gSettingsBgDrawn        = false;
static int      gThemePickerIdx         = ${defaultSkinIdx};
static bool     gThemePickerWaitRelease = false;
static float    gWavePhase              = 0.0f;
static uint32_t gLastWaveAnimMs         = 0;

// ===================== PSRAM 离屏帧缓存 + 抗锯齿合成引擎 =====================
static int32_t  gOffX                   = 0;
static int32_t  gOffY                   = 0;
static bool     gPsramReady             = false;
static int      gCurrentPsramSkin       = -1;
static M5Canvas gSkinFrames[4];
static M5Canvas gTopSprite;
static M5Canvas gCenterSprite;
static M5Canvas gWaveSprite;
static M5Canvas gBrightSprite;
static M5Canvas gThumbSprite;

static inline const BuiltInSkin& activeSkin() {
  int idx = gActiveSkin;
  if (idx < 0 || idx >= kBuiltInSkinCount) idx = 0;
  return kBuiltInSkins[idx];
}

static void saveActiveSkin() {
  gPrefs.putInt("skin", gActiveSkin);
}

static void saveBrightness() {
  gPrefs.putUChar("bright", gBrightness);
}

static void savePowerLed() {
  gPrefs.putBool("pwrLed", gPowerLedOn);
}

static void saveWaveAnim() {
  gPrefs.putBool("waveAnim", gWaveAnimEnabled);
}

static void saveAutoOff() {
  gPrefs.putUChar("autoOff", gAutoOffPreset);
}

static inline void markUserActivity() {
  gLastActivityMs = millis();
}

static void applyPowerLed() {
  if (M5.getBoard() != m5::board_t::board_M5StopWatch) return;
  M5.Power.M5pm1.setLedEnLevel(gPowerLedOn);
  Serial.printf("[PWR] Green LED -> %s\\n", gPowerLedOn ? "ON" : "OFF");
}

// ===================== 红色电源键 (M5PM1) =====================
constexpr uint8_t  kPm1RegBtnStatus    = 0x48;  // bit0: BTN_STATE (1=pressed)
constexpr uint8_t  kPm1RegBtnCfg1      = 0x49;  // bit0: SINGLE_RST_DIS
constexpr uint8_t  kPm1RegBtnCfg2      = 0x4A;  // bit0: DOUBLE_OFF_DIS
constexpr uint32_t kPwrHoldMs             = ${pwrHoldMs};
constexpr uint32_t kPwrPollMs             = 25;
constexpr uint32_t kPwrPollSleepMs        = 30;
constexpr uint32_t kBatterySleepRefreshMs = 60000;

static bool     gPwrWasPressed         = false;
static bool     gPwrLongHandled        = false;
static uint32_t gPwrPressMs            = 0;
static uint32_t gLastPwrPollMs         = 0;
static uint32_t gLastPwrToggleMs       = 0;

struct SectorConfig {
  const char* label;
  const char* sublabel;
  const char* icon;
  const char* labelMode;
  uint32_t color;
  uint32_t accentColor;
  uint32_t textColor;
  uint8_t hidModifier;
  uint8_t hidKeycode;
  const char* actionGlyph;
  bool longPressRepeat;
};

static const SectorConfig kSectors[3] = {
  { "${escapeCppStr(s0.label)}", "${escapeCppStr(s0.sublabel)}", "${escapeCppStr(s0.icon)}", "${escapeCppStr(s0.labelMode)}", ${hexToCpp(s0.color)}, ${hexToCpp(s0.accentColor)}, ${hexToCpp(s0.textColor)}, ${a0.modifierCpp}, ${a0.keycode}, "${escapeCppStr(asciiGlyphForCpp(a0))}", ${s0.longPressRepeat ? 'true' : 'false'} },
  { "${escapeCppStr(s1.label)}", "${escapeCppStr(s1.sublabel)}", "${escapeCppStr(s1.icon)}", "${escapeCppStr(s1.labelMode)}", ${hexToCpp(s1.color)}, ${hexToCpp(s1.accentColor)}, ${hexToCpp(s1.textColor)}, ${a1.modifierCpp}, ${a1.keycode}, "${escapeCppStr(asciiGlyphForCpp(a1))}", ${s1.longPressRepeat ? 'true' : 'false'} },
  { "${escapeCppStr(s2.label)}", "${escapeCppStr(s2.sublabel)}", "${escapeCppStr(s2.icon)}", "${escapeCppStr(s2.labelMode)}", ${hexToCpp(s2.color)}, ${hexToCpp(s2.accentColor)}, ${hexToCpp(s2.textColor)}, ${a2.modifierCpp}, ${a2.keycode}, "${escapeCppStr(asciiGlyphForCpp(a2))}", ${s2.longPressRepeat ? 'true' : 'false'} },
};

static char gLastActionGlyph[16] = "";

// 交互时序参数
constexpr uint32_t kTouchDebounceMs     = 40;
constexpr uint32_t kRepeatHoldMs        = 200;
constexpr uint32_t kRepeatIntervalMs    = 100;
constexpr uint32_t kHighlightFlashMs    = 130;
constexpr uint32_t kBtnBHoldMs          = 700;
constexpr uint32_t kDoubleClickWindowMs = 300;
constexpr uint32_t kBatteryRefreshMs    = 5000;
constexpr uint8_t  kLowBatteryLevel     = 20;

// 马达参数
constexpr uint8_t  kHapticIntensity = 176;
constexpr uint8_t  kL3bEnIndex      = 7;

// ===================== 物理按键（BtnA=GPIO2，BtnB=GPIO1） =====================
constexpr int      kBtnAPin       = 2;
constexpr int      kBtnBPin       = 1;
constexpr uint32_t kBtnDebounceMs = 25;

struct Btn {
  int pin;
  bool raw;
  uint32_t lastChangeMs;
};

static Btn btnA = { kBtnAPin, false, 0 };
static Btn btnB = { kBtnBPin, false, 0 };

static bool     optionHeld     = false;
static bool     btnBHeld       = false;
static uint32_t btnBPressMs    = 0;
static uint32_t bReleaseMs     = 0;
static bool     bSinglePending = false;

// ===================== 触摸状态 =====================
static bool     touchActive       = false;
static int32_t  touchSector       = -1;
static uint32_t touchStartMs      = 0;
static bool     singleActionFired = false;
static bool     repeatLongPress   = false;
static uint32_t repeatLastMs      = 0;
static int32_t  highlight         = -1;
static uint32_t highlightSetMs    = 0;

// ===================== 电量快照 =====================
static uint32_t lastBatteryReadMs           = 0;
static int32_t  currentBatteryLevel         = -1;
static int8_t   currentChargingState        = -1;
static int32_t  lastDrawnBatteryLevel       = -100;
static int8_t   lastDrawnChargingState      = -100;
static int16_t  lastReportedBleBatteryLevel = -1;

// ===================== HID 发送（BLE 键盘） =====================
static void pressModifiers(uint8_t m) {
  if (m & 0x01) bleKeyboard.press(KEY_LEFT_CTRL);
  if (m & 0x02) bleKeyboard.press(KEY_LEFT_SHIFT);
  if (m & 0x04) bleKeyboard.press(KEY_LEFT_ALT);
  if (m & 0x08) bleKeyboard.press(KEY_LEFT_GUI);
  if (m & 0x10) bleKeyboard.press(KEY_RIGHT_CTRL);
  if (m & 0x20) bleKeyboard.press(KEY_RIGHT_SHIFT);
  if (m & 0x40) bleKeyboard.press(KEY_RIGHT_ALT);
  if (m & 0x80) bleKeyboard.press(KEY_RIGHT_GUI);
}
static void releaseModifiers(uint8_t m) {
  if (m & 0x01) bleKeyboard.release(KEY_LEFT_CTRL);
  if (m & 0x02) bleKeyboard.release(KEY_LEFT_SHIFT);
  if (m & 0x04) bleKeyboard.release(KEY_LEFT_ALT);
  if (m & 0x08) bleKeyboard.release(KEY_LEFT_GUI);
  if (m & 0x10) bleKeyboard.release(KEY_RIGHT_CTRL);
  if (m & 0x20) bleKeyboard.release(KEY_RIGHT_SHIFT);
  if (m & 0x40) bleKeyboard.release(KEY_RIGHT_ALT);
  if (m & 0x80) bleKeyboard.release(KEY_RIGHT_GUI);
}
static void sendHID(uint8_t modifier, uint8_t keycode) {
  if (!bleKeyboard.isConnected()) return;
  pressModifiers(modifier);
  if (keycode != 0) bleKeyboard.press(keycode);
  delay(60);
  if (keycode != 0) bleKeyboard.release(keycode);
  releaseModifiers(modifier);
  bleKeyboard.releaseAll();
}
static void tapKey(uint8_t keycode) {
  if (!bleKeyboard.isConnected()) return;
  bleKeyboard.press(keycode);
  delay(20);
  bleKeyboard.release(keycode);
  bleKeyboard.releaseAll();
}
static void pressOption() {
  if (optionHeld || !bleKeyboard.isConnected()) return;
  bleKeyboard.press(KEY_RIGHT_ALT);
  optionHeld = true;
}
static void releaseOption() {
  if (!optionHeld) return;
  bleKeyboard.release(KEY_RIGHT_ALT);
  bleKeyboard.releaseAll();
  optionHeld = false;
}

// ===================== 震动马达 =====================
static bool     gIoeReady       = false;
static bool     gVibrateActive  = false;
static uint32_t gVibrateUntilMs = 0;

static void setL3bRail(bool enabled) {
  auto& ioe1 = M5.getIOExpander(0);
  ioe1.setHighImpedance(kL3bEnIndex, false);
  ioe1.setDirection(kL3bEnIndex, true);
  ioe1.digitalWrite(kL3bEnIndex, enabled);
}

static void vibrateInit() {
  if (M5.getBoard() != m5::board_t::board_M5StopWatch) return;
  setL3bRail(true);
  M5.Power.setVibration(0);
  gIoeReady = true;
}

static void vibrate(uint8_t strength, uint32_t durationMs) {
  if (!gIoeReady) return;
  gVibrateUntilMs = millis() + durationMs;
  gVibrateActive  = true;
  M5.Power.setVibration(strength);
}

static void updateVibrator() {
  if (!gVibrateActive || (int32_t)(millis() - gVibrateUntilMs) < 0) return;
  gVibrateActive = false;
  M5.Power.setVibration(0);
}

// ===================== 图标 & 无缝主题背景绘制 =====================
static void drawSectorIcon(int32_t cx, int32_t cy, const char* icon, uint32_t fg) {
  if (!icon || strcmp(icon, "none") == 0) return;
  if (strcmp(icon, "copy") == 0) {
    M5.Display.drawRect(cx - 10, cy - 11, 14, 16, fg);
    M5.Display.drawRoundRect(cx - 3, cy - 4, 14, 16, 2, fg);
  } else if (strcmp(icon, "delete") == 0) {
    M5.Display.drawLine(cx - 12, cy, cx - 5, cy - 8, fg);
    M5.Display.drawLine(cx - 5, cy - 8, cx + 11, cy - 8, fg);
    M5.Display.drawLine(cx + 11, cy - 8, cx + 11, cy + 8, fg);
    M5.Display.drawLine(cx + 11, cy + 8, cx - 5, cy + 8, fg);
    M5.Display.drawLine(cx - 5, cy + 8, cx - 12, cy, fg);
    M5.Display.drawLine(cx - 1, cy - 4, cx + 6, cy + 4, fg);
    M5.Display.drawLine(cx + 6, cy - 4, cx - 1, cy + 4, fg);
  } else if (strcmp(icon, "paste") == 0) {
    M5.Display.drawRoundRect(cx - 9, cy - 8, 18, 19, 2, fg);
    M5.Display.fillRoundRect(cx - 4, cy - 11, 8, 5, 1, fg);
    M5.Display.drawLine(cx - 5, cy - 1, cx + 5, cy - 1, fg);
    M5.Display.drawLine(cx - 5, cy + 4, cx + 3, cy + 4, fg);
  } else if (strcmp(icon, "undo") == 0) {
    M5.Display.drawArc(cx + 2, cy + 2, 8, 10, 190, 40, fg);
    M5.Display.fillTriangle(cx - 8, cy - 1, cx - 12, cy - 7, cx - 3, cy - 7, fg);
  } else if (strcmp(icon, "cut") == 0) {
    M5.Display.drawCircle(cx - 6, cy + 6, 4, fg);
    M5.Display.drawCircle(cx + 6, cy + 6, 4, fg);
    M5.Display.drawLine(cx - 4, cy + 3, cx + 6, cy - 9, fg);
    M5.Display.drawLine(cx + 4, cy + 3, cx - 6, cy - 9, fg);
  } else if (strcmp(icon, "check") == 0) {
    M5.Display.drawLine(cx - 9, cy + 1, cx - 3, cy + 8, fg);
    M5.Display.drawLine(cx - 3, cy + 8, cx + 10, cy - 7, fg);
  }
}

static void drawScenicThemeBackground() {
  const BuiltInSkin& skin = activeSkin();
  const char* theme = skin.scenicTheme;
  if (strcmp(theme, "oz_emerald") == 0) {
    M5.Display.fillScreen(0x0D3B2EU);
    M5.Display.fillCircle(kCx, 145, 95, 0x16654AU);
    // 翡翠城剪影
    M5.Display.fillRect(205, 136, 14, 58, 0x10B981U);
    M5.Display.fillRect(224, 118, 18, 76, 0x10B981U);
    M5.Display.fillRect(246, 134, 14, 60, 0x10B981U);
    M5.Display.fillTriangle(222, 118, 233, 98, 244, 118, 0x34D399U);
    // 翠绿山丘
    M5.Display.fillCircle(120, 420, 220, 0x15803DU);
    M5.Display.fillCircle(350, 430, 220, 0x166534U);
    // 金砖小路
    M5.Display.fillTriangle(kCx - 4, 212, kCx - 52, 466, kCx + 56, 466, 0xF59E0BU);
    M5.Display.fillCircle(112, 345, 3, 0xFDE047U);
    M5.Display.fillCircle(358, 345, 3, 0xFDE047U);
  } else if (strcmp(theme, "fresh_meadow") == 0) {
    M5.Display.fillScreen(0x0EA5E9U);
    M5.Display.fillCircle(350, 88, 34, 0xFEF08AU);
    M5.Display.fillCircle(112, 92, 22, 0xE0F2FEU);
    M5.Display.fillCircle(134, 96, 18, 0xE0F2FEU);
    M5.Display.fillCircle(140, 440, 230, 0x22C55EU);
    M5.Display.fillCircle(340, 445, 220, 0x15803DU);
  } else if (strcmp(theme, "undersea_bubble") == 0) {
    M5.Display.fillScreen(0x0891B2U);
    // 海底花朵云与气泡
    M5.Display.fillCircle(106, 86, 16, 0xF472B6U);
    M5.Display.fillCircle(355, 92, 14, 0xC084FCU);
    M5.Display.fillCircle(kCx, 490, 190, 0xFBBF24U);
    M5.Display.drawCircle(152, 164, 11, 0xE0F2FEU);
    M5.Display.drawCircle(320, 178, 13, 0xE0F2FEU);
    M5.Display.drawCircle(296, 266, 9, 0xE0F2FEU);
  } else if (strcmp(theme, "sakura_garden") == 0) {
    M5.Display.fillScreen(0x2A183BU);
    M5.Display.fillCircle(325, 115, 26, 0xFFF1F2U);
    M5.Display.fillTriangle(0, 310, 130, 240, 260, 310, 0x3B185FU);
    M5.Display.fillTriangle(210, 310, 370, 232, 466, 310, 0x3B185FU);
    M5.Display.fillCircle(156, 86, 4, 0xFBCFE8U);
    M5.Display.fillCircle(218, 144, 4, 0xFBCFE8U);
  } else if (strcmp(theme, "sunset_ocean") == 0) {
    M5.Display.fillScreen(0xBE185DU);
    M5.Display.fillCircle(kCx, 226, 48, 0xFEF08AU);
    M5.Display.fillRect(0, 270, 466, 196, 0x1E40AFU);
    M5.Display.fillRect(0, 360, 466, 106, 0x090D24U);
  } else if (strcmp(theme, "starry_camp") == 0) {
    M5.Display.fillScreen(0x040711U);
    M5.Display.fillCircle(318, 92, 19, 0xFDE68AU);
    M5.Display.fillCircle(326, 86, 17, 0x040711U);
    M5.Display.fillTriangle(86, 316, 66, 372, 106, 372, 0x0F172AU);
    M5.Display.fillTriangle(380, 312, 360, 370, 400, 370, 0x0F172AU);
    M5.Display.fillCircle(kCx, 396, 28, 0xEA580CU);
  } else {
    M5.Display.fillScreen(skin.bg);
  }
}

static void drawSeparatorLine(float screenAngle) {
  const BuiltInSkin& skin = activeSkin();
  float rad = screenAngle * PI / 180.0f;
  int32_t x0 = kCx + (int32_t)lroundf(skin.innerRadius * cosf(rad));
  int32_t y0 = kCy + (int32_t)lroundf(skin.innerRadius * sinf(rad));
  int32_t x1 = kCx + (int32_t)lroundf(skin.outerRadius * cosf(rad));
  int32_t y1 = kCy + (int32_t)lroundf(skin.outerRadius * sinf(rad));
  M5.Display.drawLine(x0, y0, x1, y1, skin.divider);
}

static void drawDialTicks() {
  const BuiltInSkin& skin = activeSkin();
  if (!skin.showTicks) return;
  int32_t tickR = min((int32_t)220, skin.outerRadius);
  for (int i = 0; i < 60; i++) {
    float a = (i * 6.0f - 90.0f) * PI / 180.0f;
    bool major = (i % 5 == 0);
    int32_t len = major ? 8 : 4;
    int32_t x0 = kCx + (int32_t)lroundf((tickR - len) * cosf(a));
    int32_t y0 = kCy + (int32_t)lroundf((tickR - len) * sinf(a));
    int32_t x1 = kCx + (int32_t)lroundf(tickR * cosf(a));
    int32_t y1 = kCy + (int32_t)lroundf(tickR * sinf(a));
    M5.Display.drawLine(x0, y0, x1, y1, major ? skin.ring : kColorGray);
  }
}

static void drawBleStatus() {
  if (gThemePickerOpen || activeSkin().classicLayout || !kShowBleTop) return;
  bool conn = bleKeyboard.isConnected();
  uint32_t dot = conn ? kColorBleConn : kColorBleAdv;
  M5.Display.fillRoundRect(kCx - 44, 16, 88, 20, 10, 0x101622U);
  M5.Display.fillCircle(kCx - 28, 26, 3, dot);
  M5.Display.setTextDatum(middle_left);
  M5.Display.setTextSize(1);
  M5.Display.setTextColor(0xF8FAFCU, 0x101622U);
  M5.Display.drawString(conn ? "BLE OK" : "BLE ADV", kCx - 19, 26);
}

static void drawCenterHub() {
  const BuiltInSkin& skin = activeSkin();
  if (skin.innerRadius > 0) {
    M5.Display.fillCircle(kCx, kCy, skin.innerRadius - 2, skin.centerBg);
    M5.Display.drawCircle(kCx, kCy, skin.innerRadius - 2, skin.ring);
    if (kShowCenterBleDot) {
      uint32_t dot = bleKeyboard.isConnected() ? kColorBleConn : kColorBleAdv;
      M5.Display.fillCircle(kCx, kCy - (skin.innerRadius * 56) / 100, 3, dot);
    }
  }
  if (strcmp(kCenterMode, "none") != 0) {
    const char* txt = kCenterText;
    if (strcmp(kCenterMode, "lastAction") == 0 && gLastActionGlyph[0] != '\\0') {
      txt = gLastActionGlyph;
    }
    M5.Display.setTextDatum(middle_center);
    M5.Display.setTextColor(skin.centerText);
    M5.Display.setTextSize(1);
    M5.Display.drawString(txt, kCx, kCy + (skin.innerRadius > 0 ? 2 : 0));
  }
}

static void drawSectorContent(int32_t px, int32_t py, const SectorConfig& sc, uint32_t fg) {
  const char* mode = sc.labelMode;
  if (!mode || strcmp(mode, "none") == 0) return;
  if (strcmp(mode, "icon+text") == 0) {
    drawSectorIcon(px, py - 11, sc.icon, fg);
    M5.Display.setTextDatum(middle_center);
    M5.Display.setTextColor(fg);
    M5.Display.setTextSize(1);
    M5.Display.drawString(sc.label, px, py + 12);
  } else if (strcmp(mode, "icon") == 0) {
    drawSectorIcon(px, py, sc.icon, fg);
  } else {
    M5.Display.setTextDatum(middle_center);
    M5.Display.setTextColor(fg);
    M5.Display.setTextSize(1);
    M5.Display.drawString(sc.label, px, py);
  }
}

static void polarPoint(float deg, float radius, int32_t* outX, int32_t* outY) {
  float rad = deg * PI / 180.0f;
  *outX = kCx + (int32_t)lroundf(radius * cosf(rad));
  *outY = kCy + (int32_t)lroundf(radius * sinf(rad));
}

static void drawThemedPieBackdrop() {
  const BuiltInSkin& skin = activeSkin();
  const char* theme = skin.scenicTheme;
  int32_t rOuter = skin.outerRadius;
  M5.Display.fillScreen(skin.bg);
  if (strcmp(theme, "tactile_orange") == 0) {
    M5.Display.fillCircle(kCx, kCy + 3, rOuter + 2, 0xCFC8C3U);
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0xB8B0AAU);
  } else if (strcmp(theme, "tactile_mono") == 0) {
    M5.Display.fillCircle(kCx, kCy + 3, rOuter + 2, 0xCDD0D7U);
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0xB4B8C2U);
  } else if (strcmp(theme, "oz_emerald") == 0) {
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0x16654AU);
    M5.Display.fillCircle(36, 206, 2, 0xFDE047U);
    M5.Display.fillCircle(430, 224, 2, 0xFDE047U);
    M5.Display.fillCircle(48, 286, 2, 0x6EE7B7U);
    M5.Display.fillCircle(418, 174, 2, 0x6EE7B7U);
  } else if (strcmp(theme, "fresh_meadow") == 0) {
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0x38BDF8U);
    M5.Display.fillCircle(34, 214, 5, 0xE0F2FEU);
    M5.Display.fillCircle(432, 222, 5, 0xE0F2FEU);
  } else if (strcmp(theme, "undersea_bubble") == 0) {
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0x22D3EEU);
    M5.Display.drawCircle(36, 204, 5, 0xE0F2FEU);
    M5.Display.drawCircle(430, 246, 6, 0xE0F2FEU);
    M5.Display.drawCircle(46, 286, 4, 0xA5F3FCU);
  } else if (strcmp(theme, "sakura_garden") == 0) {
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0xF472B6U);
    M5.Display.fillCircle(38, 202, 3, 0xFBCFE8U);
    M5.Display.fillCircle(428, 232, 3, 0xFBCFE8U);
    M5.Display.fillCircle(48, 276, 2, 0xF9A8D4U);
  } else if (strcmp(theme, "sunset_ocean") == 0) {
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0xFB923CU);
    M5.Display.fillCircle(38, 228, 2, 0xFED7AAU);
    M5.Display.fillCircle(428, 228, 2, 0xFED7AAU);
  } else if (strcmp(theme, "starry_camp") == 0) {
    M5.Display.drawCircle(kCx, kCy, rOuter + 3, 0x1E293BU);
    M5.Display.fillCircle(40, 186, 2, 0xFDE68AU);
    M5.Display.fillCircle(426, 192, 2, 0xFDE68AU);
    M5.Display.fillCircle(38, 276, 2, 0x93C5FDU);
    M5.Display.fillCircle(428, 280, 2, 0x93C5FDU);
  }
}

static void drawThemedPieSectorAccents(int sectorIdx, float midDeg, bool highlighted) {
  if (highlighted) return;
  const BuiltInSkin& skin = activeSkin();
  const char* theme = skin.scenicTheme;
  float rOuter = (float)(skin.outerRadius - 22);
  float rInner = (float)(skin.innerRadius + 24);
  int32_t x = 0, y = 0;

  if (strcmp(theme, "undersea_bubble") == 0) {
    if (sectorIdx == 0) {
      // 海绵多孔质感圆点 (Copy)
      polarPoint(midDeg - 30.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 6, 0xD97706U);
      polarPoint(midDeg + 28.0f, rOuter - 4.0f, &x, &y); M5.Display.fillCircle(x, y, 5, 0xCA8A04U);
      polarPoint(midDeg - 16.0f, rInner + 6.0f, &x, &y); M5.Display.fillCircle(x, y, 4, 0xD97706U);
      polarPoint(midDeg + 34.0f, rInner + 14.0f, &x, &y); M5.Display.fillCircle(x, y, 5, 0xCA8A04U);
      polarPoint(midDeg + 6.0f,  rOuter + 4.0f, &x, &y); M5.Display.fillCircle(x, y, 4, 0xD97706U);
    } else if (sectorIdx == 1) {
      // 海洋高光气泡环 (Delete)
      polarPoint(midDeg - 28.0f, rOuter - 2.0f, &x, &y);
      M5.Display.drawCircle(x, y, 8, 0xE0F2FEU);
      M5.Display.fillCircle(x - 3, y - 3, 1, 0xFFFFFFU);
      polarPoint(midDeg + 26.0f, rOuter - 4.0f, &x, &y);
      M5.Display.drawCircle(x, y, 6, 0xE0F2FEU);
      M5.Display.fillCircle(x - 2, y - 2, 1, 0xFFFFFFU);
      polarPoint(midDeg - 14.0f, rInner + 8.0f, &x, &y);
      M5.Display.drawCircle(x, y, 5, 0xBAE6FDU);
      polarPoint(midDeg + 30.0f, rInner + 14.0f, &x, &y);
      M5.Display.drawCircle(x, y, 6, 0xE0F2FEU);
    } else {
      // 热带菠萝暖橙纹点 (Paste)
      polarPoint(midDeg - 30.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 4, 0xFED7AAU);
      polarPoint(midDeg + 30.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 4, 0xFED7AAU);
      polarPoint(midDeg, rOuter + 5.0f, &x, &y);  M5.Display.fillCircle(x, y, 3, 0xFEF08AU);
    }
  } else if (strcmp(theme, "oz_emerald") == 0) {
    uint32_t dotCol = (sectorIdx == 0) ? 0xFDE68AU : (sectorIdx == 1 ? 0x6EE7B7U : 0x34D399U);
    polarPoint(midDeg - 30.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 3, dotCol);
    polarPoint(midDeg + 30.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 3, dotCol);
    polarPoint(midDeg - 14.0f, rOuter + 6.0f, &x, &y); M5.Display.fillCircle(x, y, 2, dotCol);
    polarPoint(midDeg + 14.0f, rOuter + 6.0f, &x, &y); M5.Display.fillCircle(x, y, 2, dotCol);
  } else if (strcmp(theme, "fresh_meadow") == 0) {
    if (sectorIdx == 0) {
      polarPoint(midDeg - 28.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 4, 0xFEF08AU);
      polarPoint(midDeg + 28.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 4, 0xFEF08AU);
    } else if (sectorIdx == 1) {
      polarPoint(midDeg - 26.0f, rOuter - 2.0f, &x, &y);
      M5.Display.fillCircle(x, y, 5, 0xE0F2FEU);
      M5.Display.fillCircle(x + 5, y + 1, 4, 0xE0F2FEU);
      polarPoint(midDeg + 26.0f, rOuter - 2.0f, &x, &y);
      M5.Display.fillCircle(x, y, 4, 0xE0F2FEU);
    } else {
      for (int k = -2; k <= 2; k++) {
        if (k == 0) continue;
        int32_t x1 = 0, y1 = 0;
        polarPoint(midDeg + k * 14.0f, rOuter - 2.0f, &x, &y);
        polarPoint(midDeg + k * 14.0f, (float)(skin.outerRadius - 8), &x1, &y1);
        M5.Display.drawLine(x, y, x1, y1, 0x86EFACU);
      }
    }
  } else if (strcmp(theme, "sakura_garden") == 0) {
    uint32_t petalCol = (sectorIdx == 0) ? 0xFCE7F3U : (sectorIdx == 1 ? 0xE0E7FFU : 0xF5D0FEU);
    polarPoint(midDeg - 28.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 4, petalCol);
    polarPoint(midDeg + 28.0f, rOuter - 2.0f, &x, &y); M5.Display.fillCircle(x, y, 3, petalCol);
    polarPoint(midDeg + 16.0f, rInner + 8.0f, &x, &y); M5.Display.fillCircle(x, y, 2, petalCol);
  } else if (strcmp(theme, "sunset_ocean") == 0) {
    uint32_t arcCol = (sectorIdx == 0) ? 0xFED7AAU : (sectorIdx == 1 ? 0xBAE6FDU : 0x93C5FDU);
    M5.Display.drawArc(kCx, kCy, skin.outerRadius - 18, skin.outerRadius - 16, midDeg - 30.0f, midDeg + 30.0f, arcCol);
    if (sectorIdx == 1) {
      M5.Display.drawArc(kCx, kCy, skin.outerRadius - 28, skin.outerRadius - 26, midDeg - 20.0f, midDeg + 20.0f, 0xE0F2FEU);
    }
  } else if (strcmp(theme, "starry_camp") == 0) {
    uint32_t starCol = (sectorIdx == 0) ? 0xFDE68AU : (sectorIdx == 1 ? 0xE0F2FEU : 0x94A3B8U);
    polarPoint(midDeg - 30.0f, rOuter, &x, &y); M5.Display.fillCircle(x, y, 2, starCol);
    polarPoint(midDeg + 28.0f, rOuter - 4.0f, &x, &y); M5.Display.fillCircle(x, y, 3, starCol);
    polarPoint(midDeg - 18.0f, rInner + 10.0f, &x, &y); M5.Display.fillCircle(x, y, 2, starCol);
  }
}

static void drawCenterHubOverlay(int frameIdx) {
  if (!gPsramReady) return;
  const BuiltInSkin& skin = activeSkin();
  if (skin.classicLayout || strcmp(kCenterMode, "none") == 0) return;

  const int32_t spSize = 76;
  const int32_t localX = 233 - spSize / 2;
  const int32_t localY = 233 - spSize / 2;
  gSkinFrames[frameIdx].pushSprite(&gCenterSprite, -localX, -localY);

  if (kShowCenterBleDot && skin.innerRadius > 0) {
    uint32_t dot = bleKeyboard.isConnected() ? kColorBleConn : kColorBleAdv;
    int32_t dotOffset = (skin.innerRadius * 56) / 100;
    gCenterSprite.fillSmoothCircle(spSize / 2, spSize / 2 - dotOffset, 3, dot);
  }

  const char* txt = kCenterText;
  if (strcmp(kCenterMode, "lastAction") == 0 && gLastActionGlyph[0] != '\\0') {
    txt = gLastActionGlyph;
  }
  gCenterSprite.setFont(&fonts::efontCN_14_b);
  gCenterSprite.setTextDatum(middle_center);
  gCenterSprite.setTextColor(skin.centerText);
  gCenterSprite.setTextSize(1);
  gCenterSprite.drawString(txt, spSize / 2, spSize / 2 + 2);
  gCenterSprite.pushSprite(&M5.Display, gOffX + localX, gOffY + localY);
}

static void drawTopStatusOverlay(int frameIdx = 0) {
  if (!gPsramReady) return;
  const BuiltInSkin& skin = activeSkin();
  if (skin.classicLayout || (!kShowBleTop && !kShowBattery)) return;

  const int32_t spW = 168, spH = 26;
  const int32_t localX = 233 - spW / 2;
  const int32_t localY = 13;
  gSkinFrames[frameIdx].pushSprite(&gTopSprite, -localX, -localY);

  const int32_t pillX = 5, pillY = 2, pillW = 158, pillH = 22;
  gTopSprite.fillSmoothRoundRect(pillX - 1, pillY - 1, pillW + 2, pillH + 2, 12, 0x283448U);
  gTopSprite.fillSmoothRoundRect(pillX, pillY, pillW, pillH, 11, 0x101624U);

  bool conn = bleKeyboard.isConnected();
  uint32_t dot = conn ? kColorBleConn : kColorBleAdv;
  gTopSprite.fillSmoothCircle(pillX + 14, pillY + pillH / 2, 3, dot);
  gTopSprite.setFont(&fonts::Font2);
  gTopSprite.setTextDatum(middle_left);
  gTopSprite.setTextSize(1);
  gTopSprite.setTextColor(0xF8FAFCU);
  gTopSprite.drawString(conn ? "BLE OK" : "BLE ADV", pillX + 22, pillY + pillH / 2 + 1);

  if (kShowBattery) {
    gTopSprite.drawFastVLine(spW / 2 + 2, pillY + 6, 10, 0x475569U);
    uint32_t fg = kColorBatNormal;
    if (currentChargingState == 1) fg = kColorBatCharge;
    else if (currentBatteryLevel >= 0 && currentBatteryLevel <= kLowBatteryLevel) fg = kColorBatLow;

    const int32_t bx = spW / 2 + 10, by = pillY + 6;
    gTopSprite.drawRoundRect(bx, by, 17, 10, 2, fg);
    gTopSprite.fillRect(bx + 17, by + 3, 2, 4, fg);
    if (currentBatteryLevel >= 0) {
      int32_t lvl = currentBatteryLevel > 100 ? 100 : currentBatteryLevel;
      int32_t fw = (13 * lvl) / 100;
      if (fw > 0) gTopSprite.fillRect(bx + 2, by + 2, fw, 6, fg);
      char pctBuf[10];
      snprintf(pctBuf, sizeof(pctBuf), "%d%%", (int)currentBatteryLevel);
      gTopSprite.setTextColor(fg);
      gTopSprite.drawString(pctBuf, bx + 22, pillY + pillH / 2 + 1);
    } else {
      gTopSprite.setTextColor(kColorGray);
      gTopSprite.drawString("--", bx + 22, pillY + pillH / 2 + 1);
    }
  }

  gTopSprite.pushSprite(&M5.Display, gOffX + localX, gOffY + localY);
}

static bool initPsramSprites() {
  if (!psramFound()) {
    Serial.println("[SKIN] No PSRAM detected, using fallback renderer");
    return false;
  }
  for (int i = 0; i < 4; i++) {
    gSkinFrames[i].setPsram(true);
    gSkinFrames[i].setColorDepth(16);
    if (!gSkinFrames[i].createSprite(466, 466)) {
      Serial.printf("[SKIN] Failed createSprite(466,466) #%d\\n", i);
      return false;
    }
  }
  auto setupOverlay = [](M5Canvas& sp, int32_t w, int32_t h, const lgfx::IFont* font) -> bool {
    sp.setPsram(true);
    sp.setColorDepth(16);
    if (!sp.createSprite(w, h)) return false;
    if (font) sp.setFont(font);
    return true;
  };
  if (!setupOverlay(gTopSprite, 168, 26, &fonts::Font2)) return false;
  if (!setupOverlay(gCenterSprite, 76, 76, &fonts::efontCN_14_b)) return false;
  if (!setupOverlay(gWaveSprite, 216, 40, &fonts::FreeSansBold9pt7b)) return false;
  if (!setupOverlay(gBrightSprite, 368, 70, &fonts::FreeSansBold9pt7b)) return false;
  if (!setupOverlay(gThumbSprite, 230, 236, nullptr)) return false;
  return true;
}

static void loadActiveSkinToPsram(int idx) {
  if (!gPsramReady) return;
  if (idx < 0 || idx >= kSkinAssetCount) idx = 0;
  const SkinAsset& asset = kSkinAssets[idx];
  gSkinFrames[0].drawJpg(asset.idle, asset.idleLen, 0, 0);
  gSkinFrames[1].drawJpg(asset.p0,   asset.p0Len,   0, 0);
  gSkinFrames[2].drawJpg(asset.p1,   asset.p1Len,   0, 0);
  gSkinFrames[3].drawJpg(asset.p2,   asset.p2Len,   0, 0);
  gCurrentPsramSkin = idx;
  Serial.printf("[SKIN] Loaded '%s' into 4x PSRAM frames (freePSRAM=%u)\\n",
                asset.id, (unsigned)ESP.getFreePsram());
}

static void drawBatteryIndicator(bool force);
static void drawBalanceIndicator(int frameIdx = 0);

static void drawPie(int32_t highlightSector) {
  if (gPsramReady) {
    if (gCurrentPsramSkin != gActiveSkin) {
      loadActiveSkinToPsram(gActiveSkin);
    }
    int fIdx = (highlightSector >= 0 && highlightSector <= 2) ? (highlightSector + 1) : 0;
    gSkinFrames[fIdx].pushSprite(&M5.Display, gOffX, gOffY);
    drawCenterHubOverlay(fIdx);
    drawTopStatusOverlay(fIdx);
    drawBalanceIndicator(fIdx);
    return;
  }

  static const float kBaseStart[3] = { 270.0f, 150.0f, 30.0f };
  static const float kBaseEnd[3]   = { 390.0f, 270.0f, 150.0f };
  static const float kMidDeg[3]    = { 330.0f, 210.0f, 90.0f };
  const BuiltInSkin& skin = activeSkin();
  const int32_t rOuter = skin.outerRadius;
  const int32_t rInner = skin.innerRadius;
  const bool isTactileOrange = (strcmp(skin.scenicTheme, "tactile_orange") == 0);
  const bool isTactileMono   = (strcmp(skin.scenicTheme, "tactile_mono") == 0);

  M5.Display.startWrite();
  if (strcmp(skin.layoutMode, "themed_pie") == 0) {
    // 无接缝 120° 满扇区主题饼图（盲操推荐：零缝隙、无生硬黑白分割线）
    drawThemedPieBackdrop();
    drawDialTicks();
    for (int i = 0; i < 3; i++) {
      float a0 = kBaseStart[i] + kRotationDeg;
      float a1 = kBaseEnd[i] + kRotationDeg;
      bool hl = (highlightSector == i);
      if (hl && isTactileOrange) {
        // 编织橙底拟物按压：露出熔岩橙 #FF5400 内凹腔体边沿 + 下陷键帽
        M5.Display.fillArc(kCx, kCy, rInner, rOuter, a0, a1, 0xFF5400U);
        M5.Display.drawArc(kCx, kCy, rOuter - 2, rOuter, a0, a1, 0xB83B00U);
        M5.Display.drawArc(kCx, kCy, rInner, rInner + 2, a0, a1, 0xCC4400U);
        M5.Display.fillArc(kCx, kCy, rInner + 6, rOuter - 6, a0 + 2.5f, a1 - 2.5f, 0xD8D1CCU);
        M5.Display.drawArc(kCx, kCy, rOuter - 7, rOuter - 6, a0 + 2.5f, a1 - 2.5f, 0xFF6A1AU);
      } else if (hl && isTactileMono) {
        // 拟物黑白按压：加深下陷灰 #CFD2D8 + 深凹内阴影边沿
        M5.Display.fillArc(kCx, kCy, rInner, rOuter, a0, a1, 0xCFD2D8U);
        M5.Display.drawArc(kCx, kCy, rOuter - 4, rOuter, a0, a1, 0x8F95A0U);
        M5.Display.drawArc(kCx, kCy, rInner, rInner + 3, a0, a1, 0xA6ACB6U);
        M5.Display.drawArc(kCx, kCy, rOuter - 6, rOuter - 5, a0 + 1.5f, a1 - 1.5f, 0xB6BCC6U);
      } else {
        uint32_t fill = hl ? skin.flash : skin.secColor[i];
        M5.Display.fillArc(kCx, kCy, rInner, rOuter, a0, a1, fill);
        if (isTactileOrange || isTactileMono) {
          M5.Display.drawArc(kCx, kCy, rOuter - 2, rOuter, a0, a1, skin.secAccent[i]);
        }
        drawThemedPieSectorAccents(i, kMidDeg[i] + kRotationDeg, hl);
      }
    }
    if (isTactileOrange || isTactileMono) {
      drawSeparatorLine(270.0f + kRotationDeg);
      drawSeparatorLine(150.0f + kRotationDeg);
      drawSeparatorLine(30.0f + kRotationDeg);
    }
    const float centroidR = (float)(rInner + rOuter) * 0.5f;
    for (int i = 0; i < 3; i++) {
      int32_t px = 0, py = 0;
      polarPoint(kMidDeg[i] + kRotationDeg, centroidR, &px, &py);
      bool hl = (highlightSector == i);
      uint32_t fg = hl ? ((isTactileOrange || isTactileMono) ? 0x1F2024U : 0x0F172AU) : skin.secText[i];
      drawSectorContent(px, py, kSectors[i], fg);
    }
    if (skin.showOuterRing) {
      M5.Display.drawCircle(kCx, kCy, rOuter, skin.ring);
    }
  } else if (strcmp(skin.layoutMode, "pie") == 0) {
    const float halfGap = skin.classicLayout ? 0.0f : (kSectorGapDeg * 0.5f);
    M5.Display.fillScreen(skin.bg);
    drawDialTicks();
    for (int i = 0; i < 3; i++) {
      float a0 = kBaseStart[i] + kRotationDeg + halfGap;
      float a1 = kBaseEnd[i] + kRotationDeg - halfGap;
      bool hl = (highlightSector == i);
      uint32_t fill = hl ? skin.flash : skin.secColor[i];
      M5.Display.fillArc(kCx, kCy, rInner, rOuter, a0, a1, fill);
    }
    const float centroidR = (float)(rInner + rOuter) * 0.5f;
    for (int i = 0; i < 3; i++) {
      int32_t px = 0, py = 0;
      polarPoint(kMidDeg[i] + kRotationDeg, centroidR, &px, &py);
      bool hl = (highlightSector == i);
      uint32_t fg = hl ? 0x0F172AU : skin.secText[i];
      if (!skin.classicLayout) {
        drawSectorContent(px, py, kSectors[i], fg);
      }
    }
    if (skin.showOuterRing) {
      M5.Display.drawCircle(kCx, kCy, rOuter, skin.ring);
    }
    if (halfGap <= 0.01f && (skin.classicLayout || kBorderWidth > 0)) {
      drawSeparatorLine(270.0f + kRotationDeg);
      drawSeparatorLine(150.0f + kRotationDeg);
      drawSeparatorLine(30.0f + kRotationDeg);
    }
  } else {
    // 无缝主题画布 + 悬浮圆形徽章（无任何扇区缝隙）
    drawScenicThemeBackground();
    drawDialTicks();
    for (int i = 0; i < 3; i++) {
      int32_t px = 0, py = 0;
      polarPoint(kMidDeg[i] + kRotationDeg, 114.0f, &px, &py);
      bool hl = (highlightSector == i);
      uint32_t fill = hl ? skin.flash : skin.secColor[i];
      uint32_t fg = hl ? 0x0F172AU : skin.secText[i];
      M5.Display.fillCircle(px, py, kPadRadius, fill);
      M5.Display.drawCircle(px, py, kPadRadius, hl ? 0xFFFFFFU : skin.secAccent[i]);
      drawSectorContent(px, py, kSectors[i], fg);
    }
  }

  drawCenterHub();
  drawBleStatus();
  M5.Display.endWrite();
}

static void clearHighlight() {
  if (highlight != -1) {
    highlight = -1;
    if (!gThemePickerOpen) drawPie(-1);
  }
}

static void redrawWatchface() {
  drawPie(-1);
  if (!gPsramReady || activeSkin().classicLayout) {
    drawBatteryIndicator(true);
    drawBalanceIndicator(0);
  }
}

// ===================== 表端设置与主题选择器（顶部下滑打开） =====================
static uint8_t brightnessFromSliderX(int16_t tx) {
  int16_t localX = tx - gOffX;
  float ratio = (float)(localX - 69) / (float)(397 - 69);
  if (ratio < 0.0f) ratio = 0.0f;
  if (ratio > 1.0f) ratio = 1.0f;
  return (uint8_t)(30 + (int)lroundf(ratio * 225.0f));
}

static void drawPickerBrightnessBar() {
  // Row 1: 全宽亮度滑条 (360x32) | Row 2: 绿灯 / 波浪 / 自动关机4档 (3 x 112x32)
  const int32_t sx = 4, sy = 1, sw = 360, sh = 32, sr = 16;
  const int32_t py = 37, pw = 112, ph = 32, pr = 16;
  const int32_t pxLed = 8, pxWave = 128, pxOff = 248;
  static const char* kAutoOffLabels[4] = { "关机 关", "关机 1h", "关机 2h", "关机 3h" };
  const uint8_t offIdx = (gAutoOffPreset < 4) ? gAutoOffPreset : 0;

  float ratio = (float)((int)gBrightness - 30) / 225.0f;
  if (ratio < 0.0f) ratio = 0.0f;
  if (ratio > 1.0f) ratio = 1.0f;
  int32_t knobX = sx + sr + (int32_t)lroundf(ratio * (float)(sw - sr * 2));
  int32_t fillW = max(sr * 2, knobX - sx + 6);
  if (fillW > sw - 2) fillW = sw - 2;

  if (gPsramReady) {
    gBrightSprite.fillScreen(0x04060BU);

    // Row 1: 亮度滑条 (360x32)
    gBrightSprite.fillSmoothRoundRect(sx - 1, sy - 1, sw + 2, sh + 2, sr + 1, 0x2B3850U);
    gBrightSprite.fillSmoothRoundRect(sx, sy, sw, sh, sr, 0x161E2EU);
    gBrightSprite.fillSmoothRoundRect(sx + 1, sy + 1, fillW, sh - 2, sr - 1, 0xF59E0BU);

    gBrightSprite.fillSmoothCircle(knobX, sy + sh / 2, 13, 0xCBD5E1U);
    gBrightSprite.fillSmoothCircle(knobX, sy + sh / 2, 12, 0xFFFFFFU);

    // 左侧抗锯齿太阳图标
    const int32_t sunX = sx + 16, sunY = sy + sh / 2;
    uint32_t sunCol = (ratio > 0.14f) ? 0x422006U : 0xCBD5E1U;
    gBrightSprite.fillSmoothCircle(sunX, sunY, 4, sunCol);
    for (int k = 0; k < 8; k++) {
      float a = k * PI / 4.0f;
      int32_t rx0 = sunX + (int32_t)lroundf(cosf(a) * 6.0f);
      int32_t ry0 = sunY + (int32_t)lroundf(sinf(a) * 6.0f);
      int32_t rx1 = sunX + (int32_t)lroundf(cosf(a) * 8.0f);
      int32_t ry1 = sunY + (int32_t)lroundf(sinf(a) * 8.0f);
      gBrightSprite.drawLine(rx0, ry0, rx1, ry1, sunCol);
    }

    char pctBuf[16];
    snprintf(pctBuf, sizeof(pctBuf), "%d%%", (int)((gBrightness * 100) / 255));
    gBrightSprite.setFont(&fonts::FreeSansBold9pt7b);
    gBrightSprite.setTextSize(1);
    if (ratio > 0.65f) {
      gBrightSprite.setTextDatum(middle_left);
      gBrightSprite.setTextColor(0x422006U);
      gBrightSprite.drawString(pctBuf, sx + 34, sy + sh / 2 + 1);
    } else {
      gBrightSprite.setTextDatum(middle_right);
      gBrightSprite.setTextColor(0xF8FAFCU);
      gBrightSprite.drawString(pctBuf, sx + sw - 12, sy + sh / 2 + 1);
    }

    // Row 2 胶囊 1: 电源绿灯开关
    gBrightSprite.fillSmoothRoundRect(pxLed - 1, py - 1, pw + 2, ph + 2, pr + 1, gPowerLedOn ? 0x22C55EU : 0x2B3850U);
    gBrightSprite.fillSmoothRoundRect(pxLed, py, pw, ph, pr, gPowerLedOn ? 0x10281EU : 0x161E2EU);
    gBrightSprite.fillSmoothCircle(pxLed + 18, py + ph / 2, 4, gPowerLedOn ? 0x22C55EU : 0x475569U);
    gBrightSprite.setFont(&fonts::efontCN_14_b);
    gBrightSprite.setTextDatum(middle_left);
    gBrightSprite.setTextColor(gPowerLedOn ? 0x4ADE80U : 0x94A3B8U);
    gBrightSprite.drawString(gPowerLedOn ? "绿灯 开" : "绿灯 关", pxLed + 28, py + ph / 2);

    // Row 2 胶囊 2: DeepSeek 波浪开关
    gBrightSprite.fillSmoothRoundRect(pxWave - 1, py - 1, pw + 2, ph + 2, pr + 1, gWaveAnimEnabled ? 0x38BDF8U : 0x2B3850U);
    gBrightSprite.fillSmoothRoundRect(pxWave, py, pw, ph, pr, gWaveAnimEnabled ? 0x0C2233U : 0x161E2EU);
    gBrightSprite.fillSmoothCircle(pxWave + 18, py + ph / 2, 4, gWaveAnimEnabled ? 0x38BDF8U : 0x475569U);
    gBrightSprite.setTextColor(gWaveAnimEnabled ? 0x7DD3FCU : 0x94A3B8U);
    gBrightSprite.drawString(gWaveAnimEnabled ? "波浪 开" : "波浪 关", pxWave + 28, py + ph / 2);

    // Row 2 胶囊 3: 闲置自动关机 4 档 (不开 / 1h / 2h / 3h)
    bool offActive = (offIdx > 0);
    gBrightSprite.fillSmoothRoundRect(pxOff - 1, py - 1, pw + 2, ph + 2, pr + 1, offActive ? 0xF59E0BU : 0x2B3850U);
    gBrightSprite.fillSmoothRoundRect(pxOff, py, pw, ph, pr, offActive ? 0x261C0CU : 0x161E2EU);
    gBrightSprite.fillSmoothCircle(pxOff + 18, py + ph / 2, 4, offActive ? 0xF59E0BU : 0x475569U);
    gBrightSprite.setTextColor(offActive ? 0xFCD34DU : 0x94A3B8U);
    gBrightSprite.drawString(kAutoOffLabels[offIdx], pxOff + 28, py + ph / 2);

    gBrightSprite.pushSprite(&M5.Display, gOffX + 49, gOffY + 289);
    return;
  }

  const int32_t ox = gOffX + 49, oy = gOffY + 289;
  M5.Display.startWrite();
  M5.Display.fillRect(ox, oy, 368, 70, 0x04060BU);
  M5.Display.fillSmoothRoundRect(ox + sx, oy + sy, sw, sh, sr, 0x161E2EU);
  M5.Display.fillSmoothRoundRect(ox + sx + 1, oy + sy + 1, fillW, sh - 2, sr - 1, 0xF59E0BU);
  M5.Display.fillSmoothCircle(ox + knobX, oy + sy + sh / 2, 12, 0xFFFFFFU);

  M5.Display.setTextDatum(middle_left);
  M5.Display.fillSmoothRoundRect(ox + pxLed, oy + py, pw, ph, pr, gPowerLedOn ? 0x10281EU : 0x161E2EU);
  M5.Display.setTextColor(gPowerLedOn ? 0x4ADE80U : 0x94A3B8U);
  M5.Display.drawString(gPowerLedOn ? "绿灯 开" : "绿灯 关", ox + pxLed + 24, oy + py + ph / 2);

  M5.Display.fillSmoothRoundRect(ox + pxWave, oy + py, pw, ph, pr, gWaveAnimEnabled ? 0x0C2233U : 0x161E2EU);
  M5.Display.setTextColor(gWaveAnimEnabled ? 0x7DD3FCU : 0x94A3B8U);
  M5.Display.drawString(gWaveAnimEnabled ? "波浪 开" : "波浪 关", ox + pxWave + 24, oy + py + ph / 2);

  M5.Display.fillSmoothRoundRect(ox + pxOff, oy + py, pw, ph, pr, (offIdx > 0) ? 0x261C0CU : 0x161E2EU);
  M5.Display.setTextColor((offIdx > 0) ? 0xFCD34DU : 0x94A3B8U);
  M5.Display.drawString(kAutoOffLabels[offIdx], ox + pxOff + 24, oy + py + ph / 2);
  M5.Display.endWrite();
}

static void drawThemePicker() {
  const BuiltInSkin& sk = kBuiltInSkins[gThemePickerIdx];
  if (gPsramReady && gThemePickerIdx >= 0 && gThemePickerIdx < kSkinAssetCount) {
    if (!gSettingsBgDrawn) {
      M5.Display.startWrite();
      M5.Display.fillScreen(0x000000U);
      M5.Display.drawJpg(kSettingsBg, kSettingsBgLen, gOffX, gOffY);
      M5.Display.endWrite();
      gSettingsBgDrawn = true;
    }
    const SkinAsset& asset = kSkinAssets[gThemePickerIdx];
    gThumbSprite.drawJpg(asset.thumb, asset.thumbLen, 0, 0);
    gThumbSprite.pushSprite(&M5.Display, gOffX + 118, gOffY + 62);
    drawPickerBrightnessBar();
    return;
  }

  M5.Display.startWrite();
  M5.Display.fillScreen(0x000000U);
  M5.Display.setTextDatum(middle_center);
  M5.Display.setTextSize(1);
  M5.Display.setTextColor(0xF8FAFCU);
  M5.Display.drawString("表盘设置", kCx, gOffY + 42);

  const int32_t pvY = gOffY + 172;
  M5.Display.fillSmoothCircle(kCx, pvY, 78, sk.bg);
  M5.Display.fillArc(kCx, pvY, 16, 74, 270.0f, 390.0f, sk.secColor[0]);
  M5.Display.fillArc(kCx, pvY, 16, 74, 150.0f, 270.0f, sk.secColor[1]);
  M5.Display.fillArc(kCx, pvY, 16, 74, 30.0f,  150.0f, sk.secColor[2]);

  M5.Display.fillSmoothCircle(gOffX + 68, pvY, 34, 0x182032U);
  M5.Display.fillTriangle(gOffX + 61, pvY, gOffX + 75, pvY - 10, gOffX + 75, pvY + 10, 0xF8FAFCU);
  M5.Display.fillSmoothCircle(gOffX + 398, pvY, 34, 0x182032U);
  M5.Display.fillTriangle(gOffX + 405, pvY, gOffX + 391, pvY - 10, gOffX + 391, pvY + 10, 0xF8FAFCU);

  char titleBuf[48];
  snprintf(titleBuf, sizeof(titleBuf), "%s (%d/%d)", sk.name, gThemePickerIdx + 1, kBuiltInSkinCount);
  M5.Display.setTextColor(0xF8FAFCU);
  M5.Display.drawString(titleBuf, kCx, gOffY + 276);

  M5.Display.fillSmoothRoundRect(gOffX + 96,  gOffY + 362, 126, 52, 26, 0x1B2335U);
  M5.Display.setTextColor(0xCBD5E1U);
  M5.Display.drawString("取消", gOffX + 159, gOffY + 388);

  M5.Display.fillSmoothRoundRect(gOffX + 236, gOffY + 362, 134, 52, 26, 0x2563EBU);
  M5.Display.setTextColor(0xFFFFFFU);
  M5.Display.drawString("保存使用", gOffX + 303, gOffY + 388);
  M5.Display.endWrite();

  drawPickerBrightnessBar();
}

// ===================== 触摸判定 =====================
static bool readTouchScreen(int16_t* outX, int16_t* outY) {
  if (M5.Display.touch() == nullptr) return false;
  auto t = M5.Touch.getDetail();
  if (!t.isPressed()) return false;
  *outX = t.x;
  *outY = t.y;
  return true;
}

static int32_t sectorAt(int16_t tx, int16_t ty) {
  const BuiltInSkin& skin = activeSkin();
  float dx = (float)(tx - kCx), dy = (float)(ty - kCy);
  float r = sqrtf(dx * dx + dy * dy);
  bool isThemedPie = (strcmp(skin.layoutMode, "themed_pie") == 0);
  int32_t maxR = isThemedPie ? 233 : ((strcmp(skin.layoutMode, "pie") == 0) ? skin.outerRadius : 214);
  if (r > maxR || r < skin.innerRadius) return -1;
  float angle = atan2f(dy, dx) * 180.0f / PI - kRotationDeg;
  angle = fmodf(angle, 360.0f);
  if (angle < 0.0f) angle += 360.0f;
  if (angle >= 270.0f || angle < 30.0f)       return 0;
  else if (angle >= 150.0f && angle < 270.0f) return 1;
  else                                        return 2;
}

static void triggerSectorAction(int32_t sector) {
  const SectorConfig& sc = kSectors[sector];
  strncpy(gLastActionGlyph, sc.actionGlyph, sizeof(gLastActionGlyph) - 1);
  gLastActionGlyph[sizeof(gLastActionGlyph) - 1] = '\\0';
  if (gPsramReady) {
    int fIdx = (highlight >= 0 && highlight <= 2) ? (highlight + 1) : 0;
    drawCenterHubOverlay(fIdx);
  }
  if (sc.hidModifier == 0 && sc.hidKeycode == KEY_BACKSPACE) {
    tapKey(KEY_BACKSPACE);
  } else {
    sendHID(sc.hidModifier, sc.hidKeycode);
  }
}

static void handleTouch() {
  if (gScreenAsleep) return;  // 息屏状态锁定触摸防误触

  int16_t tx = 0, ty = 0;
  bool touching = readTouchScreen(&tx, &ty);
  if (touching) markUserActivity();
  uint32_t now = millis();

  static bool    pickerTracking       = false;
  static bool    pickerDraggingBright = false;
  static uint8_t lastDrawnBright      = 0;
  static int16_t pickerStartX = 0, pickerStartY = 0;
  static int16_t pickerLastX  = 0, pickerLastY  = 0;

  // 设置与主题选择器激活时的独立触摸与手势交互
  if (gThemePickerOpen) {
    if (touching) {
      if (gThemePickerWaitRelease) return;
      if (pickerDraggingBright) {
        gBrightness = brightnessFromSliderX(tx);
        M5.Display.setBrightness(gBrightness);
        if (abs((int)gBrightness - (int)lastDrawnBright) >= 3) {
          lastDrawnBright = gBrightness;
          drawPickerBrightnessBar();
        }
        return;
      }
      if (!pickerTracking) {
        int16_t lx = tx - gOffX, ly = ty - gOffY;
        if (lx >= 45 && lx <= 421 && ly >= 284 && ly <= 324) {
          pickerDraggingBright = true;
          gBrightness = brightnessFromSliderX(tx);
          lastDrawnBright = gBrightness;
          M5.Display.setBrightness(gBrightness);
          drawPickerBrightnessBar();
          return;
        }
        pickerTracking = true;
        pickerStartX = pickerLastX = tx;
        pickerStartY = pickerLastY = ty;
      } else {
        pickerLastX = tx;
        pickerLastY = ty;
      }
      return;
    }

    if (pickerDraggingBright) {
      pickerDraggingBright = false;
      saveBrightness();
      drawPickerBrightnessBar();
      vibrate(kHapticIntensity, 15);
      return;
    }

    if (gThemePickerWaitRelease) {
      gThemePickerWaitRelease = false;
      pickerTracking = false;
      return;
    }
    if (!pickerTracking) return;
    pickerTracking = false;

    int16_t dx = pickerLastX - pickerStartX;
    int16_t dy = pickerLastY - pickerStartY;
    if (dy <= -60 && abs(dy) > abs(dx)) {
      // 上滑关闭设置
      gThemePickerOpen = false;
      gSettingsBgDrawn = false;
      vibrate(kHapticIntensity, 20);
      redrawWatchface();
      return;
    }
    if (abs(dx) >= 55 && abs(dx) > abs(dy)) {
      // 左右滑切换皮肤
      if (dx < 0) gThemePickerIdx = (gThemePickerIdx + 1) % kBuiltInSkinCount;
      else gThemePickerIdx = (gThemePickerIdx + kBuiltInSkinCount - 1) % kBuiltInSkinCount;
      vibrate(kHapticIntensity, 18);
      drawThemePicker();
      return;
    }

    int16_t tapX = pickerStartX - gOffX, tapY = pickerStartY - gOffY;
    if (tapX >= 14 && tapX <= 132 && tapY >= 100 && tapY <= 244) {
      gThemePickerIdx = (gThemePickerIdx + kBuiltInSkinCount - 1) % kBuiltInSkinCount;
      vibrate(kHapticIntensity, 18);
      drawThemePicker();
    } else if (tapX >= 334 && tapX <= 452 && tapY >= 100 && tapY <= 244) {
      gThemePickerIdx = (gThemePickerIdx + 1) % kBuiltInSkinCount;
      vibrate(kHapticIntensity, 18);
      drawThemePicker();
    } else if (tapY >= 325 && tapY <= 360 && tapX >= 45 && tapX <= 173) {
      gPowerLedOn = !gPowerLedOn;
      savePowerLed();
      applyPowerLed();
      vibrate(kHapticIntensity, 18);
      drawPickerBrightnessBar();
    } else if (tapY >= 325 && tapY <= 360 && tapX >= 174 && tapX <= 293) {
      gWaveAnimEnabled = !gWaveAnimEnabled;
      saveWaveAnim();
      vibrate(kHapticIntensity, 18);
      drawPickerBrightnessBar();
      Serial.printf("[UI] WaveAnim -> %s\\n", gWaveAnimEnabled ? "ON" : "OFF");
    } else if (tapY >= 325 && tapY <= 360 && tapX >= 294 && tapX <= 421) {
      gAutoOffPreset = (gAutoOffPreset + 1) % 4;
      saveAutoOff();
      markUserActivity();
      vibrate(kHapticIntensity, 18);
      drawPickerBrightnessBar();
      Serial.printf("[PWR] AutoOff preset -> %uh\\n", (unsigned)gAutoOffPreset);
    } else if (tapX >= 232 && tapX <= 394 && tapY >= 361 && tapY <= 440) {
      gActiveSkin = gThemePickerIdx;
      saveActiveSkin();
      loadActiveSkinToPsram(gActiveSkin);
      gThemePickerOpen = false;
      gSettingsBgDrawn = false;
      touchActive = false;
      touchSector = -1;
      highlight = -1;
      vibrate(kHapticIntensity, 40);
      redrawWatchface();
    } else if (tapX >= 72 && tapX <= 228 && tapY >= 361 && tapY <= 440) {
      gThemePickerOpen = false;
      gSettingsBgDrawn = false;
      touchActive = false;
      touchSector = -1;
      highlight = -1;
      vibrate(kHapticIntensity, 20);
      redrawWatchface();
    }
    return;
  }

  static int16_t touchStartX = 0, touchStartY = 0;
  static bool    topSwipeArmed     = false;
  static bool    topSwipeTriggered = false;

  if (touching) {
    if (!touchActive) {
      touchActive = true;
      touchSector = -1;
      touchStartMs = now;
      touchStartX = tx;
      touchStartY = ty;
      topSwipeArmed = (ty <= kTopSwipeStartY);
      topSwipeTriggered = false;
      singleActionFired = false;
      repeatLongPress = false;
      repeatLastMs = 0;
      return;
    }

    if (topSwipeArmed) {
      int16_t dx = tx - touchStartX;
      int16_t dy = ty - touchStartY;
      if (dy >= kTopSwipeTriggerDy && dy > abs(dx)) {
        // 从顶部往下滑 >= 58px：直接打开设置与主题切换界面
        topSwipeTriggered = true;
        topSwipeArmed = false;
        gThemePickerOpen = true;
        gSettingsBgDrawn = false;
        gThemePickerIdx = gActiveSkin;
        gThemePickerWaitRelease = true;
        touchActive = false;
        touchSector = -1;
        repeatLongPress = false;
        singleActionFired = false;
        highlight = -1;
        vibrate(kHapticIntensity, 30);
        drawThemePicker();
      }
      return;
    }

    if (now - touchStartMs < kTouchDebounceMs) return;

    int32_t sector = sectorAt(tx, ty);
    if (sector < 0) {
      touchSector = -1;
      if (!repeatLongPress) clearHighlight();
      return;
    }

    if (touchSector != sector) {
      touchSector = sector;
      highlight = sector;
      highlightSetMs = now;
      drawPie(sector);
      vibrate(kHapticIntensity, 25);
    }

    if (kSectors[sector].longPressRepeat) {
      if (!repeatLongPress && (now - touchStartMs) >= kRepeatHoldMs) {
        repeatLongPress = true;
        repeatLastMs = now;
        highlight = sector;
        drawPie(sector);
        triggerSectorAction(sector);
        vibrate(kHapticIntensity, 20);
      }
      if (repeatLongPress && (now - repeatLastMs) >= kRepeatIntervalMs) {
        vibrate(kHapticIntensity, 12);
        triggerSectorAction(sector);
        repeatLastMs = now;
      }
    } else {
      if (!singleActionFired) {
        singleActionFired = true;
        triggerSectorAction(sector);
      }
    }
  } else {
    if (touchActive) {
      uint32_t held = now - touchStartMs;
      if (topSwipeArmed && !topSwipeTriggered) {
        int32_t tapSec = sectorAt(touchStartX, touchStartY);
        if (tapSec >= 0 && held >= kTouchDebounceMs) {
          highlight = tapSec;
          highlightSetMs = now;
          drawPie(tapSec);
          vibrate(kHapticIntensity, 22);
          triggerSectorAction(tapSec);
        }
      } else if (!topSwipeArmed && touchSector >= 0 && kSectors[touchSector].longPressRepeat &&
          !repeatLongPress && held >= kTouchDebounceMs && held < kRepeatHoldMs) {
        vibrate(kHapticIntensity, 20);
        triggerSectorAction(touchSector);
      }
      touchActive = false;
      touchSector = -1;
      topSwipeArmed = false;
      topSwipeTriggered = false;
      repeatLongPress = false;
      singleActionFired = false;
      clearHighlight();
    }
  }

  if (highlight >= 0 && !repeatLongPress && (now - highlightSetMs) >= kHighlightFlashMs) {
    clearHighlight();
  }
}

// ===================== 物理按键 =====================
static bool readBtn(Btn& b) {
  bool raw = (digitalRead(b.pin) == LOW);
  if (raw != b.raw) {
    uint32_t now = millis();
    if (now - b.lastChangeMs >= kBtnDebounceMs) {
      b.raw = raw;
      b.lastChangeMs = now;
    }
  }
  return b.raw;
}

static void handleButtons() {
  bool a = readBtn(btnA);
  bool b = readBtn(btnB);
  uint32_t now = millis();
  static bool aPrev = false, bPrev = false;
  if (a || b || a != aPrev || b != bPrev) markUserActivity();

  if (!gScreenAsleep && gThemePickerOpen) {
    if (optionHeld) releaseOption();
    bSinglePending = false;
    btnBHeld = false;
    if (a && !aPrev) {
      gThemePickerIdx = (gThemePickerIdx + kBuiltInSkinCount - 1) % kBuiltInSkinCount;
      vibrate(kHapticIntensity, 18);
      drawThemePicker();
    }
    if (b && !bPrev) {
      gThemePickerIdx = (gThemePickerIdx + 1) % kBuiltInSkinCount;
      vibrate(kHapticIntensity, 18);
      drawThemePicker();
    }
    aPrev = a;
    bPrev = b;
    return;
  }

  if (a && !aPrev) pressOption();
  if (!a && aPrev) releaseOption();
  aPrev = a;

  if (b && !bPrev) {
    if (bSinglePending && (now - bReleaseMs) < kDoubleClickWindowMs) {
      bSinglePending = false;
      sendHID(0x02, KEY_RETURN);
      btnBHeld = true;
    } else {
      btnBPressMs = now;
      btnBHeld = false;
    }
  }
  if (b && !btnBHeld && (now - btnBPressMs) >= kBtnBHoldMs) {
    btnBHeld = true;
    sendHID(0x08, 'z');
  }
  if (!b && bPrev) {
    if (!btnBHeld) {
      bSinglePending = true;
      bReleaseMs = now;
    }
    btnBHeld = false;
  }
  bPrev = b;

  if (bSinglePending && !b && (now - bReleaseMs) >= kDoubleClickWindowMs) {
    bSinglePending = false;
    sendHID(0x00, KEY_RETURN);
  }
}

// ===================== 电量与 DeepSeek 余额 =====================
static void updateBatterySnapshot(bool force, uint32_t minIntervalMs = kBatteryRefreshMs) {
  uint32_t now = millis();
  if (!force && (now - lastBatteryReadMs) < minIntervalMs) return;
  lastBatteryReadMs = now;

  currentBatteryLevel = M5.Power.getBatteryLevel();
  const auto charging = M5.Power.isCharging();
  currentChargingState = charging == m5::Power_Class::is_charging_t::is_charging ? 1
                       : charging == m5::Power_Class::is_charging_t::is_discharging ? 0 : -1;

  if (currentBatteryLevel >= 0) {
    uint8_t bleLevel = currentBatteryLevel > 100 ? 100 : (uint8_t)currentBatteryLevel;
    if (bleLevel != lastReportedBleBatteryLevel) {
      bleKeyboard.setBatteryLevel(bleLevel);
      lastReportedBleBatteryLevel = bleLevel;
    }
  }
}

static uint32_t lerpColor24(uint32_t c0, uint32_t c1, float t) {
  if (t <= 0.0f) return c0;
  if (t >= 1.0f) return c1;
  int32_t r0 = (c0 >> 16) & 0xFF, g0 = (c0 >> 8) & 0xFF, b0 = c0 & 0xFF;
  int32_t r1 = (c1 >> 16) & 0xFF, g1 = (c1 >> 8) & 0xFF, b1 = c1 & 0xFF;
  uint32_t r = (uint32_t)lroundf(r0 + (r1 - r0) * t);
  uint32_t g = (uint32_t)lroundf(g0 + (g1 - g0) * t);
  uint32_t b = (uint32_t)lroundf(b0 + (b1 - b0) * t);
  return (r << 16) | (g << 8) | b;
}

static void drawBottomStatusPillFrame() {
  const BuiltInSkin& skin = activeSkin();
  if (skin.classicLayout || (!kShowBattery && !kShowBalance)) return;
  int32_t pillW = (kShowBattery && kShowBalance) ? 176 : 96;
  int32_t pillX = kCx - pillW / 2;
  M5.Display.fillRoundRect(pillX, kBottomY, pillW, 22, 11, 0x101622U);
  M5.Display.drawRoundRect(pillX, kBottomY, pillW, 22, 11, 0x2A3242U);
}

static void drawBatteryIndicator(bool force) {
  updateBatterySnapshot(force);
  if (gScreenAsleep || gThemePickerOpen || !kShowBattery) return;
  if (!force && currentBatteryLevel == lastDrawnBatteryLevel &&
      currentChargingState == lastDrawnChargingState) {
    return;
  }
  lastDrawnBatteryLevel  = currentBatteryLevel;
  lastDrawnChargingState = currentChargingState;

  const BuiltInSkin& skin = activeSkin();
  if (gPsramReady && !skin.classicLayout) {
    int fIdx = (highlight >= 0 && highlight <= 2) ? (highlight + 1) : 0;
    drawTopStatusOverlay(fIdx);
    return;
  }
  uint32_t fg = kColorBatNormal;
  if (currentChargingState == 1) fg = kColorBatCharge;
  else if (currentBatteryLevel >= 0 && currentBatteryLevel <= kLowBatteryLevel) fg = kColorBatLow;

  if (skin.classicLayout) {
    const int32_t iconW = 40, iconH = 18, iconX = 130, iconY = kBottomY + 2, pctX = iconX + iconW + 8;
    M5.Display.fillRect(iconX - 4, kBottomY - 2, 92, 32, skin.bg);
    M5.Display.drawRoundRect(iconX, iconY, iconW, iconH, 3, 0xFFFFFFU);
    M5.Display.fillRect(iconX + iconW, iconY + 6, 3, 8, 0xFFFFFFU);
    M5.Display.setTextDatum(top_left);
    M5.Display.setTextSize(1);
    if (currentBatteryLevel >= 0) {
      int32_t lvl = currentBatteryLevel > 100 ? 100 : currentBatteryLevel;
      int32_t fillW = ((iconW - 6) * lvl) / 100;
      if (fillW > 0) M5.Display.fillRect(iconX + 3, iconY + 3, fillW, iconH - 6, fg);
      M5.Display.setTextColor(fg, skin.bg);
      M5.Display.setCursor(pctX, kBottomY + 6);
      M5.Display.printf("%d%%", (int)currentBatteryLevel);
    } else {
      M5.Display.setTextColor(kColorGray, skin.bg);
      M5.Display.setCursor(pctX, kBottomY + 6);
      M5.Display.print("--");
    }
    if (currentChargingState == 1) {
      M5.Display.drawLine(iconX + 22, iconY + 3,  iconX + 15, iconY + 11, 0xFFFF00U);
      M5.Display.drawLine(iconX + 15, iconY + 11, iconX + 23, iconY + 11, 0xFFFF00U);
      M5.Display.drawLine(iconX + 23, iconY + 11, iconX + 16, iconY + 16, 0xFFFF00U);
    }
  } else if (skin.balanceWave && kShowBalance) {
    // 液态波浪余额条模式下，底部留给波浪条，电量胶囊置于顶部 BLE 下方安全区
    int32_t bx = kCx - 28;
    int32_t by = 40;
    M5.Display.fillRoundRect(kCx - 36, by - 3, 72, 16, 8, 0x101622U);
    M5.Display.drawRoundRect(bx, by, 18, 10, 2, fg);
    M5.Display.fillRect(bx + 18, by + 3, 2, 4, fg);
    if (currentBatteryLevel >= 0) {
      int32_t lvl = currentBatteryLevel > 100 ? 100 : currentBatteryLevel;
      int32_t fillW = (14 * lvl) / 100;
      if (fillW > 0) M5.Display.fillRect(bx + 2, by + 2, fillW, 6, fg);
      M5.Display.setTextDatum(middle_left);
      M5.Display.setTextSize(1);
      M5.Display.setTextColor(fg, 0x101622U);
      M5.Display.setCursor(bx + 23, by + 1);
      M5.Display.printf("%d%%", (int)currentBatteryLevel);
    }
  } else {
    drawBottomStatusPillFrame();
    int32_t bx = kShowBalance ? (kCx - 77) : (kCx - 32);
    int32_t by = kBottomY + 5;
    M5.Display.drawRoundRect(bx, by, 22, 11, 2, fg);
    M5.Display.fillRect(bx + 22, by + 3, 2, 5, fg);
    if (currentBatteryLevel >= 0) {
      int32_t lvl = currentBatteryLevel > 100 ? 100 : currentBatteryLevel;
      int32_t fillW = (18 * lvl) / 100;
      if (fillW > 0) M5.Display.fillRect(bx + 2, by + 2, fillW, 7, fg);
      M5.Display.setTextDatum(middle_left);
      M5.Display.setTextSize(1);
      M5.Display.setTextColor(fg, 0x101622U);
      M5.Display.setCursor(bx + 27, by + 2);
      M5.Display.printf("%d%%", (int)currentBatteryLevel);
    }
  }
}

static void drawBalanceWaveBar(int frameIdx = 0) {
  if (gScreenAsleep || gThemePickerOpen || !kShowBalance) return;
  char buf[32];
  portENTER_CRITICAL(&gBalanceMux);
  strncpy(buf, gBalance, sizeof(buf) - 1);
  buf[sizeof(buf) - 1] = '\\0';
  portEXIT_CRITICAL(&gBalanceMux);

  const int32_t pillW = 212;
  const int32_t pillH = 36;
  const int32_t pillR = 11;
  const int32_t localPillY = 376;

  float balVal = (buf[0] != '\\0') ? strtof(buf, nullptr) : 0.0f;
  float ratio = 0.64f;
  if (buf[0] != '\\0') {
    float dynMax = fmaxf(kBalanceMax, ceilf(balVal / 20.0f) * 20.0f);
    ratio = (dynMax > 0.01f) ? (balVal / dynMax) : 0.64f;
    if (ratio < 0.08f) ratio = 0.08f;
    if (ratio > 0.94f) ratio = 0.94f;
  }

  if (gPsramReady) {
    const int32_t spW = 216, spH = 40;
    const int32_t localSpX = 233 - spW / 2;
    const int32_t localSpY = 374;
    const int32_t px = 2, py = 2;

    gSkinFrames[frameIdx].pushSprite(&gWaveSprite, -localSpX, -localSpY);
    gWaveSprite.fillSmoothRoundRect(px - 1, py - 1, pillW + 2, pillH + 2, pillR + 1, 0x283448U);
    gWaveSprite.fillSmoothRoundRect(px, py, pillW, pillH, pillR, 0x0E121BU);

    const float fillX = (float)px + (float)pillW * ratio;
    const float waveAmp = gWaveAnimEnabled ? ((ratio > 0.92f || ratio < 0.10f) ? 2.4f : 4.2f) : 0.0f;
    const float cornerR = 10.0f;

    for (int32_t dy = 1; dy < pillH - 1; dy++) {
      float chordInset = 0.0f;
      if (dy < 11) {
        float relY = 11.0f - (float)dy;
        chordInset = cornerR - sqrtf(fmaxf(0.0f, cornerR * cornerR - relY * relY));
      } else if (dy > 24) {
        float relY = (float)dy - 24.0f;
        chordInset = cornerR - sqrtf(fmaxf(0.0f, cornerR * cornerR - relY * relY));
      }
      int32_t xMin = px + 1 + (int32_t)ceilf(chordInset);
      int32_t xMaxBound = px + pillW - 2 - (int32_t)ceilf(chordInset);

      float wx = fillX
          + sinf((float)dy * 0.28f + gWavePhase) * waveAmp
          + cosf((float)dy * 0.54f - gWavePhase * 1.35f) * (waveAmp * 0.45f);
      int32_t xEnd = (int32_t)lroundf(wx);
      if (xEnd > xMaxBound) xEnd = xMaxBound;
      if (xEnd < xMin) continue;

      // 右侧 16px 柔和青蓝透光光晕
      int32_t bleedMax = min(xMaxBound, xEnd + 16);
      for (int32_t bx = xEnd + 1; bx <= bleedMax; bx += 2) {
        int32_t bw = min(2, bleedMax - bx + 1);
        float bt = (float)(bx - xEnd) / 16.0f;
        gWaveSprite.drawFastHLine(bx, py + dy, bw, lerpColor24(0x1E65B8U, 0x0E121BU, bt));
      }

      // 薄荷绿 (0x7BE8B0) -> 钴蓝 (0x1358E8) -> 电光青 (0x4FD1FF) 三段平滑渐变
      const int32_t step = 2;
      float denom = fmaxf(1.0f, fillX - (float)px);
      for (int32_t x = xMin; x <= xEnd; x += step) {
        int32_t segW = min(step, xEnd - x + 1);
        float t = (float)(x - px) / denom;
        if (t < 0.0f) t = 0.0f;
        if (t > 1.0f) t = 1.0f;
        uint32_t col = (t < 0.38f)
            ? lerpColor24(0x7BE8B0U, 0x1358E8U, t / 0.38f)
            : lerpColor24(0x1358E8U, 0x4FD1FFU, fminf(1.0f, (t - 0.38f) / 0.62f));
        gWaveSprite.drawFastHLine(x, py + dy, segW, col);
      }

      // 2px 亮白青液面边缘线
      gWaveSprite.drawFastHLine(max(xMin, xEnd - 1), py + dy, 2, 0xE0F4FFU);
    }

    // 4 颗微光气泡粒子（波浪关闭时隐藏）
    if (gWaveAnimEnabled) {
      const int32_t spCoords[4][2] = {
        { (int32_t)lroundf(fillX + 5.0f + sinf(gWavePhase * 1.1f) * 2.5f), py + 7  },
        { (int32_t)lroundf(fillX - 5.0f + cosf(gWavePhase * 1.3f) * 2.5f), py + 15 },
        { (int32_t)lroundf(fillX + 6.0f + sinf(gWavePhase * 0.8f + 2.1f) * 2.0f), py + 23 },
        { (int32_t)lroundf(fillX - 4.0f + cosf(gWavePhase + 1.1f) * 2.0f), py + 30 },
      };
      const uint32_t spCol[4] = { 0xE0F2FEU, 0xA7F3D0U, 0x7DD3FCU, 0xE0F4FFU };
      for (int s = 0; s < 4; s++) {
        int32_t sxp = spCoords[s][0];
        if (sxp > px + 14 && sxp < px + pillW - 14) {
          gWaveSprite.fillCircle(sxp, spCoords[s][1], 1, spCol[s]);
        }
      }
    }

    // 左侧双行标题 + 右侧粗体余额
    gWaveSprite.setTextSize(1);
    gWaveSprite.setTextDatum(middle_left);
    gWaveSprite.setFont(&fonts::Font2);
    gWaveSprite.setTextColor(0xFFFFFFU);
    gWaveSprite.drawString("DEEPSEEK", px + 11, py + 12);

    gWaveSprite.setFont(&fonts::Font0);
    gWaveSprite.setTextColor(0xF1F5F9U);
    gWaveSprite.drawString("BALANCE", px + 11, py + 26);

    gWaveSprite.setFont(&fonts::FreeSansBold9pt7b);
    gWaveSprite.setTextDatum(middle_right);
    gWaveSprite.setTextColor(0xFFFFFFU);
    char valText[40];
    if (buf[0] != '\\0') snprintf(valText, sizeof(valText), "%s", buf);
    else snprintf(valText, sizeof(valText), "--");
    gWaveSprite.drawString(valText, px + pillW - 11, py + pillH / 2 + 1);
    if (buf[0] != '\\0') {
      int32_t vw = gWaveSprite.textWidth(valText);
      int32_t yx = px + pillW - 18 - vw;
      int32_t yMid = py + pillH / 2;
      if (yx > px + 88) {
        gWaveSprite.drawLine(yx - 4, yMid - 5, yx, yMid - 1, 0xFFFFFFU);
        gWaveSprite.drawLine(yx + 4, yMid - 5, yx, yMid - 1, 0xFFFFFFU);
        gWaveSprite.drawFastVLine(yx, yMid - 1, 6, 0xFFFFFFU);
        gWaveSprite.drawFastHLine(yx - 3, yMid, 7, 0xFFFFFFU);
        gWaveSprite.drawFastHLine(yx - 3, yMid + 3, 7, 0xFFFFFFU);
      }
    }

    gWaveSprite.pushSprite(&M5.Display, gOffX + localSpX, gOffY + localSpY);
    return;
  }

  const int32_t pillX = kCx - pillW / 2;
  const int32_t pillY = localPillY;
  const int32_t midY  = pillY + pillH / 2;

  M5.Display.startWrite();
  M5.Display.fillSmoothRoundRect(pillX, pillY, pillW, pillH, pillR, 0x0E121BU);
  const float fillX = (float)pillX + (float)pillW * ratio;
  const float waveAmp = gWaveAnimEnabled ? 4.2f : 0.0f;
  for (int32_t dy = 2; dy < pillH - 2; dy++) {
    float wx = fillX + sinf((float)dy * 0.28f + gWavePhase) * waveAmp;
    int32_t xEnd = min(pillX + pillW - 4, (int32_t)lroundf(wx));
    if (xEnd > pillX + 4) {
      M5.Display.drawFastHLine(pillX + 4, pillY + dy, xEnd - pillX - 4, 0x1E7BFFU);
      M5.Display.drawFastHLine(xEnd - 1, pillY + dy, 2, 0xE0F4FFU);
    }
  }
  M5.Display.setTextSize(1);
  M5.Display.setTextColor(0xFFFFFFU);
  M5.Display.setTextDatum(middle_left);
  M5.Display.drawString("DEEPSEEK", pillX + 12, midY);
  M5.Display.setTextDatum(middle_right);
  char valText[40];
  if (buf[0] != '\\0') snprintf(valText, sizeof(valText), "%s", buf);
  else snprintf(valText, sizeof(valText), "--");
  M5.Display.drawString(valText, pillX + pillW - 12, midY);
  M5.Display.endWrite();
}

static void drawBalanceIndicator(int frameIdx) {
  if (gScreenAsleep || gThemePickerOpen || !kShowBalance) return;
  const BuiltInSkin& skin = activeSkin();
  if (!skin.classicLayout && (skin.balanceWave || kBalanceWave)) {
    drawBalanceWaveBar(frameIdx);
    return;
  }

  char buf[32];
  portENTER_CRITICAL(&gBalanceMux);
  strncpy(buf, gBalance, sizeof(buf) - 1);
  buf[sizeof(buf) - 1] = '\\0';
  portEXIT_CRITICAL(&gBalanceMux);

  if (skin.classicLayout) {
    const int32_t balX = 236;
    M5.Display.fillRect(balX - 4, kBottomY - 2, 128, 32, skin.bg);
    M5.Display.setTextDatum(top_left);
    M5.Display.setTextSize(1);
    M5.Display.setTextColor(buf[0] != '\\0' ? skin.dsColor : kColorGray, skin.bg);
    M5.Display.setCursor(balX, kBottomY + 6);
    M5.Display.print("DS ");
    M5.Display.print(buf[0] != '\\0' ? buf : "--");
  } else {
    int32_t balX = kShowBattery ? (kCx + 7) : (kCx - 28);
    M5.Display.fillRect(balX, kBottomY + 3, 74, 16, 0x101622U);
    M5.Display.setTextDatum(top_left);
    M5.Display.setTextSize(1);
    M5.Display.setTextColor(buf[0] != '\\0' ? skin.dsColor : kColorGray, 0x101622U);
    M5.Display.setCursor(balX, kBottomY + 7);
    M5.Display.print("DS ");
    M5.Display.print(buf[0] != '\\0' ? buf : "--");
  }
}

// ===================== 红色电源键控制（短按息屏/亮屏，长按关机） =====================
static void enterScreenSleep() {
  if (gScreenAsleep) return;
  gScreenAsleep = true;

  // 1. 清理触摸、设置页与按键残留状态
  touchActive = false;
  highlight = -1;
  gThemePickerOpen = false;
  gThemePickerWaitRelease = false;
  gSettingsBgDrawn = false;
  bSinglePending = false;
  btnBHeld = false;
  if (optionHeld) releaseOption();

  // 2. 停止震动马达 PWM 输出并息屏熄灭电源绿灯（保留 3V3_L3B 电源轨常供，因 AMOLED 与其共用供电、断电会丢失屏幕初始化导致无法亮屏）
  gVibrateActive = false;
  M5.Power.setVibration(0);
  if (M5.getBoard() == m5::board_t::board_M5StopWatch) {
    M5.Power.M5pm1.setLedEnLevel(false);
  }

  // 3. 息屏后由 loop() 直接跳过 M5.update() 与 handleTouch()，消除 200Hz I2C 轮询；无需反复复位触摸芯片

  // 4. AMOLED 写入纯黑画面（像素零电流）并将亮度归零（避免底层 raw 0x10 导致 CO5300 唤醒黑屏）
  M5.Display.setBrightness(0);
  M5.Display.fillScreen(0x000000U);
  M5.Display.display();
  M5.Display.waitDisplay();

  // 5. BLE 切至低功耗连接参数并停止已连接时的冗余广播
  applyBlePowerProfile(true);

  // 6. ESP32-S3 降频至 80MHz（保持 APB=80MHz，保证 BLE PHY 100% 稳定不断连）
  setCpuFrequencyMhz(80);

  gPwrWasPressed = false;
  gPwrLongHandled = false;
  gLastPwrToggleMs = millis();
  if (M5.getBoard() == m5::board_t::board_M5StopWatch) {
    (void)M5.Power.M5pm1.readRegister8(kPm1RegBtnStatus);
  }

  NimBLEServer* srv = NimBLEDevice::getServer();
  size_t peers = srv ? srv->getConnectedCount() : 0;
  Serial.printf("[PWR] Ultra-Low-Power Sleep ON (CPU=%uMHz, OLED=BLACK+BR0, L3B=KEEP, BLE=LP, peers=%u, bat=%dmV)\\n",
                (unsigned)getCpuFrequencyMhz(), (unsigned)peers, (int)M5.Power.getBatteryVoltage());
}

static void wakeScreen() {
  if (!gScreenAsleep) return;

  // 1. 优先恢复 ESP32-S3 240MHz 全速并刷新活动时间戳
  setCpuFrequencyMhz(240);
  markUserActivity();
  gScreenAsleep = false;
  gSettingsBgDrawn = false;
  gBalanceDirty = false;

  // 2. 恢复 BLE 快速连接参数与发射功率
  applyBlePowerProfile(false);

  // 3. 重新激活 3V3_L3B 马达电源轨与用户设定的绿灯状态
  if (gIoeReady) setL3bRail(true);
  applyPowerLed();

  // 4. 先重绘整帧表盘再恢复亮度，确保瞬间亮屏无黑屏或闪白
  if (gBrightness < 30) gBrightness = kBrightness;
  updateBatterySnapshot(true);
  redrawWatchface();
  M5.Display.display();
  M5.Display.waitDisplay();
  M5.Display.setBrightness(gBrightness);
  vibrate(kHapticIntensity, 20);

  gPwrWasPressed = false;
  gPwrLongHandled = false;
  gLastPwrToggleMs = millis();
  if (M5.getBoard() == m5::board_t::board_M5StopWatch) {
    (void)M5.Power.M5pm1.readRegister8(kPm1RegBtnStatus);
  }

  NimBLEServer* srv = NimBLEDevice::getServer();
  size_t peers = srv ? srv->getConnectedCount() : 0;
  Serial.printf("[PWR] Full Wake (CPU=%uMHz, OLED=ON(br=%u), L3B=ON, BLE=FAST, peers=%u, bat=%dmV)\\n",
                (unsigned)getCpuFrequencyMhz(), (unsigned)gBrightness, (unsigned)peers, (int)M5.Power.getBatteryVoltage());
}

static void performPowerOff() {
  Serial.println("[PWR] Long press -> Power Off");
  if (gScreenAsleep) {
    setCpuFrequencyMhz(240);
    if (gIoeReady) setL3bRail(true);
    M5.Display.setBrightness(gBrightness);
  }
  vibrate(kHapticIntensity, 120);
  delay(130);
  M5.Power.setVibration(0);
  M5.Display.fillScreen(0x000000U);
  M5.Display.setTextDatum(middle_center);
  M5.Display.setTextColor(0xEF4444U);
  M5.Display.drawString("Power Off", kCx, kCy);
  M5.Display.display();
  M5.Display.waitDisplay();
  delay(220);
  M5.Display.setBrightness(0);
  M5.Display.fillScreen(0x000000U);
  M5.Display.display();

  // 等待松手避免松手瞬间误触发再次上电
  uint32_t waitStart = millis();
  while ((M5.Power.M5pm1.readRegister8(kPm1RegBtnStatus) & 0x01) != 0 &&
         (millis() - waitStart) < 1500) {
    delay(20);
  }
  M5.Power.powerOff();
}

static void handlePowerButton() {
  if (M5.getBoard() != m5::board_t::board_M5StopWatch) return;
  uint32_t now = millis();
  const uint32_t pollMs = gScreenAsleep ? kPwrPollSleepMs : kPwrPollMs;
  if ((now - gLastPwrPollMs) < pollMs) return;
  gLastPwrPollMs = now;

  uint8_t btnReg = M5.Power.M5pm1.readRegister8(kPm1RegBtnStatus);
  bool pressed = (btnReg & 0x01) != 0;
  bool latchedTap = (btnReg & 0x80) != 0;  // M5PM1 硬件锁存的按键触发标志（读后自动清零）
  if (pressed || latchedTap) markUserActivity();

  if (pressed && !gPwrWasPressed) {
    gPwrWasPressed = true;
    gPwrLongHandled = false;
    gPwrPressMs = now;
  } else if (pressed && gPwrWasPressed && !gPwrLongHandled) {
    if ((now - gPwrPressMs) >= kPwrHoldMs) {
      gPwrLongHandled = true;
      performPowerOff();
    }
  } else if (!pressed && gPwrWasPressed) {
    gPwrWasPressed = false;
    if (!gPwrLongHandled && (now - gLastPwrToggleMs) >= 250) {
      Serial.printf("[PWR] RedBtn release -> %s\\n", gScreenAsleep ? "WAKE" : "SLEEP");
      if (gScreenAsleep) wakeScreen();
      else enterScreenSleep();
    }
  } else if (!pressed && !gPwrWasPressed && latchedTap) {
    // 捕获在两次 I2C 轮询间隙内完成按下并松开的超短按，杜绝漏检
    if ((now - gLastPwrToggleMs) >= 250) {
      Serial.printf("[PWR] RedBtn latched tap -> %s\\n", gScreenAsleep ? "WAKE" : "SLEEP");
      if (gScreenAsleep) wakeScreen();
      else enterScreenSleep();
    }
  }
}

void setup() {
  auto cfg = M5.config();
  cfg.serial_baudrate = 115200;
  cfg.internal_spk = false;
  M5.begin(cfg);

  // 接管 M5PM1 红色按键：禁用单击硬复位与双击默认关机，保留短按息屏/亮屏 + 长按关机
  if (M5.getBoard() == m5::board_t::board_M5StopWatch) {
    M5.Power.M5pm1.bitOn(kPm1RegBtnCfg1, 0x01);  // SINGLE_RST_DIS = 1
    M5.Power.M5pm1.bitOn(kPm1RegBtnCfg2, 0x01);  // DOUBLE_OFF_DIS = 1
    (void)M5.Power.M5pm1.readRegister8(kPm1RegBtnStatus);  // 清除开机按键锁存标志
    gLastPwrToggleMs = millis();
  }

  M5.Display.setRotation(0);
  M5.Display.setFont(&fonts::efontCN_14_b);
  M5.Display.setBrightness(kBrightness);

  vibrateInit();
  vibrate(kHapticIntensity, 150);
  delay(300);
  vibrate(kHapticIntensity, 150);
  delay(150);

  kCx = M5.Display.width() / 2;
  kCy = M5.Display.height() / 2;
  gOffX = kCx - 233;
  gOffY = kCy - 233;

  pinMode(kBtnAPin, INPUT_PULLUP);
  pinMode(kBtnBPin, INPUT_PULLUP);

  // 从 ESP32 NVS 读取上次保存的表端皮肤、亮度与电源绿灯开关
  if (gPrefs.begin("swhid", false)) {
    int savedSkin = gPrefs.getInt("skin", gActiveSkin);
    if (savedSkin >= 0 && savedSkin < kBuiltInSkinCount) {
      gActiveSkin = savedSkin;
    }
    uint8_t savedBright = gPrefs.getUChar("bright", kBrightness);
    if (savedBright >= 30) {
      gBrightness = savedBright;
      M5.Display.setBrightness(gBrightness);
    }
    gPowerLedOn = gPrefs.getBool("pwrLed", false);
    gWaveAnimEnabled = gPrefs.getBool("waveAnim", true);
    uint8_t savedAutoOff = gPrefs.getUChar("autoOff", 2);
    if (savedAutoOff <= 3) gAutoOffPreset = savedAutoOff;
  }
  gThemePickerIdx = gActiveSkin;
  markUserActivity();

  Serial.begin(115200);
  applyPowerLed();
  Serial.printf("[PWR] Config: waveAnim=%s autoOff=%uh autoSleep=%us\\n",
                gWaveAnimEnabled ? "ON" : "OFF", (unsigned)gAutoOffPreset, (unsigned)(kAutoSleepIdleMs / 1000));
  M5.Display.fillScreen(0x000000U);
  gPsramReady = initPsramSprites();
  if (gPsramReady) {
    loadActiveSkinToPsram(gActiveSkin);
  }

  bleKeyboard.begin();
  updateBatterySnapshot(true);
  drawPie(-1);
  if (!gPsramReady || activeSkin().classicLayout) {
    drawBatteryIndicator(true);
    drawBalanceIndicator(0);
  }

  if (kShowClippedBleOrig) {
    M5.Display.setTextDatum(top_left);
    M5.Display.setTextColor(0x00FF00U);
    M5.Display.setCursor(2, 2);
    M5.Display.print("BLE KB OK");
  }

  Serial.println("[StopWatchHID] BLE keyboard advertising as StopWatchHID");
}

static void handleSerialDiag() {
  while (Serial.available() > 0) {
    int c = Serial.read();
    if (c == 's' || c == 'S') {
      enterScreenSleep();
    } else if (c == 'w' || c == 'W') {
      wakeScreen();
    } else if (c == 'i' || c == 'I') {
      NimBLEServer* srv = NimBLEDevice::getServer();
      NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
      size_t peers = srv ? srv->getConnectedCount() : 0;
      bool isAdv = adv ? adv->isAdvertising() : false;
      Serial.printf("[PWR-STAT] asleep=%d cpu=%uMHz bleConn=%d peers=%u adv=%d wave=%d autoOff=%uh idle=%lus bat=%d%% (%dmV)\\n",
                    gScreenAsleep ? 1 : 0, (unsigned)getCpuFrequencyMhz(),
                    bleKeyboard.isConnected() ? 1 : 0, (unsigned)peers, isAdv ? 1 : 0,
                    gWaveAnimEnabled ? 1 : 0, (unsigned)gAutoOffPreset,
                    (unsigned long)((millis() - gLastActivityMs) / 1000UL),
                    (int)currentBatteryLevel, (int)M5.Power.getBatteryVoltage());
    }
  }
}

void loop() {
  handleSerialDiag();
  handlePowerButton();

  if (gBleApplyParamsPending && (millis() - gBleConnectMs) >= 600) {
    gBleApplyParamsPending = false;
    applyBlePowerProfile(gScreenAsleep);
  }

  static bool lastConnected = false;
  bool connected = bleKeyboard.isConnected();
  if (connected != lastConnected) {
    lastConnected = connected;
    if (!gScreenAsleep) {
      if (gPsramReady && !activeSkin().classicLayout) {
        int fIdx = (highlight >= 0 && highlight <= 2) ? (highlight + 1) : 0;
        drawTopStatusOverlay(fIdx);
        drawCenterHubOverlay(fIdx);
      } else {
        drawBleStatus();
      }
    }
    Serial.println(connected ? "[BLE] connected" : "[BLE] disconnected");
  }

  // 闲置自动关机检测（按预设 1h / 2h / 3h 执行，设为 0 则不自动关机）
  if (gAutoOffPreset > 0 && gAutoOffPreset < 4 &&
      !optionHeld && !btnA.raw && !btnB.raw && !touchActive) {
    uint32_t limitMs = kAutoOffMsTable[gAutoOffPreset];
    if (limitMs > 0 && (millis() - gLastActivityMs) >= limitMs) {
      Serial.printf("[PWR] Idle %uh -> Auto Power Off\\n", (unsigned)gAutoOffPreset);
      performPowerOff();
    }
  }

  if (gScreenAsleep) {
    handleButtons();
    if (connected) {
      updateBatterySnapshot(false, kBatterySleepRefreshMs);
    }
    bool btnBusy = btnA.raw || btnB.raw || optionHeld || bSinglePending || gPwrWasPressed;
    delay(btnBusy ? 5 : 15);
    return;
  }

  M5.update();
  handleButtons();
  handleTouch();
  updateVibrator();
  drawBatteryIndicator(false);
  if (gBalanceDirty) {
    gBalanceDirty = false;
    int fIdx = (highlight >= 0 && highlight <= 2) ? (highlight + 1) : 0;
    drawBalanceIndicator(fIdx);
  }
  if (!gThemePickerOpen && gWaveAnimEnabled && kShowBalance &&
      !activeSkin().classicLayout && (activeSkin().balanceWave || kBalanceWave)) {
    uint32_t now = millis();
    if (now - gLastWaveAnimMs >= 120) {
      gLastWaveAnimMs = now;
      gWavePhase += 0.24f;
      if (gWavePhase > 62.8318f) gWavePhase -= 62.8318f;
      int fIdx = (highlight >= 0 && highlight <= 2) ? (highlight + 1) : 0;
      drawBalanceWaveBar(fIdx);
    }
  }
  if (!optionHeld && !touchActive && !btnA.raw && !btnB.raw &&
      (millis() - gLastActivityMs) >= kAutoSleepIdleMs) {
    Serial.println("[PWR] Idle 30s -> Auto Screen Sleep");
    enterScreenSleep();
    return;
  }
  delay(5);
}
`;
}
