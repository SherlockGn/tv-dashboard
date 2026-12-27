# TV Dashboard

装到智能电视上的仪表盘。**APK 里不含任何仪表盘内容**，只负责显示：

- **APK**（`app/`）：全屏 WebView 壳，去固定地址加载仪表盘
- **仪表盘**（`web-src/` → `dist/`）：Vue 2.7 + Vite，构建产物由本机 Rust 服务端 `server/` 发出去
- **改内容不用重编 APK**：`npm run build` 后，电视上按【菜单键】重新加载即可

## 目录

```
app/                     ← 只有 APK 壳，不含仪表盘内容
└── src/main/
    ├── java/.../
    │   ├── MainActivity.kt   全屏 WebView + 遥控器按键转发 + 错误页
    │   └── RemoteKey.kt      按键映射（纯 Kotlin，不依赖 android.jar）
    └── res/
        ├── values/config.xml ← dashboard_url：服务器地址，改这里要重编 APK
        └── ...               图标、TV 启动横幅
web-src/                  ← 仪表盘本体（Vue 2.7 + Vite）
├── package.json
├── vite.config.mjs      构建到 ../dist，目标 Chrome 66
├── dash.html
└── src/
    ├── main.js
    ├── App.vue          时钟 / 天气 / 生日 / 省电模式 / 应用宿主（按键路由）
    ├── styles.css
    ├── components/
    │   ├── AppList.vue    应用列表
    │   └── ThumbGrid.vue  缩略图网格（照片 app 和视频 app 共用）
    └── apps/
        ├── index.js     应用注册表（加 app 就在这里加一项）
        ├── VideosApp.vue  视频 app：按文件夹选片 + 播放
        ├── SlidingPuzzle.vue  华容道 app
        ├── PhotosApp.vue   照片 app：按文件夹看图
        ├── TetrisApp.vue   俄罗斯方块
        ├── SnakeApp.vue    贪吃蛇
        ├── MinesweeperApp.vue  扫雷
        ├── G2048App.vue    2048
        ├── MemoryApp.vue   翻牌
        ├── GomokuApp.vue   五子棋（人机，电脑走 Rapfi 引擎）
        ├── CalendarPuzzleApp.vue  日历拼图（每日一题 + 连续天数）
        ├── CalendarApp.vue   日历 app：整月月视图，标出生日/纪念日/节假日/调休
        ├── WordGuessApp.vue  猜单词：吊死鬼玩法，遥控器在屏幕键盘上选字母
        ├── calendarPuzzleLayout.mjs 日历棋盘 + 10 块拼图的数据
        └── calendarSolver.mjs     精确覆盖求解器（验证 2604 个日期组合都有解）
dist/                    ← 构建产物（不入库），server/ 从这里发页面
server/                  ← Rust 服务端（axum）：静态页面 + 天气/生日/日历/照片/视频/五子棋/存档
├── Cargo.toml
└── src/
    ├── main.rs          路由、静态文件、照片/视频列表、生日/纪念日
    ├── weather.rs       天气/空气质量抓取 + 缓存
    ├── media.rs         照片/视频浏览后端（share-my-file 转发 + Range 透传）
    ├── calendar.rs      日历后端：整月的生日/纪念日/节假日/调休 + 农历
    ├── lunar.rs         农历换算（来自 birthday 项目）
    ├── gomoku.rs        五子棋 AI：无状态封装 Rapfi 引擎（/api/gomoku/move）
    ├── saves.rs         通用存档 /api/save/<app>
    └── util.rs          响应、编码、Range 等公共工具
rapfi/                   ← 五子棋引擎 Rapfi 二进制 + 权重（GPL-3.0，不入库，见下文）
photos/                  ← 轮播照片（jpg/png/webp，按文件名排序播放）
videos/                  ← 视频，按子文件夹分组（转码产物，不入库）
holidays.json            ← 法定节假日 + 调休上班日（2016-2027，入库）
tools/
├── calendar-verify.mjs 校验日历拼图：2604 个日期组合是否都有解
├── gen-holidays.js    更新 holidays.json：从 npm 拉最新 chinese-holidays 重新生成
├── mkthumbs.js       批量预热缩略图（走 share-my-file 的 /api/thumb）
├── transcode.js       视频转码：任意格式 → VP9/WebM
├── videothumbs.js     视频缩略图：videos/.thumb/<guid>.jpg（Windows Shell 缩略图接口）
├── shellthumbs.ps1    上面的 PowerShell 实现（IShellItemImageFactory）
├── videoguid.js       视频相对路径 → guid（videothumbs 用；服务端 gomoku 之外也有同一套算法）
├── tvscreen.js        截电视屏幕（adb screencap → PNG）
├── gen-icons.js       生成图标/横幅的 PNG（零依赖）
└── ci-watch.js        监控 GitHub Actions 运行
.github/workflows/
├── ci.yml             编译 APK + 服务端，上传 artifact
└── release.yml        push main 即发布 release（短 commit id 作 tag），并清理旧 release
```

