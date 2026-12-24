# 视频目录

服务器从这里列出可播的视频，目录结构 = 电视上看到的「文件夹 / 文件」两栏。

```
videos/
├── 动画/     ← 一个子文件夹 = 电视上的一栏
│   ├── xxx.webm
│   └── yyy.webm
└── 故事/
    └── zzz.webm
```

- 每个子文件夹是一组，文件名里的 `[分类]` 前缀会被去掉。
- 播放时走 `GET /videos/<文件夹>/<文件名>`，服务器支持 Range（206），
  所以可以快进快退。

## 格式：必须是 VP9/WebM

电视的 WebView（小米电视 Android 9 / Chrome 66）实测：

| 格式 | `canPlayType` | 实际能不能播 |
|---|---|---|
| H.264 + MP4 | `probably` | **不能**，报 `DECODER_ERROR_NOT_SUPPORTED` |
| HEVC | 空 | 不能 |
| MKV | 空 | 不能 |
| VP9 + WebM | `probably` | 能，1080p 实时无丢帧 |
| VP8 + WebM | `probably` | 能 |

`canPlayType` 会撒谎，所以别信它，直接转成 VP9/WebM。

## 转码

```bash
node tools/transcode.js "<源目录>"          # 输出到 videos/
node tools/transcode.js "<源目录>" "<输出目录>"
```

源文件按文件名开头的 `[分类]` 分组：`[动画] 儿歌.mp4` → `videos/动画/儿歌.webm`。
已经转过、且不比源文件旧的会自动跳过，可以随时重跑。

ffmpeg 参数在 `tools/transcode.js` 里：

```
-c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 -cpu-used 8 -deadline realtime
-c:a libopus -b:a 64k
```

`-cpu-used 8 -deadline realtime` 是速度关键（比 `-cpu-used 4` 快 4 倍多），
`-crf 36` 对 640x426 的儿童动画足够。

## 目录里的文件不入库

`videos/` 整个被 `.gitignore` 忽略（除了这个说明文件）。
转码产物体积大，不进 git；换机器时重新跑一次 `transcode.js` 即可。
