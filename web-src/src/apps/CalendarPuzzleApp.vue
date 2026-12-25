<template>
    <section class="cplayer">
        <div class="cp-head">
            <span class="cp-title">日历拼图</span>
            <span class="cp-mode" :class="mode">{{ modeName }}</span>
            <span class="cp-info">
                <span v-if="todayLabel">{{ todayLabel }}</span>
                <span v-if="streak > 0"> · 连续 <b>{{ streak }}</b> 天</span>
            </span>
        </div>

        <div class="cp-main">
            <!-- 棋盘 -->
            <div class="cp-boardwrap">
                <div class="cp-board" :style="boardStyle">
                    <div v-for="(c, i) in board.cells" :key="'c' + i" class="cp-cell"
                         :class="[c.kind, { open: isOpen(c) }]"
                         :style="{ left: c.x * cell + 'px', top: c.y * cell + 'px', width: cell + 'px', height: cell + 'px' }">
                        <span class="cp-lab">{{ c.label }}</span>
                    </div>
                    <!-- 拼图块：只有手上的和已放好的画在盘上 -->
                    <div v-for="(b, i) in blocks" v-show="b.show" :key="'b' + i" class="cp-piece"
                         :class="{ held: i === sel, bad: b.bad }" :style="blockStyle(b)">
                        <span v-for="(px, j) in b.pix" :key="j" class="cp-bcell"
                              :style="{ left: px.left, top: px.top, width: cell + 'px', height: cell + 'px', background: b.color }"></span>
                    </div>
                </div>
            </div>

            <!-- 拼图清单 -->
            <div class="cp-tray">
                <div v-for="(p, i) in pieces" :key="p.id" class="cp-chip"
                     :class="{ sel: i === sel, done: used[i], tray: mode === 'select' && i === traySel }">
                    <span class="cp-mini" :style="miniStyle(i)">
                        <span v-for="(c, j) in miniCells(i)" :key="j" class="cp-mcell"
                              :style="{ left: c[0] * miniPx(i) + 'px', top: c[1] * miniPx(i) + 'px',
                                        width: miniPx(i) + 'px', height: miniPx(i) + 'px', background: p.color }"></span>
                    </span>
                    <span class="cp-chip-name">{{ p.name }}</span>
                    <span class="cp-chip-state">{{ used[i] ? '已放' : (i === sel ? '手上' : '待放') }}</span>
                </div>
                <div class="cp-note">今天只留三格空着：<b>{{ openNames }}</b></div>
            </div>
        </div>

        <div v-if="done" class="cp-over">
            <div class="cp-over-title">完成！</div>
            <div class="cp-over-sub">连续 <b>{{ streak }}</b> 天 · 最佳 <b>{{ best }}</b> 天</div>
            <div class="cp-over-hint">按 OK 继续玩 · 返回退出</div>
        </div>

        <div v-if="msg" class="cp-msg">{{ msg }}</div>
        <div class="cp-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 日历拼图：把 10 块多连骨牌铺在日历棋盘上，
 * 只留下「今天所在的月份格」「今天所在的日期格」「今天所在的星期格」空着。
 *
 * 每天的题目一样（棋盘固定、只换留空的三格），同一个日期可以反复玩。
 * 连续完成天数存服务器：GET/POST /api/save/calendar。
 *
 * 遥控器：方向键移动手里的拼图 · OK 旋转 · 长按 OK 翻转 · 播放键换下一块 · 返回退出
 */
import { BOARD, PIECES } from './calendarPuzzleLayout.mjs';

const APP_KEY = 'calendar';
const WEEK_NAMES = ['日', '一', '二', '三', '四', '五', '六'];

