<template>
    <div class="tg-grid" ref="grid" @scroll="onScroll">
        <div v-if="!items.length" class="tg-empty">{{ emptyText }}</div>
        <div v-for="(it, i) in items" :key="it.key" class="tg-cell" :class="{ sel: i === sel, dir: it.kind === 'dir', note: fileIcon === 'note' && it.kind !== 'dir' }">
            <div class="tg-thumb">
                <span v-if="it.kind === 'dir'" class="tg-dir-icon">
                    <svg viewBox="0 0 48 48" fill="none">
                        <path d="M6 13a3 3 0 013-3h9l4 5h17a3 3 0 013 3v17a3 3 0 01-3 3H9a3 3 0 01-3-3V13z"
                            stroke="currentColor" stroke-width="2.4"/>
                    </svg>
                </span>
                <span v-else-if="fileIcon === 'note'" class="tg-note-icon">
                    <svg viewBox="0 0 48 48" fill="none">
                        <path d="M19 34V13l17-4v21" stroke="currentColor" stroke-width="2.6"
                            stroke-linejoin="round"/>
                        <circle cx="15" cy="34" r="5" stroke="currentColor" stroke-width="2.6"/>
                        <circle cx="32" cy="30" r="5" stroke="currentColor" stroke-width="2.6"/>
                    </svg>
                </span>
                <img v-else-if="visible(i)" class="tg-img" :src="thumbOf(it)" alt="">
                <span v-else class="tg-img tg-blank"></span>
            </div>
            <div class="tg-name">{{ it.name }}</div>
        </div>
    </div>
</template>

<script>
/* 通用缩略图网格：照片 app 和视频 app 共用。
 *
 * items: [{ key, kind: 'dir'|'file', name, thumb }]  —— dir 显示文件夹图标，file 显示缩略图
 * 缩略图拉不到（还没生成 / 出错）时自动换成默认图。
 *
 * 组件自己管光标和虚拟滚动（只给看得见的行挂图），按键交给父组件转发：
 * 父组件调用 handleKey(name)，用户按【OK】时组件 emit('open', item)。
 */
const DEFAULT_THUMB = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">' +
    '<rect width="160" height="90" fill="#1b2432"/>' +
    '<rect x="58" y="26" width="44" height="38" rx="4" fill="none" stroke="#5d6b80" stroke-width="3"/>' +
    '<path d="M72 38l18 7-18 7z" fill="#5d6b80"/></svg>');

export default {
    name: 'ThumbGrid',
    props: {
        items: { type: Array, required: true },
        cols: { type: Number, default: 6 },
        emptyText: { type: String, default: '空' },
        /* 文件格子没有缩略图时的替代图标：'note' = 音符（音乐用） */
        fileIcon: { type: String, default: '' }
    },
    data() {
        return {
            sel: 0,
            firstRow: 0,
            rowCount: 4,
            failed: {}
        };
    },
    watch: {
        items() {
            this.sel = 0;
            this.firstRow = 0;
            this.$nextTick(() => {
                const box = this.$refs.grid;
                if (box) {
                    box.scrollTop = 0;
                }
                this.measureRows();
            });
        }
    },
    methods: {
        thumbOf(it) {
            return this.failed[it.key] ? DEFAULT_THUMB : it.thumb;
        },
        onImgError(it) {
            // 缩略图没有（还没生成）或加载失败 → 用默认图
            this.$set(this.failed, it.key, true);
        },
        /* 虚拟滚动：只给看得见的行挂图 */
        visible(i) {
            const row = Math.floor(i / this.cols);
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
        /* 外部指定选中项：从播放器/大图返回时，记住刚才选的那个，别跳回第一个 */
        select(i) {
            const total = this.items.length;
            if (!total) {
                return;
            }
            this.sel = Math.max(0, Math.min(i, total - 1));
            this.scrollToSel();
        },
        move(delta) {
            const total = this.items.length;
            if (!total) {
                return;
            }
            let i = this.sel;
            const col = i % this.cols;
            if (delta === -1) {
                if (col > 0) { i -= 1; }
            } else if (delta === 1) {
                if (col < this.cols - 1 && i + 1 < total) { i += 1; }
            } else if (delta === -this.cols) {
                // 跨行：目标格子得真的存在（最后一行不满时不能跳到空位上）
                if (i - this.cols >= 0) { i -= this.cols; }
            } else if (delta === this.cols) {
                if (i + this.cols < total) { i += this.cols; }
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
        /* 方向键移动；【OK】打开（由父组件决定打开后做什么） */
        handleKey(name) {
            if (name === 'UP') { this.move(-this.cols); return true; }
            if (name === 'DOWN') { this.move(this.cols); return true; }
            if (name === 'LEFT') { this.move(-1); return true; }
            if (name === 'RIGHT') { this.move(1); return true; }
            if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                const it = this.items[this.sel];
                if (it) {
                    this.$emit('open', it);
                }
                return true;
            }
            return true;
        }
    }
};
</script>

<style scoped>
/* ---------- 通用缩略图网格 ---------- */
.tg-grid {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
}

.tg-cell {
    width: 15.4%;
    margin: 0.4%;
}

.tg-thumb {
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

/* 文件夹格子保留方框 */
.tg-cell.dir .tg-thumb {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid var(--hairline);
    border-radius: 0.5vw;
}

/* 音符格子（音乐）也给个方框，用强调色，跟文件夹的灰框区分开 */
.tg-cell.note .tg-thumb {
    background: rgba(57, 135, 229, 0.10);
    border: 1px solid rgba(57, 135, 229, 0.45);
    border-radius: 0.5vw;
}

.tg-cell.sel .tg-thumb {
    box-shadow: 0 0 0 2px var(--accent);
}

.tg-img {
    width: 100%;
    height: 100%;
    object-fit: contain;
}

.tg-blank {
    display: block;
}

.tg-dir-icon {
    width: 40%;
    color: var(--ink-3);
}

.tg-note-icon {
    width: 34%;
    color: var(--accent);
}

.tg-dir-icon >>> svg {
    width: 100%;
    height: 100%;
    display: block;
}

.tg-name {
    margin-top: 0.3vw;
    font-size: 10px;
    font-size: 1vw;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.tg-cell.sel .tg-name {
    color: var(--ink-1);
}

.tg-empty {
    width: 100%;
    padding: 2vw 0.6vw;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-3);
}
</style>
