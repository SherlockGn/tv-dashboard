<template>
    <section class="mlayer">
        <div class="mhead">
            <span class="mtitle">音乐</span>
            <span class="mpath">{{ pathText }}</span>
        </div>

        <!-- 浏览：网格和照片/视频 app 共用（音乐没有封面，文件格子画音符） -->
        <div class="mgridwrap" v-show="mode === 'browse'">
            <thumb-grid ref="grid" :items="items" :cols="6" file-icon="note"
                empty-text="这里没有音乐" @open="openItem"></thumb-grid>
        </div>

        <!-- 正在播放 -->
        <div class="mnow" v-show="mode === 'play'">
            <div class="mnow-note" :class="{ beat: playing }">
                <svg viewBox="0 0 48 48" fill="none">
                    <path d="M19 34V13l17-4v21" stroke="currentColor" stroke-width="2.2"
                        stroke-linejoin="round"/>
                    <circle cx="15" cy="34" r="5" stroke="currentColor" stroke-width="2.2"/>
                    <circle cx="32" cy="30" r="5" stroke="currentColor" stroke-width="2.2"/>
                </svg>
            </div>
            <div class="mnow-name">{{ curName }}</div>
            <div class="mnow-dir">{{ curDirText }}</div>
            <div class="mnow-bar">
                <div class="mnow-fill" :style="{ width: progressPct + '%' }"></div>
            </div>
            <div class="mnow-time">
                <span>{{ fmtTime(curTime) }}</span>
                <span>{{ fmtTime(totalTime) }}</span>
            </div>
            <div class="mnow-vol">
                <span class="mnow-vol-label">音量</span>
                <span class="mnow-vol-track"><span class="mnow-vol-fill"
                    :style="{ width: Math.round(volume * 100) + '%' }"></span></span>
            </div>
        </div>

        <!-- 回到列表后，底下留一条正在播放的横条 -->
        <div class="mbar" v-show="mode === 'browse' && curName">
            <span class="mbar-name">{{ curName }}</span>
            <span class="mbar-time">{{ fmtTime(curTime) }} / {{ fmtTime(totalTime) }}</span>
            <span class="mbar-track"><span class="mbar-fill" :style="{ width: progressPct + '%' }"></span></span>
        </div>

        <div class="mhint">{{ hintText }}</div>
        <toast :msg="toastMsg"></toast>
        <audio ref="audio" preload="auto"></audio>
    </section>
</template>

<script>
/* 音乐播放器：从 share-my-file 上的 G:/u/music-udisk 放歌。
 *
 * 数据接口（服务端只是 share-my-file 的转发）：
 *   列表  GET /api/mb/list?dir=      某一层的文件夹和歌曲
 *   音频  GET /api/mb/full?dir=&file= 音频流（支持 Range，能拖进度）
 *
 * 注意：share-my-file 的 /api/thumb 对音频是 404，这些 mp3 里也没有 ID3 的
 * APIC 封面帧，所以拿不到专辑封面 —— 界面只用文字加一个音符图标。
 *
 * 遥控器：
 *   浏览：方向键选择，OK 进文件夹 / 放歌
 *   播放：左右上一首/下一首，上下音量，OK 暂停/继续，长按 OK 换播放模式，返回回列表
 */
import ThumbGrid from '../components/ThumbGrid.vue';
import Toast from '../components/Toast.vue';

/* 显示时去掉扩展名 */
function baseName(name) {
    const i = name.lastIndexOf('.');
    return i > 0 ? name.slice(0, i) : name;
}

/* 播放模式（长按 OK 在这三种之间循环切换）：
 *   list  列表循环：按歌单顺序播，播到最后一个回到第一个
 *   one   单曲循环：一直重播当前这首
 *   once  单曲播放：当前这首播一遍就停
 */
const PLAY_MODES = ['list', 'one', 'once'];
const MODE_NAMES = { list: '列表循环', one: '单曲循环', once: '单曲播放' };

