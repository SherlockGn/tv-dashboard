<template>
    <section class="cplayer">
        <div class="cp-head">
            <span class="cp-title">日历拼图</span>
            <span class="cp-info">
                <span v-if="todayLabel">{{ todayLabel }}</span>
                <span v-if="streak > 0"> · 连续 <b>{{ streak }}</b> 天</span>
            </span>
        </div>

        <div class="cp-main">
            <!-- 棋盘 -->
            <div class="cp-board" :style="boardStyle">
                <div v-for="(c, i) in board.cells" :key="'c' + i" class="cp-cell"
                     :class="[c.kind, { open: isOpen(c) }]"
                     :style="{ left: c.x * cell + 'px', top: c.y * cell + 'px', width: cell + 'px', height: cell + 'px' }">
                    <span class="cp-lab">{{ c.label }}</span>
                </div>
                <!-- 拼图块 -->
                <div v-for="(b, i) in blocks" :key="'b' + i" class="cp-piece"
                     :class="{ held: i === sel, bad: b.bad }" :style="blockStyle(b)">
                    <span v-for="(px, j) in b.pix" :key="j" class="cp-bcell"
                          :style="{ left: px.left, top: px.top, width: cell + 'px', height: cell + 'px', background: b.color }"></span>
                </div>
            </div>

            <!-- 拼图清单 -->
            <div class="cp-tray">
                <div v-for="(p, i) in pieces" :key="p.id" class="cp-chip"
                     :class="{ sel: i === sel, done: used[i] }">
                    <span class="cp-chip-name">{{ p.name }}</span>
                    <span class="cp-chip-state">{{ used[i] ? '已放' : '待放' }}</span>
                </div>
                <div class="cp-note">今天只留两格空着：<b>{{ openNames }}</b></div>
            </div>
        </div>

        <div v-if="done" class="cp-over">
            <div class="cp-over-title">完成！</div>
            <div class="cp-over-sub">连续 <b>{{ streak }}</b> 天 · 最佳 <b>{{ best }}</b> 天</div>
            <div class="cp-over-hint">按 OK 继续玩 · 返回退出</div>
        </div>

        <div class="cp-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 日历拼图：把 8 块多连骨牌铺在日历棋盘上，
 * 只留下「今天所在的月份格」和「今天所在的日期格」空着。
 *
 * 每天的题目一样（棋盘固定、只换留空的两格），同一个日期可以反复玩。
 * 连续完成天数存服务器：GET/POST /api/save/calendar。
 *
 * 遥控器：方向键移动手里的拼图 · OK 旋转 · 长按 OK 翻转 · 播放键换下一块 · 返回退出
 */
import { BOARD, PIECES } from './calendarPuzzleLayout.mjs';

const APP_KEY = 'calendar';
const NAMES = ['1', '2', '3', '4', '5', '6', '7', '8'];

