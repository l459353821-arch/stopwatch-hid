# StopWatchHID — M5Stack StopWatch 蓝牙键盘与表盘工作室

> 在 [M5Stack StopWatch](https://docs.m5stack.com/en/core/StopWatch)（`ESP32-S3R8`）上实现：**466×466 满圆 AMOLED 拟物盲操表盘 + 10 套 PSRAM 预渲染皮肤 + 表端设置页 + 超低功耗息屏蓝牙双键待机 + BLE HID 键盘 + Web Watchface Studio 可视化表盘工作室**。
> 通过**蓝牙 BLE** 与电脑连接，配对即用，无需 USB 线；本固件**不包含任何麦克风/音频传输**。

---

## 🖼️ 界面预览

### 精选主题表盘（`466×466` 满圆羽化边缘 + 液态波浪额度条）
![精选表盘预览](./docs/screenshots/featured-dials.png)

### 全套 10 款内置表盘皮肤
![10套表盘皮肤图鉴](./docs/screenshots/skins-gallery.png)

### 表端设置界面与拟物按压反馈
![表盘设置页与拟物按压反馈](./docs/screenshots/watch-settings.png)

### Web Watchface Studio 可视化表盘工作室
![Web Watchface Studio](./docs/screenshots/web-studio.png)

---

## ✨ 功能一览

| 模块 | 说明 |
|------|------|
| 🎨 10 套高精度皮肤 | 内置 10 套离线烘焙皮肤（编织橙底拟物 / 拟物黑白按压 / 翡翠金途 / 晴空薄荷 / 海底菠萝气泡 / 樱花和风 / 落日海浪 / 星空露营 / 极简无界 / 原版复刻），加载进 ESP32-S3 8MB PSRAM 4 帧缓存，零闪烁瞬切与拟物按压效果 |
| ⚙️ 表端设置界面 | 表盘**顶部下滑**（或主题页手势）呼出 watchOS 风格设置页：支持**左右滑动/点按切皮肤**、**全宽亮度滑条**、**电源绿灯开关**、**DeepSeek 波浪动效开关**、**闲置自动关机 4 档（关 / 1h / 2h / 3h）**，全部持久化到 NVS |
| 🔋 超低功耗息屏待机 | 无操作 **30 秒自动息屏**或**短按红键手动息屏**：纯黑像素 + 亮度归零、CPU `240MHz → 80MHz` 降频、停用 200Hz 触摸 I2C 轮询、BLE 切至 `-3 dBm / Latency=12 / Timeout=5s` 深度省电并关闭冗余广播；息屏下**完整保留黄键语音 + 蓝键发送/换行/撤销**，短按红键瞬间全功能唤醒，长按 `1.2s` 关机 |
| 🖥️ 圆形饼图触摸 | 全满圆 `r=233` 盲操三扇区虚拟按键（右上复制 / 左上删除连删 / 下方粘贴），带外沿平滑羽化、拟物按压凹陷与马达震动反馈 |
| ⌨️ BLE 键盘 | 饼图 + A/B 物理按键走蓝牙 BLE HID；连接状态与真实电量同步显示在顶部状态胶囊并上报 Mac 蓝牙菜单 |
| 🌊 DeepSeek 余额 | 底部支持 **DeepSeek 液态波浪余额条**（Mac 抓取后通过 BLE `0xFFF0 / 0xFFF1` 推送）；可在设置页一键开关波浪动效 |
| 🛠️ Web 表盘工作室 | 自带零依赖本地 Web 工具（`web-studio/`），实时调试表盘几何/配色/互动并一键导出/写入 `src/main.cpp` 与烘焙 `src/skin_assets.h` |

---

## 🛠 硬件

[M5Stack StopWatch](https://docs.m5stack.com/en/core/StopWatch)：

- **SoC**：ESP32-S3R8（16MB Flash / 8MB Octal PSRAM）
- **屏幕**：1.75" 圆形 AMOLED，466×466，CO5300 驱动（QSPI，供电共用 `3V3_L3B`）
- **触摸**：CST820 / CST9217（`SYS_SDA=G47`，`SYS_SCL=G48`，`INT=G13`）
- **按键**：KEYA（左上黄键）= `GPIO2`，KEYB（右上蓝键）= `GPIO1`，PWR（左下角红键）= `M5PM1`
- **电源与扩展 IO**：`M5PM1` 多级电源管理（支持软件控制电源绿灯）+ `M5IOE1` IO 扩展芯片
- **震动马达**：`M5IOE1 PWM1 → IO9 (G9)`，供电走 `3V3_L3B`（`M5IOE1 G8`）

---

## 🔘 物理按键与省电状态机

| 按键 | 动作 | 功能 |
|------|------|------|
| **A（黄键，GPIO2）** | 按住 / 松开 | 按住发送右 Option（⌥ 语音输入），松开释放（**亮屏与息屏均可用**） |
| **B（蓝键，GPIO1）** | 单击 | 回车（`Return` 发送消息，**亮屏与息屏均可用**） |
| **B（蓝键，GPIO1）** | 双击（300ms 内） | `Shift+Return`（换行，**亮屏与息屏均可用**） |
| **B（蓝键，GPIO1）** | 长按 ≥700ms | 撤销 `Cmd+Z`（**亮屏与息屏均可用**） |
| **PWR（红键，M5PM1）** | 短按 | 息屏（进超低功耗蓝牙双键模式） / 亮屏唤醒（恢复全部触摸与表盘动画） |
| **PWR（红键，M5PM1）** | 长按 ≥1200ms | 震动提示后软关机（关机后长按重新开机） |

### 省电机制说明

- **30 秒无操作自动息屏**：亮屏空闲 `30s` 自动熄灭屏幕并进入 `80 MHz` + BLE 深度省电待机，保持蓝牙不断连。
- **闲置自动关机（设置内 4 档一键切换）**：可在设置界面点按切换 **`关机 关` / `关机 1h` / `关机 2h`（默认）/ `关机 3h`**，长时间闲置自动软关机以保护续航。
- **BLE 深度省电**：息屏已连接时关闭冗余广播（`adv=0`），TX 功率降至 `-3 dBm`，连接参数切换为 `30–50ms / Latency=12 / Timeout=5.0s`（空闲约 650ms 维持心跳，按键时 30–50ms 即刻发送）。

---

## 🖥️ 屏幕饼图与设置界面

1. **三扇区盲操触控**（`kRadius = 233`，`kInnerRadius = 36`）：
   - **右上扇区**：复制（`Cmd+C`）
   - **左上扇区**：删一个字符（`Backspace`），按住 `>200ms` 后每 `100ms` 连删
   - **下方扇区**：粘贴（`Cmd+V`）
   - 若目标平台是 Windows，可在 [web-studio/codegen.js](./web-studio/codegen.js) 或 `src/main.cpp` 中调整对应键值修饰位。
2. **表盘设置页面（从表盘顶部向下滑动打开）**：
   - 左右滑动或点击两侧箭头切换 10 套表盘皮肤；
   - 第一排：**全宽亮度滑条**（`30–255` 平滑调节并保存）；
   - 第二排三枚快捷开关：**`绿灯 开/关`**（控制红色按键旁绿色指示灯）、**`波浪 开/关`**（控制 DeepSeek 液态波浪动效与省电静态显示）、**`关机 关/1h/2h/3h`**（点击跳转闲置自动关机预设）；
   - 底部点击 **「保存使用」** 应用选中皮肤（设置项已即时写入 NVS），或上滑 / 点击 **「取消」** 返回表盘。

---

## 🎨 Web Watchface Studio & 皮肤烘焙

项目内置零外部 npm 依赖的表盘可视化工作室与离线资源烘焙工具：

```bash
# 1. 启动本地 Web Watchface Studio（默认 http://127.0.0.1:8765）
node web-studio/server.mjs

# 2. 浏览器访问 http://127.0.0.1:8765 预览交互、调色/改几何、或点击「生成 / 写入固件 C++」

# 3. （可选）修改了 renderer.js 或 skins.js 后，重新烘焙 10 套皮肤离线 JPEG 到 src/skin_assets.h
node tools/bake_skins.mjs
```

---

## 🧮 DeepSeek 余额显示（Mac 推送）

手表没有 Wi-Fi，DeepSeek 余额由 Mac 抓取后通过 BLE 自定义特征推送到手表，显示在表盘底部液态波浪进度条或经典状态栏：

- 固件侧：BLE 服务 `0xFFF0` / 特征 `0xFFF1`，收到余额字符串后实时更新显示。
- Mac 侧：`balance-client/`（Swift）负责 HTTP 抓取 + CoreBluetooth 写入。

### 构建与使用

```bash
cd balance-client
swift build

export DEEPSEEK_API_KEY=sk-xxxx

# 抓取并打印余额
.build/debug/ds-balance --balance

# 抓取后写入手表
.build/debug/ds-balance --push-balance

# 每 60 秒抓取并持续推送
.build/debug/ds-balance --watch
```

> 余额接口为 `GET https://api.deepseek.com/user/balance`（Bearer 认证），取 `balance_infos` 里 CNY 的 `total_balance`。
> 在受限沙箱环境里构建若报 sandbox 错误，用 `swift build --disable-sandbox` 即可。

### 定时自动推送（launchd，可选）

```bash
bash balance-client/install-launchd.sh <DEEPSEEK_API_KEY>
```

---

## 📁 项目结构

```text
stopwatch-hid/
├── src/
│   ├── main.cpp                        # 固件主程序（由 web-studio/codegen.js 生成）
│   └── skin_assets.h                   # 10 套皮肤与设置页预渲染 JPEG 离线资源（PROGMEM）
├── web-studio/                         # 本地 Web Watchface Studio（零依赖 Node + Canvas 工作室）
│   ├── server.mjs                      # 本地静态服务 + 读写 src/main.cpp 与烘焙接口
│   ├── index.html / styles.css / app.js
│   ├── skins.js                        # 10 套表盘主题定义
│   ├── renderer.js                     # 466x466 高精度表盘与设置界面渲染引擎
│   ├── codegen.js                      # C++ 固件代码生成器
│   └── bake.html                       # Headless Chrome 皮肤离线烘焙页
├── tools/
│   ├── bake_skins.mjs                  # 一键重绘并更新 src/skin_assets.h
│   └── serial_probe.py                 # 串口工具
├── docs/screenshots/                   # README 预览截图
├── balance-client/                     # Mac 端 DeepSeek 余额抓取 + BLE 推送（Swift）
├── platformio.ini                      # PlatformIO 工程配置
├── partitions_16mb_large_app.csv       # 16MB 分区表
└── README.md
```

---

## 🔨 编译与烧录

### 依赖

- [PlatformIO](https://platformio.org/)（VS Code 插件或命令行 `pio`）
- 平台：`espressif32 @ 6.12.0`（Arduino-ESP32 core 3.x）

### 编译与上传

```bash
cd stopwatch-hid

# 编译
pio run -e m5stack-stopwatch

# 自动或指定串口烧录
pio run -e m5stack-stopwatch -t upload
# pio run -e m5stack-stopwatch -t upload --upload-port /dev/cu.usbmodemXXXX
```

若设备未自动进入下载模式，可用 USB-C 连接电脑后**按住左下角红色电源键约 2 秒**进入下载模式再执行烧录。

---

## 📄 许可

[MIT](./LICENSE)
