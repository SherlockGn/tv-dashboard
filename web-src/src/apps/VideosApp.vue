<template>
    <section class="vlayer on" :class="{ playing: mode === 'play' }">
        <div class="vhead">
            <span class="vtitle">视频</span>
            <span class="vpath">{{ pathText }}</span>
        </div>

        <!-- 浏览：一层一个文件夹（网格组件和照片 app 共用） -->
        <div v-if="mode === 'browse'" class="vgridwrap">
            <thumb-grid ref="grid" :items="items" :cols="6" empty-text="这里没有视频" @open="openItem"></thumb-grid>
        </div>

        <div class="vplayer">
            <video ref="video" playsinline preload="auto"></video>
            <div class="vplay-info">
                <span class="vplay-name">{{ current ? current.name : '' }}</span>
                <span class="vplay-time">{{ progressTime }}</span>
            </div>
            <div class="vbar">
                <div class="vbar-fill" :style="{ width: progressPct + '%' }"></div>
            </div>
        </div>

        <div class="vhint">{{ hintText }}</div>
        <toast :msg="toastMsg"></toast>
    </section>
</template>

<script>
/* 视频 app：按文件夹一层层进去看缩略图，选中就播。
 *
 * 界面和照片 app 一样：一个文件夹一层，顶层是文件夹格子，进去是视频缩略图格子。
 * 数据全部来自 share-my-file（另一台机器上的 G:/Sing Along），本机不存视频：
 *   列表    GET /api/vb/list?dir=
 *   缩略图  GET /api/vb/thumb?dir=&file=
 *   播放    GET /api/vb/full?dir=&file=（支持 Range，能拖进度）
 * 浏览时：方向键选择，OK 打开/播放；播放时：左右快退快进、上下调音量、OK 暂停、返回退出播放。
 */
import ThumbGrid from '../components/ThumbGrid.vue';
import Toast from '../components/Toast.vue';

/* 播放模式（长按 OK 在这三种之间循环切换），跟音乐 app 一套语义：
 *   list  列表循环：按目录里的顺序播，播到最后一个回到第一个
 *   one   单曲循环：一直重播当前这个
 *   once  单曲播放：当前这个播一遍就停
 */
const PLAY_MODES = ['list', 'one', 'once'];
const MODE_NAMES = { list: '列表循环', one: '单曲循环', once: '单曲播放' };

