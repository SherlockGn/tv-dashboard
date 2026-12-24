<template>
    <section class="vlayer on" :class="{ playing: mode === 'play' }">
        <div class="vhead">
            <span class="vtitle">视频</span>
            <span class="vpath">{{ pathText }}</span>
        </div>

        <div class="vcols">
            <div class="vcol">
                <div class="vcol-title">文件夹</div>
                <div class="vlist" ref="flist">
                    <div v-if="!folders.length" class="vempty">空</div>
                    <div v-for="(f, i) in folders" :key="f.name" class="vrow" :class="{ sel: col === 0 && i === idxF }">
                        <span class="vname">{{ f.name }}</span>
                    </div>
                </div>
            </div>
            <div class="vcol">
                <div class="vcol-title">文件</div>
                <div class="vlist" ref="vlist">
                    <div v-if="!curFiles.length" class="vempty">空</div>
                    <div v-for="(file, i) in curFiles" :key="file.name" class="vrow" :class="{ sel: col === 1 && i === idxV }">
                        <span class="vname">{{ file.name }}</span>
                        <span v-if="!file.playable" class="vtag">需转码</span>
                    </div>
                </div>
            </div>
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
    </section>
</template>

<script>
/* 视频 app：按文件夹选片 + 播放。
 *
 * 数据来自服务器 /api/videos，文件走 /videos/<文件夹>/<文件名>（支持 Range，能拖进度）。
 * 浏览时：上下选、左右切边栏、OK 确认；播放时：左右快退快进、上下调音量、OK 暂停、返回退出播放。
 */