## 界面

环境光版：整屏照片做背景 + 柔和光晕，中间是天气图标和当前气温（一屏只留一个主角），
底部一排胶囊显示湿度 / 风 / 空气 / PM2.5 / 生日，右上角时钟。这块屏不接收焦点，
没有卡片切换。

## 开发流程

**1. 起服务器**

服务端是 Rust 写的（`server/`），先编译再运行：

```bash
npm run build:server                      # cargo build --release --manifest-path server/Cargo.toml
npm run serve                             # 默认 0.0.0.0:8000
server/target/release/tvdash-server.exe 9000   # 换端口
```

要用系统证书访问外网（本机装了 MITM 代理）不用额外参数，Rust 端用系统证书库（native-tls）。
服务端按仓库根目录找 `dist/`、`photos/`、`videos/`、`saves/`、`rapfi/` 等目录（也可以用环境变量
`TVDASH_ROOT` 指定仓库根目录）。

输出里的局域网地址就是电视要访问的地址。

**2. 改仪表盘**

改 `web-src/` 里的文件，然后（仓库根目录）：

```bash
npm run build
```

浏览器直接开 <http://laptop.local-ip.sh:8000/dash.html> 预览，电视上按【菜单键】重载。
（`dist/` 是构建产物、不入库；服务端改过源码后要重新 `npm run build:server` 并重启才生效。）

## 天气 / 空气质量

天气数据由**服务器**去抓，电视只管取：

```
GET /api/weather
→ {"city":"江宁区","temperature":8.5,"humidity":79,"wind":7.7,
   "weather":"阴","aqi":212,"aqiText":"重度污染","aqiLevel":"heavy","pm25":76.6}
```

数据源（都不用 key）：

- 位置：固定在 `server/src/weather.rs` 的常量里：江宁区（31.95, 118.84）
- 天气：`api.open-meteo.com/v1/forecast`
- 空气：`air-quality-api.open-meteo.com/v1/air-quality`

天气缓存 5 分钟，网页每 10 分钟取一次（数据最老 10 分钟）。位置写死在 `server/src/weather.rs`，
要换地方改那里的城市名和经纬度并重新编译即可。

## 照片轮播

把照片丢进 `photos/` 就行，服务器会列表并按文件名排序播放：

```
GET /api/photos
→ [{"name":"p1015.jpg","url":"/photos/p1015.jpg"}]
```

图片本身走 `GET /photos/<文件名>`。目录为空就只显示光晕，不显示照片层。

## 照片浏览

仪表盘里的「照片」app：把相册按文件夹一层层翻进去看图。

- 数据源在**服务端**定（`server/src/media.rs` 顶部），前端不传 `src`：
  - 当前固定走 `smf` = 分享机器上的 `G:/喵喵相册`（本机没挂 G 盘，经 share-my-file 的 HTTP 接口转发）

  换相册改 `PHOTO_ROOT`，**改完重新编译服务端即可，不用重编前端**。
  源的名字（`喵喵相册`）也由服务端在 `/api/pb/list` 的 `label` 里给。
- **一层一层**：只列当前目录下的子文件夹和图片，不递归汇总；OK 进文件夹，返回退一层。
- 只认图片后缀 jpg/jpeg/png/webp/gif/bmp，视频和 `.lnk` 一律忽略。
- 缩略图按需加载（只给看得见的格子挂图）；OK 打开大图，左右翻页。

