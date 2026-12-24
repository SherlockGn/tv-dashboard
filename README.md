# TV Dashboard

装到智能电视上的仪表盘。**APK 里不含任何仪表盘内容**，只负责显示：

- **APK**（`app/`）：全屏 WebView 壳，去固定地址加载仪表盘
- **仪表盘**（`web/`）：纯 HTML/CSS/JS，由本机 `node tools/serve.js` 发出去
- **改内容不用重编 APK**：改完 `web/` 里的文件，电视上按【菜单键】重新加载即可

## 目录

```
app/                     ← 只有 APK 壳，不含仪表盘内容
└── src/main/
    ├── java/.../
    │   ├── MainActivity.kt   全屏 WebView + 遥控器按键转发 + 错误页
    │   └── RemoteKey.kt      按键映射（纯 Kotlin，可单测）
    └── res/
        ├── values/config.xml ← dashboard_url：服务器地址，改这里要重编 APK
        └── ...               图标、TV 启动横幅
web/                     ← 仪表盘本体（唯一一份）
├── dash.html
├── style.css
└── app.js
tools/
├── serve.js           本地仪表盘服务器（零依赖）
├── gen-icons.js       生成图标/横幅的 PNG（零依赖）
├── test-dashboard.js  仪表盘逻辑测试（零依赖，Node + DOM stub）
└── ci-watch.js        监控 GitHub Actions 运行
.github/workflows/
├── ci.yml             测试 + 编译 + 上传 artifact
└── release.yml        推 tag 即发布 release，并清理旧 release
```

## 开发流程

**1. 起服务器**

```bash
node tools/serve.js          # 默认 0.0.0.0:8000
node tools/serve.js 9000     # 换端口
```

输出里的局域网地址就是电视要访问的地址。

**2. 改仪表盘**

改 `web/` 里的 `dash.html` / `style.css` / `app.js`，浏览器直接开
<http://laptop.local-ip.sh:8000/dash.html> 预览，电视上按【菜单键】重载。

**3. 跑测试**

```bash
node tools/test-dashboard.js   # 仪表盘逻辑（10 个用例）
```

Kotlin 单测由 CI 跑（本机没 JDK）。

## 服务器地址

改 `app/src/main/res/values/config.xml`：

```xml
<string name="dashboard_url" translatable="false">http://laptop.local-ip.sh:8000/dash.html</string>
```

改这个要重新编译 APK。目前用 http + 8000 端口：443 端口被本机的 Steam++ 加速器占着，
而自签证书电视也不认。域名 `laptop.local-ip.sh` 在局域网 DNS 里解析到本机，电视用同一个
路由器就能解析。

## 连不上服务器

APK 里没有仪表盘内容可退回，所以服务器不通时会显示一个内置的错误页（写着地址和重试提示）。
按遥控器【菜单键】会重新连接服务器。

## 编译与发布

本机没有 JDK/Android SDK，编译走 GitHub Actions：

```bash
git push                                  # 跑 CI，artifact 里有 APK
git tag v0.2.0 && git push origin v0.2.0 # 跑 Release，建 release 并上传 APK
```

Release workflow 会**删掉除当前版本外的所有 release**（连同它们的 tag），只留最新一个。

## 装到电视

需要 adb（电视端开「USB 调试」）：

```bash
adb connect <电视IP>:5555
adb install -r app-release.apk
```

> release 包用 debug key 签名。CI 缓存了 `~/.android/debug.keystore`，
> 所以每次构建的 APK 签名一致，可以在电视上直接覆盖升级。

## 遥控器操作

| 键 | 作用 |
|---|---|
| ← → | 切换卡片 |
| OK / Enter | 打开卡片详情 |
| 返回 | 关闭详情（没详情时退出 app） |
| 菜单 | 重新连接服务器加载仪表盘 |

网页和 APK 用的是同一套逻辑：APK 里由 `MainActivity` 把按键转成 `window.tvKey(name)`，
浏览器里由 `app.js` 自己监听键盘。

## 技术选型

- Gradle 8.7 / AGP 8.5.2 / Kotlin 1.9.24 / compileSdk 34 / minSdk 21
- 不依赖 AppCompat 和 Compose，只用框架自带的 `Activity` + `WebView`
- 仪表盘是纯 HTML/CSS/JS，无构建步骤