export default {
    name: 'MusicApp',
    components: { ThumbGrid, Toast },
    data() {
        return {
            path: '',              // 相对源根的路径，'' = 根目录
            label: '',             // 源的名字（服务端给的）
            dirs: [],
            tracks: [],
            mode: 'browse',        // browse | play
            queue: [],             // 正在播的这份歌单（放歌那一刻的目录）
            queueDir: '',
            qIndex: -1,
            playing: false,
            curTime: 0,
            totalTime: 0,
            dirStack: [],        // 每进一层文件夹就记下它是第几个，退回去时用
            pendingSel: -1,      // 目录加载完要恢复的光标位置
            // 音乐母带比视频响 12 dB（实测 -8 LUFS vs -20 LUFS），按视频的听感对齐
            volume: 0.25,
            playMode: 'list',       // list 列表循环 | one 单曲循环 | once 单曲播放
            toastMsg: '',          // 切模式时的大字提示
            hintText: '方向键选择 · OK 播放 · 返回退出'
        };
    },
    computed: {
        items() {
            const out = [];
            this.dirs.forEach((d) => out.push({ kind: 'dir', name: d.name, key: 'd' + d.name }));
            this.tracks.forEach((t) => out.push({
                kind: 'file',
                name: baseName(t.name),
                key: 'f' + t.name,
                track: t
            }));
            return out;
        },
        pathText() {
            const label = this.label || '音乐';
            return this.path ? label + ' / ' + this.path.split('/').join(' / ') : label;
        },
        curName() {
            const t = this.queue[this.qIndex];
            return t ? this.stripExt(t.name) : '';
        },
        curDirText() {
            return this.queueDir ? this.queueDir.split('/').join(' / ') : '';
        },
        progressPct() {
            if (!this.totalTime) {
                return 0;
            }
            return Math.round((this.curTime / this.totalTime) * 1000) / 10;
        }
    },
    mounted() {
        const a = this.$refs.audio;
        a.volume = this.volume;
        a.addEventListener('timeupdate', this.onTime);
        a.addEventListener('loadedmetadata', this.onTime);
        a.addEventListener('ended', this.onEnded);
        a.addEventListener('play', () => { this.playing = true; this.renderHint(); });
        a.addEventListener('pause', () => { this.playing = false; this.renderHint(); });
        a.addEventListener('error', () => {
            this.playing = false;
            this.hintText = '这个文件播不了';
        });
        this.loadDir('');
    },
    beforeDestroy() {
        const a = this.$refs.audio;
        if (a) {
            a.pause();
            a.removeAttribute('src');
        }
    },
    methods: {
        stripExt(name) {
            return baseName(name);
        },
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
                this.hintText = '左右上一首下一首 · 上下音量 · OK 暂停 · 长按OK 模式:' +
                    MODE_NAMES[this.playMode] + ' · 返回回列表';
                return;
            }
            this.hintText = '方向键选择 · OK 播放 · 模式:' + MODE_NAMES[this.playMode] + ' · 返回退出';
        },
        /* ---------- 列表 ---------- */
        loadDir(dir) {
            fetch('/api/mb/list?dir=' + encodeURIComponent(dir))
                .then((r) => r.json())
                .then((d) => {
                    this.path = dir;
                    if (d && d.label) {
                        this.label = d.label;
                    }
                    this.dirs = (d && d.dirs) || [];
                    this.tracks = (d && d.files) || [];
                    this.renderHint();
                    // 目录换了一层，网格会自己把光标弹回第一个，这里再定回去
                    this.restoreSel(this.pendingSel);
                    this.pendingSel = -1;
                })
                .catch(() => {
                    this.dirs = [];
                    this.tracks = [];
                    this.hintText = '读不出这个目录';
                });
        },
        /* 网格里按了 OK：文件夹就进去，歌就放 */
        openItem(it) {
            if (it.kind === 'dir') {
                const p = this.path ? this.path + '/' + it.name : it.name;
                // 记下这个文件夹在上一层是第几个，退回来时光标还停在它身上
                this.dirStack.push(this.items.indexOf(it));
                this.loadDir(p);
                return;
            }
            const idx = this.tracks.indexOf(it.track);
            this.playTrack(it.track, idx);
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
        playTrack(track, idx) {
            if (!track) {
                return;
            }
            const a = this.$refs.audio;
            this.queue = this.tracks.slice();
            this.queueDir = this.path;
            this.qIndex = idx < 0 ? 0 : idx;
            this.mode = 'play';
            this.curTime = 0;
            this.totalTime = 0;
            a.src = this.audioUrl(this.queueDir, track.name);
            a.load();
            this.startPlay();
            this.renderHint();
        },
        audioUrl(dir, file) {
            return '/api/mb/full?dir=' + encodeURIComponent(dir) +
                '&file=' + encodeURIComponent(file);
        },
        /* 起播失败时退回静音重放（浏览器不让有声自动播放的情况） */
        startPlay() {
            const a = this.$refs.audio;
            const p = a.play();
            if (!p || !p.then) {
                return;
            }
            p.catch(() => {
                a.muted = true;
                a.play().catch(() => { /* 实在放不了就算了 */ });
            });
        },
        togglePlay() {
            const a = this.$refs.audio;
            if (!a.src) {
                return;
            }
            if (a.paused) {
                if (a.muted) {
                    a.muted = false;
                }
                // 播完了又按 OK，从头再放一遍
                if (a.ended) {
                    a.currentTime = 0;
                }
                this.startPlay();
            } else {
                a.pause();
            }
        },
        /* 下一首：到最后一个就绕回第一个（列表循环） */
        next() {
            if (!this.queue.length) {
                return;
            }
            this.qIndex = (this.qIndex + 1) % this.queue.length;
            this.playQueueIndex();
        },
        /* 上一首：到第一个就绕回最后一个 */
        prev() {
            if (!this.queue.length) {
                return;
            }
            this.qIndex = this.qIndex > 0 ? this.qIndex - 1 : this.queue.length - 1;
            this.playQueueIndex();
        },
        playQueueIndex() {
            const t = this.queue[this.qIndex];
            if (!t) {
                return;
            }
            const a = this.$refs.audio;
            this.curTime = 0;
            this.totalTime = 0;
            a.src = this.audioUrl(this.queueDir, t.name);
            a.load();
            this.startPlay();
        },
        stopPlay() {
            const a = this.$refs.audio;
            a.pause();
            this.playing = false;
            this.hintText = '播完了 · 返回回列表';
        },
        onTime() {
            const a = this.$refs.audio;
            this.curTime = a.currentTime || 0;
            this.totalTime = isNaN(a.duration) ? 0 : (a.duration || 0);
        },
        onEnded() {
            if (this.playMode === 'one') {
                // 单曲循环：重播当前这一首
                this.playQueueIndex();
                return;
            }
            if (this.playMode === 'once') {
                // 单曲播放：播完就停
                this.stopPlay();
                return;
            }
            this.next();
        },
        /* 长按 OK：列表循环 → 单曲循环 → 单曲播放 → 列表循环 */
        cyclePlayMode() {
            const i = PLAY_MODES.indexOf(this.playMode);
            this.playMode = PLAY_MODES[(i + 1) % PLAY_MODES.length];
            this.toastMsg = '播放模式：' + MODE_NAMES[this.playMode];
            this.renderHint();
        },
        volumeBy(delta) {
            const a = this.$refs.audio;
            let v = this.volume + delta;
            if (v < 0) {
                v = 0;
            }
            if (v > 1) {
                v = 1;
            }
            this.volume = v;
            a.volume = v;
            if (v > 0 && a.muted) {
                a.muted = false;
            }
        },
        /* ---------- 按键（由 App 宿主转发） ---------- */
        handleKey(name) {
            // 长按 OK：浏览和播放时都能切播放模式
            if (name === 'LONG_CENTER') { this.cyclePlayMode(); return true; }
            if (this.mode === 'play') {
                if (name === 'LEFT') { this.prev(); return true; }
                if (name === 'RIGHT') { this.next(); return true; }
                if (name === 'UP') { this.volumeBy(0.1); return true; }
                if (name === 'DOWN') { this.volumeBy(-0.1); return true; }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') { this.togglePlay(); return true; }
                return true;
            }
            // 浏览
            return this.$refs.grid.handleKey(name);
        },
        /* 返回：播放中退到列表并吃掉；在文件夹里就退回上一层；最外层退出 app */
        handleBack() {
            if (this.mode === 'play') {
                this.mode = 'browse';
                this.renderHint();
                // 回到列表后，光标停在刚才那首歌上
                this.restoreSel(this.items.findIndex(
                    (it) => it.kind === 'file' && it.track === this.queue[this.qIndex]));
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
            const a = this.$refs.audio;
            return !!(a && !a.paused);
        }
    }
};
</script>