后端在 `server/src/media.rs`：

```
GET /api/pb/list?dir=百日                      列一层
   → { "label": "喵喵相册", "dir": "百日", "dirs": [...], "files": [{"name","size"}] }
GET /api/pb/thumb?dir=百日&file=xxx.jpg         缩略图（长边 320）
GET /api/pb/full?dir=百日&file=xxx.jpg          大图（原图，不压缩）
```

- 请求里不带 `src`：用哪个源由服务端 `server/src/media.rs` 决定。

- 路径只允许在源根目录下面（不许 `..`、不许绝对路径），文件名不许带分隔符，越界一律挡掉。
- **这层是纯转发**：不缓存、不压缩、不往磁盘写——不复制私人照片进仓库，也不起 ffmpeg。
  - 缩略图：smf 源转发 `/api/thumb/{路径}?size=320`（缩略图由 share-my-file 自己生成、自己缓存）；
    本地源直接给原文件。
  - 大图：smf 源转发 `/api/content/{路径}`（原图，透传 Range）；本地源直接读文件。
- 想把整个相册的缩略图在 smf 那边先预热一遍：`node tools/mkthumbs.js`（默认 `G:/喵喵相册`，只发 GET，不改任何文件；
  442 张约 3 分钟，预热后单张 ~0.09s，`/api/cache` 会涨三四十 MB）。

## 生日

生日数据来自 `C:\Users\Neko Gong\Documents\birthday` 那个项目（默认跑在 **2999 端口**），
TVDash 服务器去它那里取，电视只访问 TVDash 的 8000 端口。

- `GET http://127.0.0.1:2999/api/birthdays` 返回全部生日：
  `[{ "name": "某人", "solarMonth": 1, "solarDay": 1, "lunarMonth": 1, "lunarDay": 1, "isLeapMonth": false, "pref": "solar" }, ...]`
- `pref`：`solar` 按公历、`lunar` 按农历、`both` 两个都算
- TVDash 的 Rust 服务端拿到后挑出**今天**过生日的人（农历用 `server/src/lunar.rs` 换算），
  再并上本地纪念日，以 `GET /api/birthdays` → `[{ "name": "某人", "kind": "birthday" }]` 给网页
  （纪念日是 `{ "name": "纪念日名称", "kind": "anniversary" }`，显示时不带「的生日」）
- 当天没人过生日（或 2999 连不上）就返回 `[]`，网页上整个胶囊隐藏

本地纪念日存在仓库根目录的 `anniversaries.json`（每次请求现读，改完不用重启）。
**这个文件被 `.gitignore` 忽略，不会入库**，把自己的纪念日写在这里就行：

```json
[
  { "month": 1, "day": 1, "name": "示例纪念日" }
]
```

预览某一天：`dash.html?mock=2026-01-01`（配合 `?mock=` 参数，日期和生日/纪念日胶囊都会按那天算）。

2999 地址可以用环境变量覆盖：`BIRTHDAY_API=http://127.0.0.1:8080 server/target/release/tvdash-server.exe`。

## 日历

应用列表第三个 app「日历」：整月月视图，【上】上一月、【下】下一月（跨年自动处理），【OK】回到今天所在的月份。

每月里标出四类事：

| 颜色 | 含义 |
|---|---|
| 红 | 法定节假日放假（春节、国庆节……） |
| 橙 | 调休上班日（周末补班，标签带「（班）」） |
| 青 | 生日 |
| 紫 | 纪念日 |

当天数字是蓝色带下划线 = 今天。平时不写农历；只有有人按农历过生日的那天，才在日号旁边
标出那天的农历（如「冬月初五」）。

月初和月末的空位会补上上个月末尾 / 下个月开头的日子，压成灰色显示（这样能看出跨月的
节假日，比如 12 月底那几格里的「元旦」）。

数据都算在服务器端，接口 `GET /api/calendar?year=2026&month=12`：

- **生日**：来自 birthday 服务（2999）的 `/api/birthdays`（和仪表盘上那个生日胶囊同一份数据）。
  `pref` 是「solar / lunar / both」——按农历过的生日用 `server/src/lunar.rs` 换算成公历日期再标上，
  农历年 Y-1 / Y / Y+1 三年都算（年末年初会跨年），闰月生日只在当年真有那个闰月时才标。