export default {
    name: 'CalendarPuzzleApp',
    data() {
        return {
            board: BOARD,
            pieces: PIECES,
            blocks: [],          // 每块的当前形状 + 位置
            used: [],            // 每块是否已放下
            sel: 0,              // 手里拿着第几块
            traySel: 0,          // 选择模式里清单上高亮的是第几块
            mode: 'place',       // place 摆放 / transform 变换 / select 选择
            msg: '',             // 临时提示（比如「这里放不下」）
            cell: 30,            // 一格多少像素
            mini: 9,             // 清单里缩略图的一格多少像素
            done: false,
            streak: 0,
            best: 0,
            today: '',
            weekday: 0,          // 0 = 周日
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
            return Number(d[1]) + '月' + Number(d[2]) + '日 星期' + WEEK_NAMES[this.weekday];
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
                return window.__tvHost ? 'OK 再玩一次 · 返回退出' : '回车再玩一次 · Esc 退出';
            }
            const pc = !window.__tvHost;
            const ok = pc ? '回车' : 'OK';
            const hold = pc ? '按住回车' : '长按 OK';
            if (this.mode === 'transform') {
                return '←→ 旋转 · ↑↓ 翻转 · ' + ok + ' 放下 · ' + hold + ' 选块';
            }
            if (this.mode === 'select') {
                return '方向键选块 · ' + ok + ' 拿起 · ' + hold + ' 摆放';
            }
            return '方向键移动 · ' + ok + ' 放下 · ' + hold + ' 变换';
        },
        modeName() {
            return { place: '摆放', transform: '变换', select: '选择' }[this.mode] || '';
        }
    },
    mounted() {
        this.mock = this.readMock();
        this.today = this.computeToday();
        this.weekday = this.weekdayOf(this.today);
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
        /* 星期几：0 = 周日（Sakamoto 算法，不用依赖） */
        weekdayOf(str) {
            const p = str.split('-');
            let y = Number(p[0]);
            const m = Number(p[1]);
            const d = Number(p[2]);
            const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
            if (m < 3) {
                y -= 1;
            }
            return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400)
                + t[m - 1] + d) % 7;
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
            /* 左边留给棋盘（右边 20vw 是清单），上下留出标题栏和提示行 */
            const availW = w * 0.76;
            const availH = h - w * 0.07 - w * 0.045;
            this.cell = Math.max(12, Math.floor(Math.min(availW / this.board.cols, availH / this.board.rows)));
            this.mini = Math.max(6, Math.min(16, Math.round(w * 0.009)));
        },
        isOpen(c) {
            // 今天该留空的三格：月份格 + 日期格 + 星期格
            if (!this.today) {
                return false;
            }
            const p = this.today.split('-');
            const month = Number(p[1]);
            const day = Number(p[2]);
            if (c.kind === 'month') {
                return c.index === month;
            }
            if (c.kind === 'week') {
                return c.index === this.weekday;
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
                    rot: 0,          // 转了几次（0~3）
                    flip: false,     // 有没有镜像
                    bad: false,
                    show: false,     // 要不要画在棋盘上
                    pix: [],         // 每格在棋盘上的像素位置
                    left: 0,
                    top: 0
                };
                return b;
            });
            this.used = this.pieces.map(() => false);
            this.sel = 0;
            this.traySel = 0;
            this.mode = 'place';
            this.msg = '';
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
                /* 只有手上的和已放好的画在棋盘上，其余的留在右边的清单里 */
                b.show = (i === this.sel) || this.used[i];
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
            if (openOk && openCount === 3 && !this.done) {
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
        /* 清单里每块的缩略图（当前朝向，左上角对齐） */
        miniCells(idx) {
            const shape = this.shapeOf(this.blocks[idx]);
            const minX = Math.min.apply(null, shape.map((c) => c[0]));
            const minY = Math.min.apply(null, shape.map((c) => c[1]));
            return shape.map((c) => [c[0] - minX, c[1] - minY]);
        },
        miniStyle(idx) {
            const cells = this.miniCells(idx);
            const xs = cells.map((c) => c[0]);
            const ys = cells.map((c) => c[1]);
            const s = this.miniPx(idx);
            return {
                width: (Math.max.apply(null, xs) + 1) * s + 'px',
                height: (Math.max.apply(null, ys) + 1) * s + 'px'
            };
        },
        /* 缩略图一格多少像素：太高太宽的块按比例缩小，最多 3 格高 */
        miniPx(idx) {
            const cells = this.miniCells(idx);
            const rows = Math.max.apply(null, cells.map((c) => c[1])) + 1;
            const cols = Math.max.apply(null, cells.map((c) => c[0])) + 1;
            return Math.max(5, Math.min(this.mini, Math.floor(this.mini * 3 / Math.max(rows, cols))));
        },
        blockStyle(b) {
            return {
                left: b.left + 'px',
                top: b.top + 'px'
            };
        },
        /* ---------- 按键 ----------
         * 遥控器只有方向键 + OK + 长按 OK + 返回，没有播放键，所以分三种模式：
         *   摆放：方向键移动手里的块，OK 放下（放下后自动拿下一块）
         *   变换：←→ 旋转 90°，↑↓ 翻转，OK 放下
         *   选择：方向键在右边清单里选块，OK 拿起
         * 长按 OK 在三种模式之间循环：摆放 → 变换 → 选择 → 摆放
         */
        handleKey(name) {
            if (this.done) {
                if (name === 'CENTER' || name === 'LONG_CENTER') {
                    this.newPuzzle();
                }
                return true;
            }
            /* 长按 OK：切模式 */
            if (name === 'LONG_CENTER') {
                this.mode = this.mode === 'place' ? 'transform' : (this.mode === 'transform' ? 'select' : 'place');
                if (this.mode === 'select') {
                    this.traySel = this.sel;
                }
                return true;
            }
            if (this.mode === 'select') {
                return this.handleSelectKey(name);
            }
            if (name === 'LEFT' || name === 'RIGHT' || name === 'UP' || name === 'DOWN') {
                if (this.mode === 'transform') {
                    this.transformPiece(name);
                } else {
                    this.moveHeld(name);
                }
                return true;
            }
            if (name === 'CENTER') {
                this.placeHeld();
                return true;
            }
            return true;
        },
        /* 选择模式：上下左右在右边清单（两列）里选块 */
        handleSelectKey(name) {
            const cols = 2;
            const rows = Math.ceil(this.pieces.length / cols);
            let row = Math.floor(this.traySel / cols);
            let col = this.traySel % cols;
            if (name === 'LEFT') {
                if (col > 0) {
                    col--;
                }
            } else if (name === 'RIGHT') {
                if (col < cols - 1 && this.traySel + 1 < this.pieces.length) {
                    col++;
                }
            } else if (name === 'UP') {
                if (row > 0) {
                    row--;
                }
            } else if (name === 'DOWN') {
                if (row < rows - 1 && this.traySel + cols < this.pieces.length) {
                    row++;
                }
            } else if (name === 'CENTER') {
                this.pickUp(this.traySel);
                return true;
            }
            this.traySel = row * cols + col;
            return true;
        },
        /* 移动手里的块 */
        moveHeld(name) {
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
        },
        /* 变换模式：←→ 旋转，↑↓ 翻转 */
        transformPiece(name) {
            const b = this.blocks[this.sel];
            const turn = name === 'RIGHT' ? 1 : name === 'LEFT' ? 3 : 0;
            if (turn) {
                b.rot = (b.rot + turn) % 4;
            } else {
                b.flip = !b.flip;
            }
            if (!this.fitPiece(this.sel)) {
                /* 转不开就还原 */
                if (turn) {
                    b.rot = (b.rot + (turn === 1 ? 3 : 1)) % 4;
                } else {
                    b.flip = !b.flip;
                }
                this.flash('这里转不开');
            }
            this.refresh();
        },
        /* 放下手里的块 */
        placeHeld() {
            const b = this.blocks[this.sel];
            if (!this.pieceValid(b, this.sel)) {
                this.flash('这里放不下');
                return;
            }
            this.used = this.used.map((u, i) => (i === this.sel ? true : u));
            /* 放下后自动拿下一块还没放的 */
            let next = -1;
            for (let i = 0; i < this.blocks.length; i++) {
                if (!this.used[i]) {
                    next = i;
                    break;
                }
            }
            if (next >= 0) {
                this.sel = next;
                this.traySel = next;
                this.fitPiece(next);
            }
            this.refresh();
        },
        /* 选择模式：拿起某一块（盘上放着的先拿下来），拿起来就回摆放模式 */
        pickUp(idx) {
            if (idx === this.sel) {
                this.mode = 'place';
                return;
            }
            this.used = this.used.map((u, i) => (i === idx ? false : u));
            this.sel = idx;
            this.traySel = idx;
            this.mode = 'place';
            this.fitPiece(idx);
            this.refresh();
        },
        flash(msg) {
            this.msg = msg;
            if (this._msgTimer) {
                clearTimeout(this._msgTimer);
            }
            this._msgTimer = setTimeout(() => {
                this.msg = '';
            }, 1500);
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

/* 当前模式 */
.cp-mode {
    margin-left: 1.4vw;
    padding: 0.1vw 0.9vw;
    border: 1px solid var(--accent);
    border-radius: 0.4vw;
    font-size: 11px;
    font-size: 1.05vw;
    letter-spacing: 0.15em;
    color: var(--ink-1);
}

.cp-mode.transform {
    border-color: #e07a5f;
    color: #f0a58f;
}

.cp-mode.select {
    border-color: #6b8f3a;
    color: #a8c97a;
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
    left: 2vw;
    right: 2vw;
    bottom: 4.5vw;
    display: flex;
    align-items: flex-start;
}

.cp-boardwrap {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
}

.cp-board {
    position: relative;
    flex: none;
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
    flex: 0 0 21vw;
    width: 21vw;
    padding-top: 0.2vw;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.6vw;
    align-content: start;
}

.cp-chip {
    height: 6.3vw;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    border: 1px solid var(--hairline);
    border-radius: 0.6vw;
    background: rgba(255, 255, 255, 0.05);
    color: var(--ink-3);
    text-align: center;
}

.cp-mini {
    position: relative;
    display: block;
    margin: 0 auto 0.3vw;
}

.cp-mcell {
    position: absolute;
    box-sizing: border-box;
    border: 1px solid rgba(0, 0, 0, 0.25);
    border-radius: 1px;
    opacity: 0.92;
}

.cp-chip.sel {
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
    color: var(--ink-1);
}

.cp-chip.done {
    opacity: 0.45;
}

/* 选择模式里清单上高亮的那一块 */
.cp-chip.tray {
    border-color: #a8c97a;
    box-shadow: 0 0 0 2px rgba(168, 201, 122, 0.45);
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
    grid-column: 1 / -1;
    margin-top: 0.6vw;
    font-size: 11px;
    font-size: 1.05vw;
    color: var(--ink-3);
    line-height: 1.5;
}

.cp-note b {
    color: var(--ink-1);
    font-weight: 400;
}

/* 完成 */
.cp-over {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.62);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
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

/* 临时提示 */
.cp-msg {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 3.6vw;
    text-align: center;
    font-size: 12px;
    font-size: 1.15vw;
    color: #e0605a;
}
</style>