export default {
    name: 'CalendarPuzzleApp',
    data() {
        return {
            board: BOARD,
            pieces: PIECES,
            blocks: [],          // 每块的当前形状 + 位置
            used: [],            // 每块是否已放下
            sel: 0,              // 手里拿着第几块
            cell: 30,            // 一格多少像素
            done: false,
            streak: 0,
            best: 0,
            today: '',
            lastDate: '',
            mock: ''
        };
    },
    computed: {
        todayLabel() {
            if (!this.today) {
                return '';
            }
            const d = this.today.split('-');
            return Number(d[1]) + '月' + Number(d[2]) + '日';
        },
        openNames() {
            const names = [];
            this.board.cells.forEach((c) => {
                if (this.isOpen(c)) {
                    names.push(c.label);
                }
            });
            return names.join('、');
        },
        boardStyle() {
            return {
                width: this.board.cols * this.cell + 'px',
                height: this.board.rows * this.cell + 'px'
            };
        },
        hint() {
            if (this.done) {
                return 'OK 再玩一次 · 返回退出';
            }
            return '方向键移动 · OK 旋转 · 长按 OK 翻转 · 播放键换块 · 返回退出';
        }
    },
    mounted() {
        this.mock = this.readMock();
        this.today = this.computeToday();
        this.fitBoard();
        this.newPuzzle();
        this.loadRecord();
    },
    beforeDestroy() {
        this._raf = null;
    },
    methods: {
        /* ---------- 日期 ---------- */
        readMock() {
            const m = /[?&]mock=(\d{4})-(\d{2})-(\d{2})/.exec(location.search);
            return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
        },
        computeToday() {
            if (this.mock) {
                return this.mock;
            }
            const d = new Date();
            const p = (n) => (n < 10 ? '0' + n : '' + n);
            return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
        },
        yesterdayOf(str) {
            const p = str.split('-');
            const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
            d.setDate(d.getDate() - 1);
            const q = (n) => (n < 10 ? '0' + n : '' + n);
            return d.getFullYear() + '-' + q(d.getMonth() + 1) + '-' + q(d.getDate());
        },
        /* ---------- 棋盘 ---------- */
        fitBoard() {
            const w = window.innerWidth || 960;
            const h = window.innerHeight || 540;
            const cw = Math.floor((w * 0.55) / this.board.cols);
            const ch = Math.floor((h * 0.62) / this.board.rows);
            this.cell = Math.max(12, Math.min(cw, ch));
        },
        isOpen(c) {
            // 今天该留空的格子：月份格 + 日期格
            if (!this.today) {
                return false;
            }
            const p = this.today.split('-');
            const month = Number(p[1]);
            const day = Number(p[2]);
            if (c.kind === 'month') {
                return c.index === month;
            }
            return c.index === day;
        },
        /* ---------- 拼图 ---------- */
        newPuzzle() {
            this.blocks = this.pieces.map((p, i) => {
                const b = {
                    id: p.id,
                    name: p.name,
                    color: p.color,
                    cells: p.cells.slice(),
                    x: 0,
                    y: 0,
                    bad: false
                };
                return b;
            });
            this.used = this.pieces.map(() => false);
            this.sel = 0;
            this.done = false;
            this.fitPiece(0);
            this.refresh();
        },
        /* 变换后的形状（旋转 rot 次 + 镜像） */
        shapeOf(b) {
            let cells = b.cells.map((c) => [c[0], c[1]]);
            if (b.flip) {
                const mx = Math.max.apply(null, cells.map((c) => c[0]));
                cells = cells.map((c) => [mx - c[0], c[1]]);
            }
            for (let r = 0; r < b.rot; r++) {
                const my = Math.max.apply(null, cells.map((c) => c[1]));
                cells = cells.map((c) => [my - c[1], c[0]]);
            }
            return cells;
        },
        /* 一块占的格子（棋盘坐标） */
        occupied(b) {
            return this.shapeOf(b).map((c) => [b.x + c[0], b.y + c[1]]);
        },
        boardSet() {
            const s = {};
            this.board.cells.forEach((c) => {
                s[c.x + ',' + c.y] = true;
            });
            return s;
        },
        /* 手里这块现在占的格子有没有问题：
         * 不能出界，也不能压到别的已放好的块（自己除外）。 */
        pieceValid(b, idx) {
            const set = this.boardSet();
            const others = {};
            this.blocks.forEach((o, i) => {
                if (i === idx) {
                    return;
                }
                if (i !== this.sel && !this.used[i]) {
                    return; // 还没上盘的块不占地方
                }
                this.occupied(o).forEach((c) => {
                    others[c[0] + ',' + c[1]] = true;
                });
            });
            const occ = this.occupied(b);
            for (let i = 0; i < occ.length; i++) {
                const k = occ[i][0] + ',' + occ[i][1];
                if (!set[k] || others[k]) {
                    return false;
                }
            }
            return true;
        },
        /* 把手里这块挪到能放下的位置（从当前位置螺旋搜索） */
        fitPiece(idx) {
            const b = this.blocks[idx];
            const saveX = b.x;
            const saveY = b.y;
            for (let r = 0; r <= 10; r++) {
                for (let dy = -r; dy <= r; dy++) {
                    for (let dx = -r; dx <= r; dx++) {
                        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) {
                            continue;
                        }
                        b.x = saveX + dx;
                        b.y = saveY + dy;
                        if (this.pieceValid(b, idx)) {
                            return true;
                        }
                    }
                }
            }
            b.x = saveX;
            b.y = saveY;
            return false;
        },
        refresh() {
            const self = this;
            this.blocks.forEach((b, i) => {
                b.bad = i === this.sel ? !this.pieceValid(b, i) : false;
                /* 每块的格子在棋盘上的像素位置（相对棋盘原点） */
                const cells = this.shapeOf(b);
                const xs = cells.map((c) => c[0]);
                const ys = cells.map((c) => c[1]);
                const minX = b.x + Math.min.apply(null, xs);
                const minY = b.y + Math.min.apply(null, ys);
                b.pix = cells.map((c) => ({
                    left: (b.x + c[0] - minX) * this.cell + 'px',
                    top: (b.y + c[1] - minY) * this.cell + 'px'
                }));
                b.left = minX * this.cell;
                b.top = minY * this.cell;
            });
            // 完成判定：除两格外全部盖住（只算已经上盘的块）
            const covered = {};
            this.blocks.forEach((b, i) => {
                if (i !== this.sel && !this.used[i]) {
                    return;
                }
                this.occupied(b).forEach((c) => {
                    covered[c[0] + ',' + c[1]] = true;
                });
            });
            let openCount = 0;
            let openOk = true;
            this.board.cells.forEach((c) => {
                const k = c.x + ',' + c.y;
                const isOpen = self.isOpen(c);
                if (isOpen) {
                    openCount++;
                    if (covered[k]) {
                        openOk = false;
                    }
                } else if (!covered[k]) {
                    openOk = false;
                }
            });
            if (openOk && openCount === 2 && !this.done) {
                this.done = true;
                this.countStreak();
            }
        },
        /* ---------- 连胜 ---------- */
        loadRecord() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/save/' + APP_KEY)
                .then((r) => r.json())
                .then((d) => {
                    if (!d) {
                        return;
                    }
                    this.streak = Number(d.streak) || 0;
                    this.best = Number(d.best) || 0;
                    this.lastDate = d.lastDate || '';
                })
                .catch(() => { /* 取不到就当没记录 */ });
        },
        countStreak() {
            const today = this.today;
            if (this.lastDate === today) {
                return; // 今天已经计过
            }
            let s = 1;
            if (this.lastDate && this.lastDate === this.yesterdayOf(today)) {
                s = this.streak + 1;
            }
            this.streak = s;
            this.best = Math.max(this.best, s);
            this.lastDate = today;
            this.saveRecord();
        },
        saveRecord() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/save/' + APP_KEY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ streak: this.streak, best: this.best, lastDate: this.lastDate })
            }).catch(() => { /* 存不上就只留本次会话里的记录 */ });
        },
        /* ---------- 绘制 ---------- */
        blockStyle(b) {
            return {
                left: b.left + 'px',
                top: b.top + 'px'
            };
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.done) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newPuzzle();
                }
                return true;
            }
            if (name === 'LEFT' || name === 'RIGHT' || name === 'UP' || name === 'DOWN') {
                const b = this.blocks[this.sel];
                const dx = name === 'LEFT' ? -1 : name === 'RIGHT' ? 1 : 0;
                const dy = name === 'UP' ? -1 : name === 'DOWN' ? 1 : 0;
                const ox = b.x;
                const oy = b.y;
                b.x += dx;
                b.y += dy;
                if (!this.pieceValid(b, this.sel)) {
                    b.x = ox;
                    b.y = oy;
                }
                this.refresh();
                return true;
            }
            if (name === 'CENTER') {
                const b = this.blocks[this.sel];
                b.rot = (b.rot + 1) % 4;
                if (!this.fitPiece(this.sel)) {
                    b.rot = (b.rot + 3) % 4;
                }
                this.refresh();
                return true;
            }
            if (name === 'LONG_CENTER') {
                const b = this.blocks[this.sel];
                b.flip = !b.flip;
                if (!this.fitPiece(this.sel)) {
                    b.flip = !b.flip;
                }
                this.refresh();
                return true;
            }
            if (name === 'PLAY_PAUSE') {
                this.used[this.sel] = true;
                this.sel = (this.sel + 1) % this.blocks.length;
                this.fitPiece(this.sel);
                this.refresh();
                return true;
            }
            return true;
        },
        handleBack() {
            return false;
        },
        isPlaying() {
            return !this.done;
        }
    }
};
</script>