- **纪念日**：仓库根目录 `anniversaries.json`（公历，每次请求现读）。
- **节假日和调休**：仓库根目录 `holidays.json`，来自 npm 包 `chinese-holidays`（MIT），
  覆盖 2016-2027：`type: "holiday"` 是放假，`type: "workingday"` 是调休上班日。
  更新数据：`npm run holidays`（从 npm registry 拉最新的 chinese-holidays 重新生成 `holidays.json`；改完要到服务器进程重启后才生效）。
- **农历**：`server/src/lunar.rs`。

2999 连不上时日历照常显示（只是没有生日），不会整个打不开。

## 电视上的 WebView 很老

小米电视（Android 9）的 WebView 是 Chrome 66，**不支持** `clamp()`、flex 的 `gap`、
`inset` 简写、`min()`、`:focus-visible`。写样式时要用老写法：

- 字号：`font-size: 50px; font-size: 2.6vw;`（px 打底，vw 覆盖）
- 间距：用 `margin` 而不是 flex 的 `gap`
- 选择器列表里不能混老浏览器不认识的伪类（`.card:focus, .card:focus-visible{}`
  会让整条规则在老引擎上失效）
- **游戏的盘面用 `vh` 定尺寸**（不是 `vw`）：电视是 16:9，vh 和 vw 数值一样；
  但浏览器窗口比 16:9 宽的时候，按 vw 算出来的盘面会掉到屏幕下面去，按 vh 算就会等比缩回去。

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
- **CI**（`ci.yml`）：每次 push 跑，artifact 里有 APK 和 Windows 服务端 `tvdash-server.exe`
- **Release**（`release.yml`）：每次 push 到 `main` 自动发布，不用推 tag。**短 commit id 作 tag 和版本号**
  （`TV Dashboard <短sha>`），附件是 `app-release.apk`、`app-debug.apk` 和 `tvdash-server.exe`；
  发布前会先删掉所有旧 release（连同它们的 tag），只保留最新一个。

下载地址：https://github.com/SherlockGn/tv-dashboard/releases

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
| 下 | 从仪表盘进入应用列表 |
| 左右 | 应用列表里在本行内选应用（到头绕回）；视频里浏览时在缩略图网格里移动、播放时快退快进 10 秒；照片里浏览时在行内移动、看大图时翻页；扫雷 / 翻牌 / 五子棋里移光标；2048 里左右滑动；日历拼图里光标在等待区时 ← 旋转、→ 翻转，光标在棋盘上时左右移动手里的拼图 |
| 上下 | 应用列表里换行（每行 5 个，保持列，到头绕回）；视频里浏览时跨行、播放时调音量；照片里浏览时跨行；日历里换月；方块里旋转；扫雷 / 翻牌 / 五子棋里移光标；2048 里上下滑动；日历拼图里光标在等待区时上下选格子，光标在棋盘上时上下移动手里的拼图 |
| OK | 打开应用；视频里浏览时确认（进文件夹 / 播放），播放时暂停 / 继续；照片里确认（进文件夹 / 看大图）；方块里硬降；贪吃蛇里开始/重来；扫雷里翻开格子；2048 里继续/重开；翻牌里翻牌；五子棋里落子 / 重来；日历里回到本月；日历拼图里光标在等待区时移入棋盘 / 收回等待区，光标在棋盘上时放好 |
| 返回 | 逐层退出（播放 → 浏览 → 应用列表 → 仪表盘 → 退出 app；照片里是 大图 → 上层目录 → 退出 app；游戏里直接退出游戏） |
| 菜单 | 重新连接服务器加载仪表盘 |
| 长按 OK | 扫雷里插旗；方块、贪吃蛇里暂停；日历拼图里不用长按（长按等同普通按一下） |

网页和 APK 用的是同一套接口：APK 里由 `MainActivity` 把按键转成
`window.tvKey(name)` / `window.tvBack()`，浏览器里由 `App.vue` 自己监听键盘。

浏览器里没有遥控器，`App.vue` 把键盘补成遥控器的按键：

