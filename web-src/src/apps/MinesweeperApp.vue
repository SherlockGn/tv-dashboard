<template>
    <section class="mslayer">
        <div class="ms-head">
            <span class="ms-title">扫雷</span>
            <span class="ms-info">
                雷 <b>{{ flagsLeft }}</b> · 用时 <b>{{ timeText }}</b>
                <span v-if="mode === 'play'"> · 最佳 <b>{{ bestText }}</b></span>
            </span>
        </div>

        <!-- 选难度 -->
        <div v-if="mode === 'menu'" class="ms-menu">
            <div v-for="(lv, i) in levels" :key="lv.name" class="ms-level" :class="{ sel: i === selIdx }">
                <div class="ms-level-name">{{ lv.name }}</div>
                <div class="ms-level-sub">{{ lv.cols }}×{{ lv.rows }} · {{ lv.mines }} 个雷</div>
                <div class="ms-level-best">{{ bestLabel(i) }}</div>
            </div>
        </div>

        <!-- 雷区 -->
        <div v-else class="ms-board" :style="boardStyle">
            <div v-for="(c, i) in cells" :key="i" class="ms-cell" :class="cellClass(i)"
                 @click="reveal(i)">
                <span v-if="c.open && !c.mine && c.near" class="ms-num">{{ c.near }}</span>
                <span v-else-if="c.flag" class="ms-icon" v-html="flagSvg"></span>
                <span v-else-if="c.open && c.mine" class="ms-icon" v-html="mineSvg"></span>
            </div>
        </div>

        <div v-if="won" class="ms-over">
            <div class="ms-over-title">扫雷成功！</div>
            <div class="ms-over-sub">用时 {{ timeText }}<span v-if="newRecord"> · 新纪录</span></div>
            <div class="ms-over-hint">按 OK 再来一局</div>
        </div>
        <div v-else-if="lost" class="ms-over">
            <div class="ms-over-title">踩雷了</div>
            <div class="ms-over-sub">标错的旗 <b>{{ wrongFlags }}</b> 个</div>
            <div class="ms-over-hint">按 OK 再来一局</div>
        </div>

        <div class="ms-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 扫雷：初级 9×9/10 雷、中级 16×16/40 雷。
 *
 * 遥控器：方向键移光标、OK 翻开格子、长按 OK 插旗/取消旗、返回退出。
 * 最佳用时存服务器：GET/POST /api/save/minesweeper（不用 localStorage）。
 */
const APP_KEY = 'minesweeper';
const LEVELS = [
    { name: '初级', cols: 9, rows: 9, mines: 10, cell: 38 },
    { name: '中级', cols: 16, rows: 16, mines: 40, cell: 21 }
];

const FLAG_SVG = '<svg viewBox="0 0 24 24" fill="none">' +
    '<path d="M5 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M6 4h11l-3 4 3 4H6z" fill="currentColor"/></svg>';

const MINE_SVG = '<svg viewBox="0 0 24 24" fill="none">' +
    '<circle cx="12" cy="12" r="5" fill="currentColor"/>' +
    '<path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"' +
    ' stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

