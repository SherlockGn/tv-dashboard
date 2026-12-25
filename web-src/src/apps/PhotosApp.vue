<template>
    <section class="phlayer">
        <div class="ph-head">
            <span class="ph-title">照片</span>
            <span class="ph-path">{{ pathText }}</span>
        </div>

        <!-- 浏览：一格一个文件夹/图片 -->
        <div v-if="mode === 'browse'" class="ph-grid" ref="grid" @scroll="onScroll">
            <div v-if="!items.length && !loading" class="ph-empty">这里没有图片</div>
            <div v-for="(it, i) in items" :key="it.key" class="ph-cell" :class="{ sel: i === sel, dir: it.kind === 'dir' }">
                <div class="ph-thumb">
                    <template v-if="it.kind === 'dir'">
                        <span class="ph-dir-icon">
                            <svg viewBox="0 0 48 48" fill="none">
                                <path d="M6 13a3 3 0 013-3h9l4 5h17a3 3 0 013 3v17a3 3 0 01-3 3H9a3 3 0 01-3-3V13z"
                                    stroke="currentColor" stroke-width="2.4"/>
                            </svg>
                        </span>
                    </template>
                    <template v-else>
                        <img v-if="visible(i)" class="ph-img" :src="thumbUrl(it)" alt="">
                        <span v-else class="ph-img ph-img-blank"></span>
                    </template>
                </div>
                <div class="ph-name">{{ it.name }}</div>
            </div>
        </div>

        <!-- 大图 -->
        <div v-else class="ph-view">
            <img class="ph-full-bg" :src="thumbUrl(currentFile)" alt="">
            <img class="ph-full" :src="fullUrl" alt="" @load="fullLoaded = true">
            <div class="ph-view-bar">
                <span class="ph-view-name">{{ currentFile.name }}</span>
                <span class="ph-view-idx">{{ viewIdx + 1 }} / {{ files.length }}</span>
            </div>
            <div v-if="!fullLoaded" class="ph-view-loading">载入中…</div>
        </div>

        <div class="ph-hint">{{ hintText }}</div>
    </section>
</template>

<script>
/* 照片浏览 app：按文件夹一层层进去看图。
 *
 * 数据源由服务端决定（tools/photos.js 里的 ACTIVE），前端不传 src：
 *   'smf'   = 分享机器上的 G:/喵喵相册（经 share-my-file 的 HTTP 接口）
 *   'local' = 本仓库的 photos/ 目录
 * 源的名字也由服务端在 /api/pb/list 的 label 里给。
 *
 * 目录只列一层：进文件夹看它里面的图片，不做递归汇总。
 */
const COLS = 6;                  // 一行几格