| 键盘 | 相当于遥控器 |
|---|---|
| 方向键 | 方向键 |
| Enter / 空格 | OK（按住超过 0.6 秒算「长按 OK」） |
| Esc | 返回 |
| P | 播放/暂停键 |
| F | 长按 OK |

> `window.tvBack()` 返回**字符串** `'1'`（网页自己消费了）或 `'0'`（没消费，APK 退出 app）。
> APK 那边直接拿这个返回值判断，**不能在外面再套一层比较**——套了以后回调拿到的是
> 布尔值 `true`，里面没有字符 `'1'`，会被误判成"没消费"，按【返回】直接把 app 关掉。

### 长按 OK

有些遥控器没有【播放/暂停】键，所以把第二个动作挂在 OK 的长按上：扫雷插旗、
方块和贪吃蛇暂停。

分辨「点一下」还是「长按」必须知道松手时间，所以：

- 浏览器里直接监听 `keyup`（`App.vue` 的 `HOLD_MS = 600` 毫秒）；
- 电视上要**新版 APK**：它在松手（`ACTION_UP`）时再送一次 `window.tvKeyUp(name)`，
  并在页面加载完注入 `window.__tvHold = true`。

网页只在 `window.__tvHold` 为真时才把 OK 推迟到松手再处理；老 APK 没有这个标志，
按键照旧立刻生效，行为不变（不会把 OK 键卡死）。

按住不放时遥控器（和浏览器）会一直重复发 keydown，这些重复必须忽略，否则长按会被
触发好几次（插旗 → 取消旗）。所以 APK 转发按键时带上「这是重复的那一下」：
`window.tvKey('CENTER', true)`；浏览器里用 `KeyboardEvent.repeat`。

长按送出来的按键名是 `LONG_CENTER`，游戏里按它处理：`PLAY_PAUSE` 仍然认（老设备上有
【播放/暂停】键的机器不用改）。

## 应用与视频

仪表盘底部有「▼ 应用」胶囊：按【下】进入应用列表，视频是第一个 app
（注册表在 `web-src/src/apps/index.js`，加一个 app 就加一项）。

视频 app 里：和照片 app 一样，一层一个文件夹——顶层是文件夹格子，OK 进去后整屏是该文件夹的
视频缩略图格子，OK 播放；返回先退一层，再回应用列表，最后回仪表盘。

华容道 app：3×3 / 4×4 / 5×5 数字推盘。菜单左右选尺寸、OK 开始；游戏中方向键滑动方块
（按的方向就是方块滑动的方向）、OK 重新开始、返回回菜单。每个尺寸记录最佳成绩
（步数少优先，同部数比用时），存服务器 `saves/puzzle.json`。

照片 app：见上面「照片浏览」。

小游戏（都在 `web-src/src/apps/` 里，app 列表排成两行）：

| app | 玩法 | 按键 | 成绩 |
|---|---|---|---|
| 方块 | 10×20 场地、消行、升级加速 | 左右移动 · 上旋转 · 下软降 · OK 硬降 · 长按 OK 暂停 | 最高分存 `/api/save/tetris` |
| 贪吃蛇 | 20×15 场地，吃一个长一节，越吃越快 | 方向键转向 · 长按 OK 暂停 · OK 开始/重来 | 最高分存 `/api/save/snake` |
| 扫雷 | 初级 9×9/10 雷、中级 16×16/40 雷 | 方向键移光标 · OK 翻开 · 长按 OK 插旗 | 最佳用时存 `/api/save/minesweeper` |
| 2048 | 4×4 盘，方向键滑动，相同数字自动合并 | 上下左右滑动 · OK 继续/重开 | 最高分存 `/api/save/g2048` |
| 翻牌 | 4×4 共 8 对数字，翻开两张配对 | 方向键移光标 · OK 翻牌 | 最佳用时存 `/api/save/memory` |
| 五子棋 | 15×15 无禁手，五连即胜；可选执黑先手或执白后手，电脑走 Rapfi 引擎 | 方向键移光标 · OK 落子 / 重来 | 无成绩 |
| 日历拼图 | 7×8 日历棋盘（50 格），用 10 块拼图盖满，只留下今天所在的月份格、日期格和星期格空着 | 等待区选块 · ← 旋转 · → 翻转 · OK 移入/收回；棋盘上方向键移动 · OK 放好（不用长按） | 连续完成天数存 `/api/save/calendar` |
| 猜单词 | 猜一个英文单词，猜错字母扣一次机会，6 次机会用完就输；屏幕键盘右下角「提示」给中文意思（每局最多 2 次） | 方向键在 26 个字母的屏幕键盘上选 · OK 猜 · 结束后 OK 再来一局 | 最高分（猜对时 剩余机会×10 + 没用提示 10）、胜负场次存 `/api/save/wordguess` |