export default {
    name: 'VideosApp',
    data() {
        return {
            folders: [],
            col: 0,          // 0 = 文件夹栏，1 = 文件栏
            idxF: 0,
            idxV: 0,
            mode: 'browse',  // browse | play
            current: null,
            mutedByFallback: false,
            hintText: '上下选择 · 左右切换 · OK 确认 · 返回退出',
            progressPct: 0,
            progressTime: '00:00 / 00:00'
        };
    },
    computed: {
        curFiles() {
            const f = this.folders[this.idxF];
            return f ? f.files : [];
        },
        pathText() {
            if (this.mode === 'play' && this.current) {
                return this.current.path;
            }
            const f = this.folders[this.idxF];
            return f ? f.name : '--';
        }
    },
    mounted() {
        this.playPending = false;
        const v = this.$refs.video;
        v.addEventListener('timeupdate', this.updateProgress);
        v.addEventListener('loadedmetadata', this.updateProgress);
        v.addEventListener('ended', () => {
            this.hintText = '播放完毕 · 返回退出';
        });
        v.addEventListener('error', () => {
            this.hintText = '这个文件播不了（可能要转成 VP9）';
        });
        this.loadVideos();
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
        scrollLists() {
            this.$nextTick(() => {
                this.scrollIntoView(this.$refs.flist, this.col === 0 ? this.idxF : -1);
                this.scrollIntoView(this.$refs.vlist, this.col === 1 ? this.idxV : -1);
            });
        },
        /* 文件多的时候只露出选中的那一段：把选中行滚到可视区中间 */
        scrollIntoView(box, sel) {
            if (!box || sel < 0) {
                return;
            }
            const row = box.children[sel];
            if (!row) {
                return;
            }
            const top = row.offsetTop;
            const bottom = top + row.offsetHeight;
            if (top < box.scrollTop) {
                box.scrollTop = top;
            } else if (bottom > box.scrollTop + box.clientHeight) {
                box.scrollTop = bottom - box.clientHeight;
            }
        },
        renderHint() {
            if (this.mode === 'play') {
                if (this.mutedByFallback) {
                    this.hintText = '静音播放 · OK 打开声音 · 返回退出';
                } else {
                    this.hintText = '左右快进快退 · 上下音量 · OK 暂停 · 返回退出';
                }
                return;
            }
            this.hintText = '上下选择 · 左右切换 · OK 确认 · 返回退出';
        },
        loadVideos() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/videos')
                .then((r) => r.json())
                .then((list) => {
                    this.folders = list || [];
                    this.idxF = 0;
                    this.idxV = 0;
                    this.col = 0;
                    this.scrollLists();
                })
                .catch(() => {
                    this.folders = [];
                });
        },
        /* ---------- 播放 ---------- */
        play(file) {
            this.current = file;
            this.mode = 'play';
            this.mutedByFallback = false;
            // Chrome 66 的 WebView 有个坑：preload=metadata 时，如果在 metadata 还在下载
            // 中就调 play()，这次加载会被丢掉——元素永远停在 readyState=1，
            // 画面出不来、时间也不走（电视上实测过）。改成 preload=auto 就正常了。
            const v = this.$refs.video;
            v.preload = 'auto';
            v.src = file.url;
            v.load();
            this.startPlay();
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
            this.scrollLists();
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
            if (this.mode === 'play') {
                if (name === 'LEFT') { this.seekBy(-10); return true; }
                if (name === 'RIGHT') { this.seekBy(10); return true; }
                if (name === 'UP') { this.volumeBy(0.1); return true; }
                if (name === 'DOWN') { this.volumeBy(-0.1); return true; }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') { this.togglePlay(); return true; }
                return true;
            }
            // browse
            if (name === 'UP' || name === 'DOWN') {
                const list = this.col === 0 ? this.folders : this.curFiles;
                if (!list.length) {
                    return true;
                }
                let i = this.col === 0 ? this.idxF : this.idxV;
                i += name === 'UP' ? -1 : 1;
                if (i < 0) { i = list.length - 1; }
                if (i >= list.length) { i = 0; }
                if (this.col === 0) { this.idxF = i; this.idxV = 0; } else { this.idxV = i; }
                this.scrollLists();
                return true;
            }
            if (name === 'LEFT') { this.col = 0; this.scrollLists(); return true; }
            if (name === 'RIGHT') { this.col = 1; this.scrollLists(); return true; }
            if (name === 'CENTER') {
                if (this.col === 0) {
                    this.col = 1;
                    this.idxV = 0;
                    this.scrollLists();
                    return true;
                }
                const file = this.curFiles[this.idxV];
                if (file) {
                    this.play(file);
                }
                return true;
            }
            if (name === 'PLAY_PAUSE') {
                const file = this.curFiles[this.idxV];
                if (file) {
                    this.play(file);
                }
                return true;
            }
            return true;
        },
        /* 返回：播放中退到浏览并吃掉；浏览态返回 false 让宿主退出 app */
        handleBack() {
            if (this.mode === 'play') {
                this.backToBrowse();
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

.vcols {
    position: absolute;
    top: 7vw;
    left: 2.6vw;
    right: 2.6vw;
    bottom: 5.5vw;
    display: flex;
}

.vcol {
    width: 32%;
    margin-right: 3%;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    height: 100%;
}

.vcol:last-child {
    margin-right: 0;
}

.vcol-title {
    font-size: 10px;
    font-size: 1.05vw;
    letter-spacing: 0.28em;
    color: var(--ink-3);
    margin-bottom: 0.8vw;
    flex: none;
}

.vlist {
    border-top: 1px solid var(--hairline);
    height: 100%;
    overflow: hidden;
    flex: 1 1 auto;
    min-height: 0;
    position: relative;
}

.vrow {
    display: flex;
    align-items: baseline;
    padding: 0.55vw 0.6vw;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
    border-bottom: 1px solid var(--hairline);
    white-space: nowrap;
    overflow: hidden;
}

/* 选中项：左边一道亮条 + 白字，不靠颜色单独表意 */
.vrow.sel {
    color: var(--ink-1);
    border-left: 0.28vw solid var(--accent);
    padding-left: 0.32vw;
    background: rgba(255, 255, 255, 0.06);
}

.vrow .vname {
    overflow: hidden;
    text-overflow: ellipsis;
}

.vtag {
    margin-left: auto;
    font-size: 9px;
    font-size: 0.95vw;
    color: var(--warn);
    padding-left: 0.6vw;
}

.vempty {
    padding: 0.55vw 0.6vw;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-3);
    border-bottom: 1px solid var(--hairline);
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