export default {
    name: 'PhotosApp',
    data() {
        return {
            path: '',             // 相对源根的路径，'' = 根目录
            label: '',            // 源的名字（服务端给的）
            dirs: [],
            files: [],
            sel: 0,
            mode: 'browse',       // browse | view
            viewIdx: 0,
            loading: false,
            fullLoaded: false,
            firstRow: 0,          // 虚拟滚动：当前可见的第一行
            rowCount: 4,          // 屏幕上能放下几行
            hintText: ''
        };
    },
    computed: {
        items() {
            const out = [];
            this.dirs.forEach((d) => out.push({ kind: 'dir', name: d.name, key: 'd' + d.name }));
            this.files.forEach((f) => out.push({ kind: 'file', name: f.name, key: 'f' + f.name }));
            return out;
        },
        currentFile() {
            return this.files[this.viewIdx] || { name: '' };
        },
        pathText() {
            const label = this.label || '照片';
            return this.path ? label + ' / ' + this.path.split('/').join(' / ') : label;
        },
        fullUrl() {
            return this.fullUrlFor(this.viewIdx);
        }
    },
    mounted() {
        this.loadDir('');
    },
    methods: {
        fullUrlFor(idx) {
            const f = this.files[idx];
            if (!f) {
                return '';
            }
            return '/api/pb/full?dir=' + encodeURIComponent(this.path) +
                '&file=' + encodeURIComponent(f.name);
        },
        /* 提前把下一张的大图拉下来（翻页就秒开） */
        prefetch(idx) {
            const url = this.fullUrlFor(idx);
            if (!url || typeof fetch !== 'function') {
                return;
            }
            fetch(url).catch(() => { /* 拉不到就算了 */ });
        },
        thumbUrl(it) {
            return '/api/pb/thumb?dir=' + encodeURIComponent(this.path) +
                '&file=' + encodeURIComponent(it.name);
        },
        /* 虚拟滚动：只给看得见的格子挂缩略图 */
        visible(i) {
            const row = Math.floor(i / COLS);
            return row >= this.firstRow && row < this.firstRow + this.rowCount;
        },
        measureRows() {
            const box = this.$refs.grid;
            if (!box || !box.firstElementChild) {
                return;
            }
            const rowH = box.firstElementChild.offsetHeight + 8;
            this.rowCount = Math.max(2, Math.ceil(box.clientHeight / rowH) + 1);
        },
        onScroll() {
            const box = this.$refs.grid;
            if (!box || !box.firstElementChild) {
                return;
            }
            const rowH = box.firstElementChild.offsetHeight + 8;
            const r = Math.floor(box.scrollTop / rowH) - 1;
            if (r !== this.firstRow) {
                this.firstRow = r < 0 ? 0 : r;
            }
        },
        loadDir(dir) {
            this.loading = true;
            fetch('/api/pb/list?dir=' + encodeURIComponent(dir))
                .then((r) => r.json())
                .then((d) => {
                    this.path = dir;
                    if (d && d.label) {
                        this.label = d.label;
                    }
                    this.dirs = (d && d.dirs) || [];
                    this.files = (d && d.files) || [];
                    this.sel = 0;
                    this.firstRow = 0;
                    this.loading = false;
                    this.renderHint();
                    this.$nextTick(() => {
                        const box = this.$refs.grid;
                        if (box) {
                            box.scrollTop = 0;
                        }
                        this.measureRows();
                    });
                })
                .catch(() => {
                    this.dirs = [];
                    this.files = [];
                    this.loading = false;
                    this.hintText = '读不出这个目录';
                });
        },
        renderHint() {
            if (this.mode === 'view') {
                this.hintText = '左右翻页 · 返回退出';
                return;
            }
            this.hintText = '方向键选择 · OK 打开 · 返回退出';
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.mode === 'view') {
                if (name === 'LEFT') { this.step(-1); return true; }
                if (name === 'RIGHT') { this.step(1); return true; }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') { this.closeView(); return true; }
                return true;
            }
            const total = this.items.length;
            if (name === 'UP') { this.move(-COLS); return true; }
            if (name === 'DOWN') { this.move(COLS); return true; }
            if (name === 'LEFT') { this.move(-1); return true; }
            if (name === 'RIGHT') { this.move(1); return true; }
            if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                const it = this.items[this.sel];
                if (!it) {
                    return true;
                }
                if (it.kind === 'dir') {
                    const p = this.path ? this.path + '/' + it.name : it.name;
                    this.loadDir(p);
                } else {
                    this.openView(this.files.findIndex((f) => f.name === it.name));
                }
                return true;
            }
            return true;
        },
        /* 网格移动：左右在行内，上下跨行，越界时停在边上 */
        move(delta) {
            const total = this.items.length;
            if (!total) {
                return;
            }
            let i = this.sel;
            const col = i % COLS;
            const lastRow = Math.floor((total - 1) / COLS);
            if (delta === -1) {
                if (col > 0) { i -= 1; }
            } else if (delta === 1) {
                if (col < COLS - 1 && i + 1 < total) { i += 1; }
            } else if (delta === -COLS) {
                if (Math.floor(i / COLS) > 0) { i -= COLS; }
            } else if (delta === COLS) {
                if (Math.floor(i / COLS) < lastRow) { i += COLS; }
            }
            this.sel = i;
            this.scrollToSel();
        },
        scrollToSel() {
            this.$nextTick(() => {
                const box = this.$refs.grid;
                if (!box) {
                    return;
                }
                const cell = box.children[this.sel];
                if (!cell) {
                    return;
                }
                const top = cell.offsetTop;
                const bottom = top + cell.offsetHeight;
                if (top < box.scrollTop) {
                    box.scrollTop = top;
                } else if (bottom > box.scrollTop + box.clientHeight) {
                    box.scrollTop = bottom - box.clientHeight;
                }
                this.onScroll();
            });
        },
        openView(idx) {
            if (idx < 0 || idx >= this.files.length) {
                return;
            }
            this.viewIdx = idx;
            this.mode = 'view';
            this.fullLoaded = false;
            this.renderHint();
            this.prefetch(idx + 1);
        },
        closeView() {
            this.mode = 'browse';
            this.fullLoaded = false;
            this.renderHint();
        },
        step(d) {
            const n = this.files.length;
            if (!n) {
                return;
            }
            this.viewIdx = (this.viewIdx + d + n) % n;
            this.fullLoaded = false;
            this.prefetch(this.viewIdx + 1);
        },
        /* 返回：先退大图，再退一层目录，最后退出 app */
        handleBack() {
            if (this.mode === 'view') {
                this.closeView();
                return true;
            }
            if (this.path) {
                const parts = this.path.split('/');
                parts.pop();
                this.loadDir(parts.join('/'));
                return true;
            }
            return false;
        },
        isPlaying() {
            return false;
        }
    }
};
</script>