游戏成绩都走通用存档接口（服务器端存，不用 localStorage）。
app 列表每行最多 5 个（每个 10.4vw），整块居中、行内靠左；现在 12 个排成 5 + 5 + 2 三行。

## 五子棋 AI（Rapfi）

五子棋的电脑走开源引擎 [Rapfi](https://github.com/dotb1ue/rapfi)（GPL-3.0），用 Gomocup / Piskvork 文本协议驱动。
引擎二进制和权重**不入库**，放在仓库根目录 `rapfi/`（已 gitignore）：

```
rapfi/
├── pbrain-rapfi-windows-avx2.exe   （CPU 不支持 AVX2 就换成 -sse 的）
├── config.toml
├── mix9svqfreestyle_bsmix.bin.lz4  （无禁手自由规则权重）
└── model210901.bin
```

来自 Rapfi release `250615` 的 `Rapfi-engine.7z`，只需要这几个文件（约 12MB）。
目录可用环境变量 `RAPFI_DIR` / `RAPFI_EXE` 改。没装引擎时其它功能不受影响，只有五子棋接口报错。

接口是**无状态**的（服务器不记棋局），在 `server/src/gomoku.rs`：

```
POST /api/gomoku/move
  { "moves": [[x,y], ...], "color": "black" | "white", "ms": 1000 }
  → { "move": [x,y], "ms": 耗时 }
```

`moves` 是按落子顺序排的全部棋子（第 0 手黑、第 1 手白……坐标 0..14，左上角是 (0,0)）；
`color` 是让引擎执的颜色；空盘且让引擎执黑时引擎直接先手走。
每次请求服务器都 `START 15` 重开一局、`INFO RULE 0`（自由规则）后用 `BOARD ... DONE` 摆上全部棋子，
等引擎回来后一行 `x,y`。请求进队列串行发给同一个引擎进程；超时就杀掉进程下次重起。

## 日历拼图

经典的多连方拼图桌游，棋盘是一张 7 列 × 8 行的「日历」，56 格里有 6 个角用不上，能放的有 50 格：

- 第 0、1 行：12 个月，每行 6 个（右边空一格）
- 第 2~5 行：1~28 号，每行 7 个
- 第 6 行：29、30、31 号，右边接着星期日~星期三
- 第 7 行：星期四~星期六（左四格空着）

10 块拼图（直 4、T、L、弯 4、Z、N、Q、V、U、角 4，共 47 格）
把棋盘盖满，**只留下今天所在的月份格、日期格和星期格三格空着**。
棋盘和拼图是固定的，每天只是留空的三格不同，所以同一个日期可以反复玩。

12 月 × 31 日 × 7 个星期 = 2604 个日期组合都有解，校验脚本：

```
node tools/calendar-verify.mjs
# 棋盘 7×8，50 格；拼图 10 块 / 检查 2604 个日期组合，无解 0 个
```

棋盘和拼图跟开源版 morefreeze/CalendarPuzzle 一致（那种版本刚好能塞下星期行）。

求解器是精确覆盖（Algorithm X + MRV 启发式），在 `web-src/src/apps/calendarSolver.mjs`。

**连续天数**：铺满即完成，当天记 1 天；连续两天完成则累加，断了一天就重新从 1 开始。
记录存在服务器 `/api/save/calendar`：

```
{ "streak": 当前连续天数, "best": 历史最佳, "lastDate": "2026-12-25" }
```

同一天重复玩不会重复计数（`lastDate` 已经是今天就直接跳过）。

### 操作：等待区 + 棋盘

遥控器上**没有播放/暂停键**，也不用长按 OK（长按和普通按一下效果一样）。
右边是**等待区**，一列 10 格，每个形状有自己的一格。没移入棋盘的块都待在等待区里，
格子里显示它当前的朝向（缩略图）和状态「待放 / 盘上」。

| 光标在哪 | 方向键 | OK |
|---|---|---|
| 等待区（格子高亮） | ↑↓ 选格子；← 旋转 90°；→ 翻转（等待区的改变缩略图；已在盘上的原地转，转不开就还原） | 待放的块 → 移入棋盘（光标跟到块上）；盘上的块 → 收回等待区（位置和朝向保留） |
| 棋盘上（刚移入的块有蓝框） | 移动这块 | 放好（光标回到等待区，自动停在下一块待放的格子上） |

- 移入不会丢位置：收回等待区、旋转、再移入，会回到它原来的位置（原来位置被占才就近找空位）。
- **允许相交**：手里的拼图可以挪过/叠在别的块上（否则可能被堵得住不过去），相交的格子会标红；
  有红格时按 OK「放好」会被拒绝，挪开红格消失后才能放好。已在盘上的块原地旋转/翻转撞到别的块时也标红，同样要挪开才能放好。
- 全部 10 块都在棋盘上、正好盖住除三格以外的所有格子，就算完成。
- 底部提示行按光标所在的格子实时变化。

调试用：`dash.html?mock=2026-12-25` 可以指定「今天」是哪天，方便测试别的日期的题目。

## 存档接口

各 app 的数据统一存服务器，不用 localStorage：

```
GET  /api/save/<app>       取整个对象，没有就返回 {}
POST /api/save/<app>       请求体是 JSON 对象，顶层字段合并后写回，返回合并后的对象
```

`<app>` 只允许字母数字下划线横线；数据落在仓库根目录 `saves/<app>.json`（已 gitignore）。

- 服务器接口：`GET /api/videos` 给列表，`GET /videos/<文件夹>/<文件名>` 取文件
  （支持 Range / 206，所以能拖进度、能快进快退），
  `GET /vthumbs/<guid>.jpg` 取视频缩略图。
- **格式必须是 VP9/WebM**：电视的 WebView（Chrome 66）虽然对 H.264 的
  `canPlayType` 报 `probably`，实测解码直接失败
  （`DECODER_ERROR_NOT_SUPPORTED`）；VP9 1080p 实时无丢帧。
  详见 `videos/README.md`。
- 转码：`node tools/transcode.js "<源目录>"`，按源文件名的 `[分类]` 前缀分组，
  已转过的会自动跳过。

### 视频缩略图

缩略图平铺放在 `videos/.thumb/`，文件名是 guid。guid 由视频的相对路径算出来
（`动画/Sleeping bunnies.webm` → md5 → UUID 格式），所以查找是 O(1)、不用索引文件：
同一路径永远得到同一个 guid，直接拼 `.thumb/<guid>.jpg` 即可。前后端共用
`tools/videoguid.js` 里的同一套算法，改路径会得到新 guid。

- 生成：`npm run thumbs`（= `node tools/videothumbs.js`，已有的跳过，只补新的；
  `--force` 全部重生成）。
  走 Windows 资源管理器的 Shell 缩略图接口（`IShellItemImageFactory`），
  实现见 `tools/shellthumbs.ps1`，**不用 ffmpeg**。
- **产生必须 ahead of run**：缩略图在跑之前就生成好，不是运行时补的——
  单独一个命令 `npm run thumbs`（仓库根目录），跑完再跑 app；
  `npm run build` 不管缩略图。网页上仍拿不到图时（404 / 还没生成）用默认图顶着。
- 缩略图不出库（`videos/*` 已 gitignore）。

### 为什么自己调 `play()`

`<video>` 只有两种启动方式：`autoplay` 属性，或原生 `controls` 里的播放按钮。
**遥控器 OK 走不通原生控件**——在电视 WebView（Chrome 66）上实测：

| 操作 | 结果 |
|---|---|
| 遥控器 OK（`adb shell input keyevent 23`） | 不播，连 `play` 事件都不触发 |
| CDP 注入可信 `keydown Enter`（`isTrusted=true`） | 页面收到了按键，但**仍然不播** |
| 鼠标点击原生播放按钮 | 能播 |

原生媒体控件在 WebView 里只吃鼠标/触摸，不吃键盘。而且那条控件条会压在画面上
（底部一整条白底，含进度、音量、下载），所以干脆自己做播放状态和控件，
`play()` 由 `web-src/src/apps/VideosApp.vue` 调。

### Chrome 66 的 `preload` 坑

电视上的 WebView 里，`preload="metadata"` + 立刻调 `play()` 会**把这次加载丢掉**：
元素永远停在 `readyState=1`（metadata 有了，画面出不来、时间不走、`buffered` 是空的），
但 `play()` 的 promise 是 resolve 的、`paused` 也会变成 false，看起来"在播"，其实没动。

电视上实测过：

| 写法 | 结果 |
|---|---|
| `preload=metadata` + 立刻 `play()` | 卡死（readyState=1，t 不动） |
| `preload=metadata` + 延后 500ms 再 `play()` | 正常 |
| `preload=auto` + 立刻 `play()` | 正常 |

所以 `web-src/src/apps/VideosApp.vue` 里显式设了 `v.preload = 'auto'`（模板上的属性也一并改成
`auto`）。**在本地桌面 Chrome 上复现不了**——只有电视上那个老引擎才有这个毛病。

### 有声播放与「用户手势」

Chrome 的自动播放策略：媒体带声音时，`play()` 必须在**有过真实用户操作**的上下文里
调用，否则抛 `NotAllowedError`（这不是"自动播放"，是被拦的 `play()` 调用）。

问题在于 APK 把遥控器按键全截走了（`RemoteKey.name()` 覆盖 `DPAD_*`、
`DPAD_CENTER`、`ENTER`、`SPACE`、`MEDIA_PLAY_PAUSE`），用
`evaluateJavascript("window.tvKey('CENTER')")` 转发成 JS——**页面因此永远收不到
可信 keydown**，手势闸门一直关着，有声播放必被拒。

现在的解法是 APK 里一行：

```kotlin
webView.settings.mediaPlaybackRequiresUserGesture = false
```

放弃这个检查，`play()` 什么时候调都放行。改这行要重编 APK（CI 里编译）。

另一条路（没走）：让 APK 不再截按键，把原生 KeyEvent 直接 `dispatchKeyEvent`
给 WebView，页面就能收到可信 keydown，手势自然成立，连上面那行都不用。
代价是按键映射要从 APK 挪到网页侧（Android keycode → DOM `e.key`），
且 `DPAD_CENTER` 在 WebView 里给不给 `e.key='Enter'` 还需要再验一次。

## 截电视屏幕

```bash
node tools/tvscreen.js                      # → ~/Downloads/tv-screen.png
node tools/tvscreen.js shot.png             # 指定输出文件
node tools/tvscreen.js shot.png 192.168.1.5:5555   # 指定设备
```

设备不在线会提示先 `adb connect`。这台机器上的 adb 调用会经过一层 wrapper，
stdout 里会多出一行提示文字，脚本按 PNG 魔数自动剥掉，保证拿到的是能直接看的图。

## 省电模式

默认每天 0:00–6:00 自动进入（`web-src/src/App.vue` 里的 `PS_START` / `PS_END`）：

- 屏幕换成纯黑底，中间只留一个很淡的时钟；底下的光晕等动画隐藏
- 停掉天气、生日的 10 分钟定时轮询；时间段内打开/刷新页面也不先拉数据
- 按任意键（含返回键）离开省电模式 10 分钟：这一下按键只负责唤醒，之后按键正常用，
  每按一次重新计 10 分钟；10 分钟没按键且还在时间段内就再进去
- 视频播放中不进入省电模式

## 技术选型

- Gradle 8.7 / AGP 8.5.2 / Kotlin 1.9.24 / compileSdk 34 / minSdk 21
- 不依赖 AppCompat 和 Compose，只用框架自带的 `Activity` + `WebView`
- 仪表盘用 Vue 2.7 + Vite 构建（目标 Chrome 66），源码在 `web-src/`，产物在 `dist/`；
  每加一个 app 就是 `web-src/src/apps/` 下一个组件，再在 `index.js` 注册
- 服务端用 Rust（axum + tokio + reqwest），源码在 `server/`，一个可执行文件搞定静态页面和全部接口