export default {
    name: 'MinesweeperApp',
    data() {
        return {
            levels: LEVELS,
            selIdx: 0,
            levelIdx: 0,
            mode: 'menu',        // menu | play
            cols: 9,
            rows: 9,
            mines: 10,
            cellPx: 38,
            cells: [],
            cx: 0,
            cy: 0,
            flags: 0,
            elapsed: 0,
            started: false,
            won: false,
            lost: false,
            newRecord: false,
            best: {},             // { "0": 秒, "1": 秒 }
            _timer: null
        };
    },    computed: {
        flagSvg() {
            return FLAG_SVG;
        },
        mineSvg() {
            return MINE_SVG;
        },
        flagsLeft() {
            return this.mines - this.flags;
        },
        wrongFlags() {
            let n = 0;
            this.cells.forEach((c) => {
                if (c.flag && !c.mine) {
                    n++;
                }
            });
            return n;
        },
        timeText() {
            const m = Math.floor(this.elapsed / 60);
            const s = this.elapsed % 60;
            return (m < 10 ? '0' + m : '' + m) + ':' + (s < 10 ? '0' + s : '' + s);
        },
        bestText() {
            const b = this.best[this.levelIdx];
            return b ? b + 's' : '--';
        },
        boardStyle() {
            return {
                gridTemplateColumns: 'repeat(' + this.cols + ', ' + this.cellPx + 'px)',
                gridTemplateRows: 'repeat(' + this.rows + ', ' + this.cellPx + 'px)'
            };
        },
        hint() {
            if (this.mode === 'menu') {
                return '左右选难度 · OK 开始 · 返回退出';
            }
            if (this.won || this.lost) {
                return 'OK 再来一局 · 返回退出';
            }
            return '方向键移光标 · OK 翻开 · 长按 OK 插旗 · 返回退出';
        }
    },
    created() {
        this._timer = null;
    },
    mounted() {
        this.loadBest();
    },
    beforeDestroy() {
        this.stopTimer();
    },
    methods: {
        bestLabel(i) {
            const b = this.best[i];
            return b ? '最佳 ' + b + ' 秒' : '暂无记录';
        },
        loadBest() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/save/' + APP_KEY)
                .then((r) => r.json())
                .then((d) => {
                    if (d && d.best && typeof d.best === 'object') {
                        this.best = d.best;
                    }
                })
                .catch(() => { /* 取不到就当没记录 */ });
        },
        saveBest(best) {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/save/' + APP_KEY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ best: best })
            }).catch(() => { /* 存不上就只留本次会话里的记录 */ });
        },
        /* ---------- 局面 ---------- */
        newGame(idx) {
            this.stopTimer();
            const lv = LEVELS[idx];
            this.levelIdx = idx;
            this.cols = lv.cols;
            this.rows = lv.rows;
            this.mines = lv.mines;
            this.cellPx = lv.cell;
            this.cells = [];
            for (let i = 0; i < this.cols * this.rows; i++) {
                this.cells.push({ mine: false, near: 0, open: false, flag: false });
            }
            this.flags = 0;
            this.elapsed = 0;
            this.started = false;
            this.won = false;
            this.lost = false;
            this.newRecord = false;
            this.cx = Math.floor(this.cols / 2);
            this.cy = Math.floor(this.rows / 2);
            this.mode = 'play';
        },
        placeMines(safeIdx) {
            const n = this.cols * this.rows;
            const safe = [];
            const sx = safeIdx % this.cols;
            const sy = Math.floor(safeIdx / this.cols);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const x = sx + dx;
                    const y = sy + dy;
                    if (x >= 0 && y >= 0 && x < this.cols && y < this.rows) {
                        safe.push(y * this.cols + x);
                    }
                }
            }
            const pool = [];
            for (let i = 0; i < n; i++) {
                if (safe.indexOf(i) < 0) {
                    pool.push(i);
                }
            }
            /* 洗牌取前 mines 个 */
            for (let i = pool.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const t = pool[i];
                pool[i] = pool[j];
                pool[j] = t;
            }
            for (let i = 0; i < this.mines && i < pool.length; i++) {
                this.cells[pool[i]].mine = true;
            }
            /* 数相邻雷 */
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    let near = 0;
                    for (let dy = -1; dy <= 1; dy++) {
                        for (let dx = -1; dx <= 1; dx++) {
                            if (!dx && !dy) {
                                continue;
                            }
                            const x = c + dx;
                            const y = r + dy;
                            if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) {
                                continue;
                            }
                            if (this.cells[y * this.cols + x].mine) {
                                near++;
                            }
                        }
                    }
                    this.cells[r * this.cols + c].near = near;
                }
            }
        },
        reveal(idx) {
            if (this.won || this.lost) {
                return;
            }
            const c = this.cells[idx];
            if (c.open || c.flag) {
                return;
            }
            if (!this.started) {
                this.started = true;
                this.placeMines(idx);
                this.startTimer();
            }
            if (c.mine) {
                c.open = true;
                this.lose();
                return;
            }
            this.flood(idx);
            this.checkWin();
        },
        flood(idx) {
            const stack = [idx];
            while (stack.length) {
                const i = stack.pop();
                const c = this.cells[i];
                if (c.open || c.flag) {
                    continue;
                }
                c.open = true;
                if (c.near) {
                    continue;
                }
                const x = i % this.cols;
                const y = Math.floor(i / this.cols);
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) {
                            continue;
                        }
                        const ni = ny * this.cols + nx;
                        if (!this.cells[ni].open && !this.cells[ni].mine) {
                            stack.push(ni);
                        }
                    }
                }
            }
        },
        toggleFlag(idx) {
            if (this.won || this.lost) {
                return;
            }
            const c = this.cells[idx];
            if (c.open) {
                return;
            }
            c.flag = !c.flag;
            this.flags += c.flag ? 1 : -1;
        },
        checkWin() {
            let closed = 0;
            this.cells.forEach((c) => {
                if (!c.open && !c.mine) {
                    closed++;
                }
            });
            if (closed) {
                return;
            }
            this.won = true;
            this.stopTimer();
            const key = String(this.levelIdx);
            if (!this.best[key] || this.elapsed < this.best[key]) {
                this.best[key] = this.elapsed;
                this.newRecord = true;
                const best = Object.assign({}, this.best);
                this.saveBest(best);
            }
        },
        lose() {
            this.lost = true;
            this.stopTimer();
            /* 把所有雷显示出来 */
            this.cells.forEach((c) => {
                if (c.mine) {
                    c.open = true;
                }
            });
        },
        startTimer() {
            this.stopTimer();
            this._startAt = Date.now();
            this._timer = setInterval(() => {
                this.elapsed = Math.floor((Date.now() - this._startAt) / 1000);
            }, 500);
        },
        stopTimer() {
            if (this._timer) {
                clearInterval(this._timer);
                this._timer = null;
            }
        },
        cellClass(i) {
            const c = this.cells[i];
            return {
                open: c.open,
                flag: c.flag,
                mine: c.open && c.mine,
                cur: i === this.cy * this.cols + this.cx
            };
        },
        moveCursor(dx, dy) {
            this.cx = Math.max(0, Math.min(this.cols - 1, this.cx + dx));
            this.cy = Math.max(0, Math.min(this.rows - 1, this.cy + dy));
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.mode === 'menu') {
                if (name === 'LEFT' || name === 'UP') {
                    this.selIdx = (this.selIdx - 1 + this.levels.length) % this.levels.length;
                    return true;
                }
                if (name === 'RIGHT' || name === 'DOWN') {
                    this.selIdx = (this.selIdx + 1) % this.levels.length;
                    return true;
                }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newGame(this.selIdx);
                    return true;
                }
                return true;
            }
            if (this.won || this.lost) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newGame(this.levelIdx);
                }
                return true;
            }
            const idx = this.cy * this.cols + this.cx;
            if (name === 'LEFT') { this.moveCursor(-1, 0); return true; }
            if (name === 'RIGHT') { this.moveCursor(1, 0); return true; }
            if (name === 'UP') { this.moveCursor(0, -1); return true; }
            if (name === 'DOWN') { this.moveCursor(0, 1); return true; }
            if (name === 'CENTER') { this.reveal(idx); return true; }
            if (name === 'PLAY_PAUSE' || name === 'LONG_CENTER') { this.toggleFlag(idx); return true; }
            return true;
        },
        handleBack() {
            this.stopTimer();
            return false;
        },
        isPlaying() {
            return this.mode === 'play' && !this.won && !this.lost;
        }
    }
};
</script>