<style scoped>
/* ---------- 日历拼图 ---------- */
.cplayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.cp-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.cp-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.cp-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.cp-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

.cp-main {
    position: absolute;
    top: 7vw;
    left: 3vw;
    right: 3vw;
    bottom: 4.5vw;
}

.cp-board {
    position: absolute;
    left: 46%;
    top: 0;
    transform: translateX(-50%);
}

.cp-cell {
    position: absolute;
    box-sizing: border-box;
    border: 1px solid var(--hairline);
    background: rgba(255, 255, 255, 0.05);
    display: flex;
    align-items: center;
    justify-content: center;
}

.cp-cell.month {
    background: rgba(255, 255, 255, 0.10);
}

.cp-cell.open {
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.20);
}

.cp-lab {
    font-size: 10px;
    font-size: 0.95vw;
    color: var(--ink-2);
}

.cp-cell.open .cp-lab {
    color: var(--ink-1);
}

/* 拼图块 */
.cp-piece {
    position: absolute;
    pointer-events: none;
}

.cp-bcell {
    position: absolute;
    box-sizing: border-box;
    border: 1px solid rgba(0, 0, 0, 0.25);
    border-radius: 3px;
    opacity: 0.92;
}

.cp-piece.held .cp-bcell {
    opacity: 1;
    box-shadow: 0 0 0 2px var(--accent);
}