export default {
    name: 'VideosApp',
    components: { ThumbGrid, Toast },
    data() {
        return {
            path: '',            // 相对源根的路径，'' = 根目录
            label: '',           // 源的名字（服务端给的）
            dirs: [],
            files: [],
            mode: 'browse',     // browse | play
            current: null,
            queue: [],          // 正在播的这一份片子（放片那一刻的目录里的视频）
            qIndex: -1,
            playMode: 'list',   // list 列表循环 | one 单曲循环 | once 单曲播放
            toastMsg: '',       // 切模式时的大字提示
            mutedByFallback: false,
            hintText: '方向键选择 · OK 打开 · 返回退出',
            lastIdx: 0,          // 刚才选中的那一项，回到列表时用它恢复光标
            dirStack: [],        // 每进一层文件夹就记下它是第几个，退回去时用
            pendingSel: -1,      // 目录加载完要恢复的光标位置
            progressPct: 0,
            progressTime: '00:00 / 00:00'
        };
    },
    computed: {
        items() {
            const out = [];
            this.dirs.forEach((d) => out.push({ kind: 'dir', name: d.name, key: 'd' + d.name }));
            this.files.forEach((f) => out.push({
                kind: 'file',
                name: f.name,
                key: 'f' + f.name,
                thumb: this.thumbUrl(f),
                video: f
            }));
            return out;
        },
        pathText() {
            if (this.mode === 'play' && this.current) {
                return this.current.name;
            }
            const label = this.label || '视频';
            return this.path ? label + ' / ' + this.path.split('/').join(' / ') : label;
        }
    },
    mounted() {
        this.playPending = false;
        const v = this.$refs.video;
        v.addEventListener('timeupdate', this.updateProgress);
        v.addEventListener('loadedmetadata', this.updateProgress);
        v.addEventListener('ended', this.onEnded);
        v.addEventListener('error', () => {
            this.hintText = '这个文件播不了（电视可能不支持这个编码）';
        });
        this.loadDir('');
    },
    beforeDestroy() {
        this.stopVideo();
    },
    methods: {
        pad(n) {
            return n < 10 ? '0' + n : '' + n;
        },
        fmtTime(s) {
            if (!s || isNaN(s)) {
                return '00:00';
            }
            const m = Math.floor(s / 60);
            const ss = Math.floor(s % 60);
            return this.pad(m) + ':' + this.pad(ss);
        },
        renderHint() {
            if (this.mode === 'play') {
                const mode = '长按OK 模式:' + MODE_NAMES[this.playMode] + ' · ';
                if (this.mutedByFallback) {
                    this.hintText = '静音播放 · OK 打开声音 · ' + mode + '返回退出';
                } else {
                    this.hintText = '左右快进快退 · 上下音量 · OK 暂停 · ' + mode + '返回退出';
                }
                return;
            }
            this.hintText = '方向键选择 · OK 打开 · 模式:' + MODE_NAMES[this.playMode] + ' · 返回退出';
        },
        thumbUrl(f) {
            return '/api/vb/thumb?dir=' + encodeURIComponent(this.path) +
                '&file=' + encodeURIComponent(f.name);
        },
        videoUrl(f) {
            return '/api/vb/full?dir=' + encodeURIComponent(this.path) +
                '&file=' + encodeURIComponent(f.name);
        },
        loadDir(dir) {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/vb/list?dir=' + encodeURIComponent(dir))
                .then((r) => r.json())
                .then((d) => {
                    this.path = dir;
                    if (d && d.label) {
                        this.label = d.label;
                    }
                    this.dirs = (d && d.dirs) || [];
                    this.files = (d && d.files) || [];
                    this.renderHint();
                    // 目录换了一层，网格会自己把光标弹回第一个，这里再定回去
                    this.restoreSel(this.pendingSel);
                    this.pendingSel = -1;
                })
                .catch(() => {
                    this.dirs = [];
                    this.files = [];
                    this.hintText = '读不出这个目录';
                });
        },
        /* 网格里按了 OK：文件夹就进去，视频就播 */
        openItem(it) {
            if (it.kind === 'dir') {
                const p = this.path ? this.path + '/' + it.name : it.name;
                // 记下这个文件夹在上一层是第几个，退回来时光标还停在它身上
                this.dirStack.push(this.items.indexOf(it));
                this.loadDir(p);
                return;
            }
            this.lastIdx = this.items.indexOf(it);
            this.play(it.video);
        },
        /* 指定光标位置（网格内容变了之后调用） */
        restoreSel(idx) {
            if (idx < 0) {
                return;
            }
            this.$nextTick(() => {
                const g = this.$refs.grid;
                if (g && g.select) {
                    g.select(idx);
                }
            });
        },
        /* ---------- 播放 ---------- */
        play(file) {
            this.mode = 'play';
            this.mutedByFallback = false;
            // 播放列表 = 当前目录里的视频，按目录里的顺序播
            const idx = this.files.indexOf(file);
            this.queue = idx >= 0 ? this.files.slice() : [file];
            this.qIndex = idx >= 0 ? idx : 0;
            this.current = this.queue[this.qIndex] || file;
            this.playQueueIndex();
            this.renderHint();
        },
        /* 播队列里的第 qIndex 个 */
        playQueueIndex() {
            const f = this.queue[this.qIndex];
            if (!f) {
                return;
            }
            this.current = f;
            // Chrome 66 的 WebView 有个坑：preload=metadata 时，如果在 metadata 还在下载
            // 中就调 play()，这次加载会被丢掉——元素永远停在 readyState=1，
            // 画面出不来、时间也不走（电视上实测过）。改成 preload=auto 就正常了。
            const v = this.$refs.video;
            v.preload = 'auto';
            v.src = this.videoUrl(f);
            v.load();
            this.startPlay();
        },
        /* 下一个：到最后一个就绕回第一个（列表循环） */
        nextVideo() {
            if (!this.queue.length) {
                return;
            }
            this.qIndex = (this.qIndex + 1) % this.queue.length;
            this.playQueueIndex();
        },
        /* 播完了：按播放模式决定往下走还是停住 */
        onEnded() {
            if (this.playMode === 'one') {
                // 单曲循环：重播当前这个
                this.playQueueIndex();
                return;
            }
            if (this.playMode === 'once') {
                // 单曲播放：播完就停
                const v = this.$refs.video;
                if (v) {
                    v.pause();
                }
                this.hintText = '播放完毕 · 返回退出';
                return;
            }
            this.nextVideo();
        },
        /* 长按 OK：列表循环 → 单曲循环 → 单曲播放 → 列表循环 */
        cyclePlayMode() {
            const i = PLAY_MODES.indexOf(this.playMode);
            this.playMode = PLAY_MODES[(i + 1) % PLAY_MODES.length];
            this.toastMsg = '播放模式：' + MODE_NAMES[this.playMode];
            this.renderHint();
        },
        /* 发起播放。失败时只在「缺用户手势」的情况下退回静音重放；
         * AbortError 是播放被别处打断（比如用户按了暂停），不该改状态。 */
        startPlay() {
            const v = this.$refs.video;
            this.playPending = true;
            const p = v.play();
            if (!p || !p.then) {
                this.playPending = false;
                return;
            }
            p.then(() => {
                this.playPending = false;
                this.renderHint();
            }).catch((err) => {
                this.playPending = false;
                const name = err && err.name ? err.name : '';
                if (name !== 'NotAllowedError' || this.mutedByFallback) {
                    return;
                }
                // 浏览器不让有声自动播放时先静音放，之后用户按 OK 再开声音
                v.muted = true;
                this.mutedByFallback = true;
                this.renderHint();
                this.startPlay();
            });
        },
        stopVideo() {
            const v = this.$refs.video;
            if (!v) {
                return;
            }
            v.pause();
            v.removeAttribute('src');
            v.load();
            this.current = null;
        },
        backToBrowse() {
            this.stopVideo();
            this.mode = 'browse';
            this.renderHint();
            // 回到列表后，光标还停在刚才那个视频上（网格是被重新创建的，要重新指定）
            this.restoreSel(this.lastIdx);
        },
        togglePlay() {
            const v = this.$refs.video;
            if (!v || this.playPending) {
                // 正在起播就按了 OK，等它起完再按
                return;
            }
            if (v.paused) {
                // 之前因为缺手势退回静音，这里借用户按 OK 的手势把声音打开
                if (this.mutedByFallback) {
                    v.muted = false;
                    this.mutedByFallback = false;
                }
                // 播完了又按 OK，从头再放一遍
                if (v.ended) {
                    v.currentTime = 0;
                }
                this.startPlay();
            } else {
                v.pause();
            }
        },
        seekBy(delta) {
            const v = this.$refs.video;
            if (!v || !v.duration) {
                return;
            }
            let t = v.currentTime + delta;
            if (t < 0) {
                t = 0;
            }
            if (t > v.duration) {
                t = v.duration;
            }
            v.currentTime = t;
        },
        volumeBy(delta) {
            const v = this.$refs.video;
            if (!v) {
                return;
            }
            let vol = v.volume + delta;
            if (vol < 0) {
                vol = 0;
            }
            if (vol > 1) {
                vol = 1;
            }
            v.volume = vol;
        },
        updateProgress() {
            const v = this.$refs.video;
            if (!v || !v.duration) {
                return;
            }
            this.progressPct = Math.round((v.currentTime / v.duration) * 10000) / 100;
            this.progressTime = this.fmtTime(v.currentTime) + ' / ' + this.fmtTime(v.duration);
        },
        /* ---------- 按键（由 App 宿主转发） ---------- */
        handleKey(name) {
            // 长按 OK：浏览和播放时都能切播放模式
            if (name === 'LONG_CENTER') { this.cyclePlayMode(); return true; }
            if (this.mode === 'play') {
                if (name === 'LEFT') { this.seekBy(-10); return true; }
                if (name === 'RIGHT') { this.seekBy(10); return true; }
                if (name === 'UP') { this.volumeBy(0.1); return true; }
                if (name === 'DOWN') { this.volumeBy(-0.1); return true; }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') { this.togglePlay(); return true; }
                return true;
            }
            // browse
            return this.$refs.grid.handleKey(name);
        },
        /* 返回：播放中退到浏览并吃掉；在文件夹里就退回上一层；最外层退出 app */
        handleBack() {
            if (this.mode === 'play') {
                this.backToBrowse();
                return true;
            }
            if (this.path) {
                const parts = this.path.split('/');
                parts.pop();
                // 退回上一层，光标停在刚才进去的那个文件夹上
                this.pendingSel = this.dirStack.length ? this.dirStack.pop() : -1;
                this.loadDir(parts.join('/'));
                return true;
            }
            return false;
        },
        isPlaying() {
            return this.mode === 'play';
        }
    }
};
</script>

