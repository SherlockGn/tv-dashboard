<template>
    <section class="phlayer">
        <div class="ph-head">
            <span class="ph-title">照片</span>
            <span class="ph-path">{{ pathText }}</span>
        </div>

        <!-- 浏览：一格一个文件夹/图片（网格组件和视频 app 共用） -->
        <div v-if="mode === 'browse'" class="ph-gridwrap">
            <thumb-grid ref="grid" :items="items" :cols="6" empty-text="这里没有图片" @open="openItem"></thumb-grid>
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
import ThumbGrid from '../components/ThumbGrid.vue';

export default {
    name: 'PhotosApp',
    components: { ThumbGrid },
    data() {
        return {
            path: '',             // 相对源根的路径，'' = 根目录
            label: '',            // 源的名字（服务端给的）
            dirs: [],
            files: [],
            mode: 'browse',       // browse | view
            viewIdx: 0,
            loading: false,
            fullLoaded: false,
            dirStack: [],        // 每进一层文件夹就记下它是第几个，退回去时用
            pendingSel: -1,      // 目录加载完要恢复的光标位置
            hintText: ''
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
                file: f
            }));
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
                    this.loading = false;
                    this.renderHint();
                    // 目录换了一层，网格会自己把光标弹回第一个，这里再定回去
                    this.restoreSel(this.pendingSel);
                    this.pendingSel = -1;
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
        /* 网格里按了 OK：文件夹就进去，图片就打开大图 */
        openItem(it) {
            if (it.kind === 'dir') {
                const p = this.path ? this.path + '/' + it.name : it.name;
                // 记下这个文件夹在上一层是第几个，退回来时光标还停在它身上
                this.dirStack.push(this.items.indexOf(it));
                this.loadDir(p);
                return;
            }
            this.openView(this.files.indexOf(it.file));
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
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.mode === 'view') {
                if (name === 'LEFT') { this.step(-1); return true; }
                if (name === 'RIGHT') { this.step(1); return true; }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') { this.closeView(); return true; }
                return true;
            }
            return this.$refs.grid.handleKey(name);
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
            // 回到列表后，光标还停在这张图上（网格是被重新创建的，要重新指定）
            this.restoreSel(this.dirs.length + this.viewIdx);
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
                // 退回上一层，光标停在刚才进去的那个文件夹上
                this.pendingSel = this.dirStack.length ? this.dirStack.pop() : -1;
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

/* 网格本体在 components/ThumbGrid.vue（照片和视频 app 共用），这里只给位置 */
.ph-gridwrap {
    position: absolute;
    top: 6.6vw;
    left: 2.2vw;
    right: 2.2vw;
    bottom: 5.2vw;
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