<style scoped>
/* ---------- 扫雷 ----------
 *
 * 光标用方框标出；数字是白色的（数字本身就说清了几颗雷，不用再上色）。
 */
.mslayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.ms-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.ms-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.ms-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.ms-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

/* ---------- 选难度 ---------- */
.ms-menu {
    position: absolute;
    top: 16vw;
    left: 0;
    right: 0;
    text-align: center;
}

.ms-level {
    display: inline-block;
    vertical-align: top;
    width: 20vw;
    margin: 0 1.4vw;
    padding: 2vw 0 1.6vw 0;
    border: 1px solid var(--hairline);
    border-radius: 1vw;
    background: rgba(255, 255, 255, 0.05);
    color: var(--ink-2);
}

.ms-level.sel {
    color: var(--ink-1);
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
}

.ms-level-name {
    font-size: 15px;
    font-size: 1.5vw;
    letter-spacing: 0.1em;
}

.ms-level-sub {
    margin-top: 0.6vw;
    font-size: 12px;
    font-size: 1.2vw;
}

.ms-level-best {
    margin-top: 0.4vw;
    font-size: 11px;
    font-size: 1.1vw;
    color: var(--ink-3);
}

/* ---------- 雷区 ---------- */
.ms-board {
    position: absolute;
    top: 8vw;
    left: 50%;
    transform: translateX(-50%);
    display: grid;
}

.ms-cell {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    border: 1px solid var(--hairline);
    background: rgba(255, 255, 255, 0.06);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink-1);
}

.ms-cell.open {
    background: rgba(255, 255, 255, 0.02);
}

.ms-cell.cur {
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
}

.ms-cell.mine {
    background: rgba(224, 96, 95, 0.22);
}

.ms-num {
    font-family: var(--font-num);
    font-size: 13px;
    font-size: 1.35vw;
}

.ms-icon {
    width: 62%;
    height: 62%;
    display: block;
}

.ms-icon >>> svg {
    width: 100%;
    height: 100%;
    display: block;
}

/* ---------- 结束 ---------- */
.ms-over {
    position: absolute;
    top: 22vw;
    left: 0;
    right: 0;
    text-align: center;
}

.ms-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.ms-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.ms-over-sub b {
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

.ms-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

.ms-hint {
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