.cp-piece.bad .cp-bcell {
    box-shadow: 0 0 0 2px #e0605a;
}

/* 右侧清单 */
.cp-tray {
    position: absolute;
    right: 0;
    top: 0;
    width: 22vw;
}

.cp-chip {
    display: inline-block;
    vertical-align: top;
    width: 9.6vw;
    margin: 0 0.6vw 0.8vw 0.6vw;
    padding: 0.7vw 0;
    border: 1px solid var(--hairline);
    border-radius: 0.6vw;
    background: rgba(255, 255, 255, 0.05);
    color: var(--ink-3);
    text-align: center;
}

.cp-chip.sel {
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
    color: var(--ink-1);
}

.cp-chip.done {
    opacity: 0.45;
}

.cp-chip-name {
    font-size: 12px;
    font-size: 1.15vw;
}

.cp-chip-state {
    display: block;
    margin-top: 0.2vw;
    font-size: 10px;
    font-size: 0.95vw;
    color: var(--ink-3);
}

.cp-note {
    margin-top: 1.2vw;
    font-size: 11px;
    font-size: 1.1vw;
    color: var(--ink-3);
    line-height: 1.6;
}

.cp-note b {
    color: var(--ink-1);
    font-weight: 400;
}

/* 完成 */
.cp-over {
    position: absolute;
    top: 19vw;
    left: 0;
    right: 0;
    text-align: center;
}

.cp-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.cp-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.cp-over-sub b {
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

.cp-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

.cp-hint {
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