<style scoped>
/* ---------- 视频层 ----------
 *
 * 按【下】从仪表盘进入。两栏：左边文件夹，右边文件。
 * 播放时整屏是视频，底部一条进度。
 */

.vlayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: none;
    background: var(--plane);
    z-index: 20;
}

.vlayer.on {
    display: block;
}

.vhead {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.vtitle {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.vpath {
    margin-left: auto;
    font-size: 13px;
    font-size: 1.35vw;
    color: var(--ink-1);
}

/* 网格本体在 components/ThumbGrid.vue（照片和视频 app 共用），这里只给位置 */
.vgridwrap {
    position: absolute;
    top: 6.6vw;
    left: 2.2vw;
    right: 2.2vw;
    bottom: 5.2vw;
}

/* ---------- 播放器 ---------- */

.vplayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: none;
    background: #000;
}

.vlayer.playing .vplayer {
    display: block;
}

.vplayer video {
    width: 100%;
    height: 100%;
    object-fit: contain;
}

.vplay-info {
    position: absolute;
    left: 2.6vw;
    right: 2.6vw;
    bottom: 3.6vw;
    display: flex;
    align-items: baseline;
}

.vplay-name {
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-1);
}

.vplay-time {
    margin-left: auto;
    font-family: var(--font-num);
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-2);
}

.vbar {
    position: absolute;
    left: 2.6vw;
    right: 2.6vw;
    bottom: 2.4vw;
    height: 0.28vw;
    background: rgba(255, 255, 255, 0.18);
}

.vbar-fill {
    width: 0;
    height: 100%;
    background: var(--accent);
}

/* 提示行：播放时藏在播放器上面，浏览时在最底下 */
.vhint {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 1.6vw;
    text-align: center;
    font-size: 11px;
    font-size: 1.1vw;
    color: var(--ink-3);
    letter-spacing: 0.12em;
}

.vlayer.playing .vhint {
    display: none;
}
</style>