<style scoped>
/* ---------- 照片层 ----------
 *
 * 一层一个文件夹：进文件夹只看它自己的图片，不递归汇总。
 * 缩略图按需加载（只给看得见的格子挂图），大图按【OK】打开。
 */
.phlayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.ph-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.ph-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.ph-path {
    margin-left: auto;
    font-size: 13px;
    font-size: 1.35vw;
    color: var(--ink-1);
    max-width: 60%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.ph-grid {
    position: absolute;
    top: 6.6vw;
    left: 2.2vw;
    right: 2.2vw;
    bottom: 5.2vw;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
}

.ph-cell {
    width: 15.4%;
    margin: 0.4%;
}

.ph-thumb {
    width: 100%;
    height: 12.4vw;
    background: transparent;
    border: none;
    border-radius: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
}

.ph-cell.dir .ph-thumb {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid var(--hairline);
    border-radius: 0.5vw;
}

.ph-cell.sel .ph-thumb {
    box-shadow: 0 0 0 2px var(--accent);
}

.ph-cell.sel .ph-name {
    color: var(--ink-1);
}

.ph-img {
    width: 100%;
    height: 100%;
    object-fit: contain;
}

.ph-img-blank {
    display: block;
}

.ph-dir-icon {
    width: 40%;
    color: var(--ink-3);
}

.ph-dir-icon >>> svg {
    width: 100%;
    height: 100%;
    display: block;
}

.ph-name {
    margin-top: 0.3vw;
    font-size: 10px;
    font-size: 1vw;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.ph-empty {
    width: 100%;
    padding: 2vw 0.6vw;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-3);
}

/* ---------- 大图 ---------- */
.ph-view {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: #000;
}

.ph-full {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
}

/* 缩略图垫底：大图还在传的时候先有个模糊的底，不至于全黑 */
.ph-full-bg {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    filter: blur(6px);
    opacity: 0.55;
}

.ph-view-bar {
    position: absolute;
    left: 2.6vw;
    right: 2.6vw;
    bottom: 2.4vw;
    display: flex;
    align-items: baseline;
}

.ph-view-name {
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-1);
}

.ph-view-idx {
    margin-left: auto;
    font-family: var(--font-num);
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-2);
}

.ph-view-loading {
    position: absolute;
    left: 0;
    right: 0;
    top: 46%;
    text-align: center;
    font-size: 13px;
    font-size: 1.35vw;
    color: var(--ink-2);
}

.ph-hint {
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
</style>
