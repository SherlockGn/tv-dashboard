<template>
    <section class="cplayer">
        <div class="cp-head">
            <span class="cp-title">日历拼图</span>
            <span class="cp-open">今天只留三格空着：<b>{{ openNames }}</b></span>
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
                    <!-- 拼图块：在棋盘上的才画出来 -->
                    <div v-for="(b, i) in blocks" v-show="b.show" :key="'b' + i" class="cp-piece"
                         :class="{ held: focus === 'board' && i === cur }" :style="blockStyle(b)">
                        <span v-for="(px, j) in b.pix" :key="j" class="cp-bcell" :class="{ err: px.err }"
                              :style="{ left: px.left, top: px.top, width: cell + 'px', height: cell + 'px', background: b.color }"></span>
                    </div>
                </div>
            </div>

            <!-- 等待区：每个形状一个格子 -->
            <div class="cp-tray">
                <div class="cp-tray-title">等待区</div>
                <div class="cp-tray-list">
                    <div v-for="(p, i) in pieces" :key="p.id" class="cp-chip"
                         :class="{ tray: i === cur, done: used[i] }">
                        <span class="cp-mini-box">
                            <span class="cp-mini" :style="miniStyle(i)">
                                <span v-for="(c, j) in miniCells(i)" :key="j" class="cp-mcell"
                                      :style="{ left: c[0] * miniPx(i) + 'px', top: c[1] * miniPx(i) + 'px',
                                                width: miniPx(i) + 'px', height: miniPx(i) + 'px', background: p.color }"></span>
                            </span>
                        </span>
                        <span class="cp-chip-name">{{ p.name }}</span>
                        <span class="cp-chip-state">{{ used[i] ? '盘上' : '待放' }}</span>
                    </div>
                </div>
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
 * 遥控器：只有方向键 + OK + 返回，不用长按。
 *   等待区（右侧 10 格，每个形状一格）：↑↓ 选格子，← 旋转，→ 翻转，OK 移入 / 收回
 *   棋盘上（光标跟着块）：方向键移动，OK 放好（光标回等待区）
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
            used: [],            // 每块是否在棋盘上
            cur: 0,              // 光标在等待区的第几格 / 手里拿着第几块
            focus: 'tray',       // tray = 光标在等待区；board = 光标在棋盘上移块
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
            const ok = window.__tvHost ? 'OK' : '回车';
            if (this.done) {
                return ok + ' 再玩一次 · 返回退出';
            }
            if (this.focus === 'board') {
                const b = this.blocks[this.cur];
                if (b && Object.keys(this.overlapSet(b, this.cur)).length) {
                    return '红格重叠了 · 方向键挪开 · ' + ok + ' 放好';
                }
                return '方向键移动 · ' + ok + ' 放好';
            }
            if (this.used[this.cur]) {
                return '↑↓ 选块 · ← 旋转 · → 翻转 · ' + ok + ' 收回';
            }
            return '↑↓ 选块 · ← 旋转 · → 翻转 · ' + ok + ' 移入';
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
            this.cur = 0;
            this.focus = 'tray';
            this.msg = '';
            this.done = false;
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
        /* 这块占的格子有没有出界（不在棋盘的可放格里） */
        inBoard(b) {
            const set = this.boardSet();
            const occ = this.occupied(b);
            for (let i = 0; i < occ.length; i++) {
                if (!set[occ[i][0] + ',' + occ[i][1]]) {
                    return false;
                }
            }
            return true;
        },
        /* 这块和别的在棋盘上的块相交的格子（key → true） */
        overlapSet(b, idx) {
            const others = {};
            this.blocks.forEach((o, i) => {
                if (i === idx || !this.used[i]) {
                    return; // 还在等待区的块不占地方
                }
                this.occupied(o).forEach((c) => {
                    others[c[0] + ',' + c[1]] = true;
                });
            });
            const out = {};
            this.occupied(b).forEach((c) => {
                const k = c[0] + ',' + c[1];
                if (others[k]) {
                    out[k] = true;
                }
            });
            return out;
        },
        /* 这块能不能“放好”：不出界、也不和别的块相交。
         * 移动的时候允许相交（红格提示），这样块能穿过别的块挪过去。 */
        pieceValid(b, idx) {
            return this.inBoard(b) && Object.keys(this.overlapSet(b, idx)).length === 0;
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
                /* 在棋盘上的才画在盘上，还在等待区的只在右边自己的格子里显示 */
                b.show = !!this.used[i];
                /* 每块的格子在棋盘上的像素位置（相对棋盘原点） */
                const cells = this.shapeOf(b);
                const xs = cells.map((c) => c[0]);
                const ys = cells.map((c) => c[1]);
                const minX = b.x + Math.min.apply(null, xs);
                const minY = b.y + Math.min.apply(null, ys);
                /* 和别的块相交的格子标成错误（红格） */
                const errs = this.used[i] ? this.overlapSet(b, i) : {};
                b.pix = cells.map((c) => ({
                    left: (b.x + c[0] - minX) * this.cell + 'px',
                    top: (b.y + c[1] - minY) * this.cell + 'px',
                    err: !!errs[(b.x + c[0]) + ',' + (b.y + c[1])]
                }));
                b.left = minX * this.cell;
                b.top = minY * this.cell;
            });
            // 完成判定：三格留空，其余全部盖住（只算在棋盘上的块）
            const covered = {};
            this.blocks.forEach((b, i) => {
                if (!this.used[i]) {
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
        /* 缩略图一格多少像素：整个缩略图不超过约 3vw 见方 */
        miniPx(idx) {
            const cells = this.miniCells(idx);
            const rows = Math.max.apply(null, cells.map((c) => c[1])) + 1;
            const cols = Math.max.apply(null, cells.map((c) => c[0])) + 1;
            const box = Math.max(8, Math.round((window.innerWidth || 960) * 0.03));
            return Math.max(3, Math.min(this.mini, Math.floor(box / Math.max(rows, cols))));
        },
        blockStyle(b) {
            return {
                left: b.left + 'px',
                top: b.top + 'px'
            };
        },
        /* ---------- 按键 ----------
         * 只用方向键 + OK（长按 OK 和普通 OK 一样，不触发别的动作）：
         *   光标在等待区（右侧 10 格，每个形状一格）：
         *     ↑↓ 选格子 · ← 旋转 · → 翻转 · OK 移入（待放的→棋盘）/ 收回（盘上的→等待区）
         *   光标在棋盘上（刚移入的块，方向键直接移动它）：
         *     方向键移动 · OK 放好（光标回到等待区）
         */
        handleKey(name) {
            if (name === 'LONG_CENTER') {
                name = 'CENTER';        // 这个 app 不用长按
            }
            if (this.done) {
                if (name === 'CENTER') {
                    this.newPuzzle();
                }
                return true;
            }
            if (this.focus === 'board') {
                if (name === 'LEFT' || name === 'RIGHT' || name === 'UP' || name === 'DOWN') {
                    this.moveHeld(name);
                } else if (name === 'CENTER') {
                    this.putDown();
                }
                return true;
            }
            /* 等待区 */
            const n = this.blocks.length;
            if (name === 'UP') {
                this.cur = (this.cur + n - 1) % n;
                this.refresh();
            } else if (name === 'DOWN') {
                this.cur = (this.cur + 1) % n;
                this.refresh();
            } else if (name === 'LEFT') {
                this.transformFocused('rot');
            } else if (name === 'RIGHT') {
                this.transformFocused('flip');
            } else if (name === 'CENTER') {
                this.trayOk();
            }
            return true;
        },
        /* 移动棋盘上的这块：允许和别的块相交（相交的格子标红），但不能移出棋盘 */
        moveHeld(name) {
            const b = this.blocks[this.cur];
            const dx = name === 'LEFT' ? -1 : name === 'RIGHT' ? 1 : 0;
            const dy = name === 'UP' ? -1 : name === 'DOWN' ? 1 : 0;
            const ox = b.x;
            const oy = b.y;
            b.x += dx;
            b.y += dy;
            if (!this.inBoard(b)) {
                b.x = ox;
                b.y = oy;
            }
            this.refresh();
        },
        /* 等待区里 ← 旋转 / → 翻转。
         * 在棋盘上的块也原地转：转出界了就近挪回棋盘里，挪不回去就还原；
         * 只是和别的块相交的话保留，红格提示。 */
        transformFocused(kind) {
            const b = this.blocks[this.cur];
            const onBoard = !!this.used[this.cur];
            const oldRot = b.rot;
            const oldFlip = b.flip;
            const oldX = b.x;
            const oldY = b.y;
            if (kind === 'rot') {
                b.rot = (b.rot + 1) % 4;
            } else {
                b.flip = !b.flip;
            }
            if (onBoard && !this.inBoard(b) && !this.fitPiece(this.cur)) {
                b.rot = oldRot;
                b.flip = oldFlip;
                b.x = oldX;
                b.y = oldY;
                this.flash('这里转不开');
            }
            this.refresh();
        },
        /* 等待区里按 OK：待放的移入棋盘；盘上的收回等待区 */
        trayOk() {
            const i = this.cur;
            if (this.used[i]) {
                this.used = this.used.map((u, k) => (k === i ? false : u));
                this.refresh();
                return;
            }
            if (!this.fitPiece(i)) {
                this.flash('棋盘上没地方放');
                return;
            }
            this.used = this.used.map((u, k) => (k === i ? true : u));
            this.focus = 'board';
            this.refresh();
        },
        /* 棋盘上按 OK：放好，光标回到等待区（自动停在下一块还在等待区的块上）。
         * 有红格（和别的块相交）时不让放好，先挪开。 */
        putDown() {
            const i = this.cur;
            if (!this.pieceValid(this.blocks[i], i)) {
                this.flash('红格重叠了，挪开再放好');
                return;
            }
            let next = i;
            for (let k = 1; k <= this.blocks.length; k++) {
                const j = (i + k) % this.blocks.length;
                if (!this.used[j]) {
                    next = j;
                    break;
                }
            }
            this.cur = next;
            this.focus = 'tray';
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

/* 今天留空哪三格 */
.cp-open {
    margin-left: 1.4vw;
    font-size: 11px;
    font-size: 1.05vw;
    color: var(--ink-3);
}

.cp-open b {
    color: var(--ink-1);
    font-weight: 400;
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

/* 和别的块相交的格子：整格蒙一层红，再描红边 */
.cp-piece .cp-bcell.err {
    opacity: 1;
    box-shadow: inset 0 0 0 100px rgba(224, 96, 90, 0.6), 0 0 0 2px #e0605a;
}

/* 右侧等待区：一列 10 格，每个形状一格 */
.cp-tray {
    flex: 0 0 21vw;
    width: 21vw;
    height: 100%;
    display: flex;
    flex-direction: column;
}

.cp-tray-title {
    flex: none;
    margin-bottom: 0.4vw;
    font-size: 11px;
    font-size: 1.02vw;
    letter-spacing: 0.2em;
    color: var(--ink-3);
}

.cp-tray-list {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-rows: repeat(10, 1fr);
    gap: 0.35vw;
}

.cp-chip {
    display: flex;
    align-items: center;
    min-height: 0;
    padding: 0 0.8vw;
    box-sizing: border-box;
    border: 1px solid var(--hairline);
    border-radius: 0.5vw;
    background: rgba(255, 255, 255, 0.05);
    color: var(--ink-3);
}

.cp-mini-box {
    flex: 0 0 4.4vw;
    display: flex;
    align-items: center;
    justify-content: center;
}

.cp-mini {
    position: relative;
    display: block;
}

.cp-mcell {
    position: absolute;
    box-sizing: border-box;
    border: 1px solid rgba(0, 0, 0, 0.25);
    border-radius: 1px;
    opacity: 0.92;
}

.cp-chip-name {
    margin-left: 0.4vw;
    font-size: 12px;
    font-size: 1.15vw;
}

.cp-chip-state {
    margin-left: auto;
    font-size: 10px;
    font-size: 0.95vw;
    color: var(--ink-3);
}

/* 在棋盘上的块：格子里暗一点 */
.cp-chip.done {
    opacity: 0.55;
}

/* 光标所在的那一格 */
.cp-chip.tray {
    opacity: 1;
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
    box-shadow: 0 0 0 2px rgba(57, 135, 229, 0.35);
    color: var(--ink-1);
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