<style scoped>
/* ---------- 音乐层 ----------
 *
 * 浏览用通用的缩略图网格（components/ThumbGrid.vue），音乐没有封面，
 * 文件格子画一个音符。播放时整屏换成正在播放的界面。
 */

.mlayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.mhead {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.mtitle {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.mpath {
    margin-left: auto;
    font-size: 13px;
    font-size: 1.35vw;
    color: var(--ink-1);
    max-width: 60%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* 网格本体在 components/ThumbGrid.vue，这里只给位置 */
.mgridwrap {
    position: absolute;
    top: 6.6vw;
    left: 2.2vw;
    right: 2.2vw;
    bottom: 10vw;
}

/* ---------- 正在播放 ---------- */
.mnow {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    padding-top: 9vw;
    text-align: center;
}

.mnow-note {
    width: 12vw;
    height: 12vw;
    margin: 0 auto;
    color: var(--accent);
}

.mnow-note >>> svg {
    width: 100%;
    height: 100%;
    display: block;
}

/* 放歌的时候音符轻轻跳 */
.mnow-note.beat {
    animation: mbeat 1.1s ease-in-out infinite;
}

@keyframes mbeat {
    0% { transform: scale(1); }
    50% { transform: scale(1.08); }
    100% { transform: scale(1); }
}

.mnow-name {
    margin-top: 2.4vw;
    font-size: 18px;
    font-size: 1.9vw;
    color: var(--ink-1);
    padding: 0 6vw;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.mnow-dir {
    margin-top: 0.5vw;
    font-size: 12px;
    font-size: 1.15vw;
    color: var(--ink-3);
}

.mnow-bar {
    position: relative;
    width: 46vw;
    height: 0.7vw;
    margin: 3.2vw auto 0 auto;
    background: rgba(255, 255, 255, 0.12);
    border-radius: 0.35vw;
    overflow: hidden;
}

.mnow-fill {
    height: 100%;
    background: var(--accent);
    border-radius: 0.35vw;
}

.mnow-time {
    width: 46vw;
    margin: 0.7vw auto 0 auto;
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    font-size: 1.05vw;
    color: var(--ink-3);
    font-family: var(--font-num);
}

.mnow-vol {
    margin-top: 2.4vw;
    display: flex;
    align-items: center;
    justify-content: center;
}

.mnow-vol-label {
    font-size: 11px;
    font-size: 1.05vw;
    color: var(--ink-3);
    margin-right: 0.6vw;
}

.mnow-vol-track {
    display: block;
    width: 14vw;
    height: 0.5vw;
    background: rgba(255, 255, 255, 0.12);
    border-radius: 0.25vw;
    overflow: hidden;
}

.mnow-vol-fill {
    display: block;
    height: 100%;
    background: var(--ink-3);
}

/* ---------- 列表底下那条正在播放 ---------- */
.mbar {
    position: absolute;
    left: 2.6vw;
    right: 2.6vw;
    bottom: 4.6vw;
    height: 4vw;
    display: flex;
    align-items: center;
}

.mbar-name {
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-1);
    max-width: 34vw;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.mbar-time {
    margin-left: auto;
    font-size: 11px;
    font-size: 1.05vw;
    color: var(--ink-3);
    font-family: var(--font-num);
}

.mbar-track {
    display: block;
    width: 18vw;
    height: 0.5vw;
    margin-left: 1vw;
    background: rgba(255, 255, 255, 0.12);
    border-radius: 0.25vw;
    overflow: hidden;
}

.mbar-fill {
    display: block;
    height: 100%;
    background: var(--accent);
}

.mhint {
    position: absolute;
    left: 2.6vw;
    bottom: 1.4vw;
    font-size: 11px;
    font-size: 1.1vw;
    color: var(--ink-3);
}
</style>
