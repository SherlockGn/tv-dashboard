# TV Dashboard

装到智能电视上的仪表盘。**同一份代码，两种形态**：

- **APK**：WebView 壳 + assets 里的仪表盘，直接装到电视桌面
- **网页版**：浏览器直接打开 `app/src/main/assets/index.html`（改样式时秒级预览，不用编译）

## 目录

```
app/src/main/
├── assets/            ← 仪表盘本体（index.html / style.css / app.js）
├── java/.../
│   ├── MainActivity.kt   全屏 WebView 壳 + 遥控器按键转发
│   └── RemoteKey.kt      按键映射（纯 Kotlin，可单测）
└── res/                图标、TV 启动横幅
tools/
├── gen-icons.js       生成图标/横幅的 PNG（零依赖）
└── test-dashboard.js  仪表盘逻辑测试（零依赖，Node + DOM stub）
.github/workflows/ci.yml
```

## 本地开发

仪表盘改起来不需要 Android 环境：

```bash
node tools/test-dashboard.js          # 跑逻辑测试
# 浏览器打开 app/src/main/assets/index.html 预览
```

改完样式想看效果，可以用 Edge 无头模式截图：

```bash
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  --headless=new --disable-gpu --window-size=1920,1080 \
  --screenshot=/tmp/dash.png \
  "file:///$(pwd)/app/src/main/assets/index.html"
```

## 编译 APK

本机没有 JDK/Android SDK，所以编译走 GitHub Actions：

1. 在 GitHub 上新建一个空仓库
2. 把本目录推上去：

```bash
git remote add origin https://github.com/<你的账号>/TVDash.git
git push -u origin main
```

3. Actions 页签跑 `CI`，跑完在 artifact 里下载 `apk`（含 debug 和 release 两个包）

CI 做的事：仪表盘逻辑测试 → Kotlin 单元测试 → 编译 debug/release APK → 上传 artifact。

## 装到电视

需要 adb（电视端开「USB 调试」，或者用无线调试）：

```bash
adb connect <电视IP>:5555
adb install -r app-debug.apk
```

装完在电视桌面（Android TV 上是电视启动器那一行）就能看到 "TV Dashboard"。

> release 包用的是 debug 签名（为了免去配置签名就能侧载）。CI 缓存了 `~/.android/debug.keystore`，
> 所以每次构建出来的 APK 签名一致，可以在电视上直接覆盖升级。

## 遥控器操作

| 键 | 作用 |
|---|---|
| ← → | 切换卡片 |
| OK / Enter | 打开卡片详情 |
| 返回 | 关闭详情（没详情时退出 app） |

网页和 APK 用的是同一套逻辑：APK 里由 `MainActivity` 把按键转成 `window.tvKey(name)`，
浏览器里由 `app.js` 自己监听键盘。

## 技术选型

- Gradle 8.7 / AGP 8.5.2 / Kotlin 1.9.24 / compileSdk 34 / minSdk 21
- 不依赖 AppCompat 和 Compose，只用框架自带的 `Activity` + `WebView`
- 仪表盘是纯 HTML/CSS/JS，无构建步骤
