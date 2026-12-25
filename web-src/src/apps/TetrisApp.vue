<template>
    <section class="trlayer">
        <div class="tr-head">
            <span class="tr-title">俄罗斯方块</span>
            <span class="tr-info">
                分数 <b>{{ score }}</b> · 行 <b>{{ lines }}</b> · 等级 <b>{{ level }}</b> · 最佳 <b>{{ best }}</b>
            </span>
        </div>

        <canvas class="tr-board" ref="board"></canvas>

        <div class="tr-side">
            <div class="tr-next-label">下一个</div>
            <canvas class="tr-next" ref="next"></canvas>
            <div class="tr-keys">
                <div><b>左右</b> 移动</div>
                <div><b>上</b> 旋转</div>
                <div><b>下</b> 软降</div>
                <div><b>OK</b> 硬降</div>
                <div><b>长按 OK</b> 暂停</div>
            </div>
        </div>

        <div v-if="over" class="tr-over">
            <div class="tr-over-title">游戏结束</div>
            <div class="tr-over-sub">分数 {{ score }} · {{ lines }} 行<span v-if="newRecord"> · 新纪录</span></div>
            <div class="tr-over-hint">按 OK 再来一局</div>
        </div>
        <div v-else-if="paused" class="tr-over">
            <div class="tr-over-title">已暂停</div>
            <div class="tr-over-hint">长按 OK 继续</div>
        </div>

        <div class="tr-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 俄罗斯方块：10×20 的场地，方向键操作。
 *
 * 遥控器：左右移动、上旋转、下软降、OK 硬降、长按 OK 暂停、返回退出。
 * 最高分存服务器：GET/POST /api/save/tetris（不用 localStorage）。
 */
const APP_KEY = 'tetris';
const COLS = 10;
const ROWS = 20;
const CELL = 21;               // 一格的边长（CSS 像素）
const BOARD_W = COLS * CELL;
const BOARD_H = ROWS * CELL;
const NEXT_CELL = 16;

const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
const COLORS = {
    I: '#4ec9e8', O: '#f0c33c', T: '#b07de0', S: '#57c26a',
    Z: '#e0605f', J: '#5a7ce0', L: '#e2954a'
};

/* 每个方块四个朝向的格子坐标（4×4 框里） */
const SHAPES = {
    I: [
        [[0, 1], [1, 1], [2, 1], [3, 1]],
        [[2, 0], [2, 1], [2, 2], [2, 3]],
        [[0, 2], [1, 2], [2, 2], [3, 2]],
        [[1, 0], [1, 1], [1, 2], [1, 3]]
    ],
    O: [
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [2, 1]]
    ],
    T: [
        [[1, 0], [0, 1], [1, 1], [2, 1]],
        [[1, 0], [1, 1], [2, 1], [1, 2]],
        [[0, 1], [1, 1], [2, 1], [1, 2]],
        [[1, 0], [0, 1], [1, 1], [1, 2]]
    ],
    S: [
        [[1, 0], [2, 0], [0, 1], [1, 1]],
        [[1, 0], [1, 1], [2, 1], [2, 2]],
        [[0, 1], [1, 1], [1, 2], [2, 2]],
        [[0, 0], [1, 0], [1, 1], [0, 1]]
    ],
    Z: [
        [[0, 0], [1, 0], [1, 1], [2, 1]],
        [[2, 0], [1, 1], [2, 1], [1, 2]],
        [[0, 1], [1, 1], [1, 2], [2, 2]],
        [[1, 0], [0, 1], [1, 1], [0, 2]]
    ],
    J: [
        [[0, 0], [0, 1], [1, 1], [2, 1]],
        [[1, 0], [2, 0], [1, 1], [1, 2]],
        [[0, 1], [1, 1], [2, 1], [2, 2]],
        [[1, 0], [1, 1], [0, 2], [1, 2]]
    ],
    L: [
        [[2, 0], [0, 1], [1, 1], [2, 1]],
        [[1, 0], [1, 1], [1, 2], [2, 2]],
        [[0, 1], [1, 1], [2, 1], [0, 2]],
        [[0, 0], [1, 0], [1, 1], [1, 2]]
    ]
};

/* 旋转时踢墙：依次试这几个偏移 */
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1]];

function randomType() {
    return TYPES[Math.floor(Math.random() * TYPES.length)];
}

export default {
    name: 'TetrisApp',
    data() {
        return {
            board: [],
            cur: null,          // { type, rot, x, y }
            next: '',
            score: 0,
            lines: 0,
            level: 1,
            over: false,
            paused: false,
            newRecord: false,
            best: 0
        };
    },
    computed: {
        hint() {
            if (this.over) {
                return 'OK 再来一局 · 返回退出';
            }
            if (this.paused) {
                return '长按 OK 继续 · 返回退出';
            }
            return '左右移动 · 上旋转 · 下软降 · OK 硬降 · 返回退出';
        }
    },
    created() {
        this._timer = null;
    },
    mounted() {
        this.setupCanvas();
        this.loadBest();
        this.newGame();
    },
    beforeDestroy() {
        this.stopTimer();
    },
    methods: {
        setupCanvas() {
            const dpr = window.devicePixelRatio || 1;
            const board = this.$refs.board;
            const next = this.$refs.next;
            if (board) {
                board.width = BOARD_W * dpr;
                board.height = BOARD_H * dpr;
                this.ctx = board.getContext('2d');
                this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
            if (next) {
                next.width = 4 * NEXT_CELL * dpr;
                next.height = 4 * NEXT_CELL * dpr;
                this.nctx = next.getContext('2d');
                this.nctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        },
        loadBest() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/save/' + APP_KEY)
                .then((r) => r.json())
                .then((d) => {
                    if (d && typeof d.best === 'number') {
                        this.best = d.best;
                    }
                })
                .catch(() => { /* 取不到就当没记录 */ });
        },
        saveBest(v) {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/save/' + APP_KEY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ best: v })
            }).catch(() => { /* 存不上就只留本次会话里的记录 */ });
        },
        /* ---------- 局面 ---------- */
        cellsOf(p) {
            return SHAPES[p.type][p.rot];
        },
        newBoard() {
            const b = [];
            for (let r = 0; r < ROWS; r++) {
                b.push(new Array(COLS).fill(''));
            }
            return b;
        },
        newGame() {
            this.stopTimer();
            this.board = this.newBoard();
            this.score = 0;
            this.lines = 0;
            this.level = 1;
            this.over = false;
            this.paused = false;
            this.newRecord = false;
            this.next = randomType();
            this.spawn();
            this.startTimer();
            this.draw();
        },
        spawn() {
            const type = this.next;
            this.next = randomType();
            this.cur = { type: type, rot: 0, x: 3, y: 0 };
            if (this.hit(this.cellsOf(this.cur), this.cur.x, this.cur.y)) {
                this.gameOver();
            }
        },
        hit(cells, px, py) {
            for (let i = 0; i < cells.length; i++) {
                const x = cells[i][0] + px;
                const y = cells[i][1] + py;
                if (x < 0 || x >= COLS || y >= ROWS) {
                    return true;
                }
                if (y >= 0 && this.board[y][x]) {
                    return true;
                }
            }
            return false;
        },
        move(dx, dy) {
            if (this.over || this.paused) {
                return false;
            }
            const c = this.cellsOf(this.cur);
            if (this.hit(c, this.cur.x + dx, this.cur.y + dy)) {
                return false;
            }
            this.cur.x += dx;
            this.cur.y += dy;
            return true;
        },
        rotate() {
            if (this.over || this.paused || this.cur.type === 'O') {
                return;
            }
            const rot = (this.cur.rot + 1) % 4;
            const cells = SHAPES[this.cur.type][rot];
            for (let i = 0; i < KICKS.length; i++) {
                const dx = KICKS[i][0];
                const dy = KICKS[i][1];
                if (!this.hit(cells, this.cur.x + dx, this.cur.y + dy)) {
                    this.cur.rot = rot;
                    this.cur.x += dx;
                    this.cur.y += dy;
                    this.draw();
                    return;
                }
            }
        },
        hardDrop() {
            if (this.over || this.paused) {
                return;
            }
            let n = 0;
            while (this.move(0, 1)) {
                n++;
            }
            this.score += n;
            this.lock();
        },
        lock() {
            const cells = this.cellsOf(this.cur);
            let top = false;
            for (let i = 0; i < cells.length; i++) {
                const x = cells[i][0] + this.cur.x;
                const y = cells[i][1] + this.cur.y;
                if (y < 0) {
                    top = true;
                    continue;
                }
                this.board[y][x] = this.cur.type;
            }
            if (top) {
                this.gameOver();
                return;
            }
            this.clearLines();
            this.spawn();
            this.draw();
        },
        clearLines() {
            let cleared = 0;
            for (let r = ROWS - 1; r >= 0; r--) {
                let full = true;
                for (let c = 0; c < COLS; c++) {
                    if (!this.board[r][c]) {
                        full = false;
                        break;
                    }
                }
                if (!full) {
                    continue;
                }
                this.board.splice(r, 1);
                this.board.unshift(new Array(COLS).fill(''));
                cleared++;
                r++;
            }
            if (cleared) {
                const pts = [0, 100, 300, 500, 800][cleared] || 0;
                this.score += pts * this.level;
                this.lines += cleared;
                this.level = Math.floor(this.lines / 10) + 1;
                this.startTimer();
            }
        },
        gameOver() {
            this.over = true;
            this.stopTimer();
            if (this.score > this.best) {
                this.best = this.score;
                this.newRecord = true;
                this.saveBest(this.score);
            }
            this.draw();
        },
        /* ---------- 计时 ---------- */
        startTimer() {
            this.stopTimer();
            const speed = Math.max(120, 800 - (this.level - 1) * 70);
            const tick = () => {
                if (this.over || this.paused) {
                    return;
                }
                if (!this.move(0, 1)) {
                    this.lock();
                } else {
                    this.draw();
                }
                this._timer = setTimeout(tick, speed);
            };
            this._timer = setTimeout(tick, speed);
        },
        stopTimer() {
            if (this._timer) {
                clearTimeout(this._timer);
                this._timer = null;
            }
        },
        /* ---------- 画 ---------- */
        draw() {
            const ctx = this.ctx;
            if (!ctx) {
                return;
            }
            ctx.clearRect(0, 0, BOARD_W, BOARD_H);
            /* 网格 */
            ctx.strokeStyle = 'rgba(255,255,255,0.07)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let c = 1; c < COLS; c++) {
                ctx.moveTo(c * CELL + 0.5, 0);
                ctx.lineTo(c * CELL + 0.5, BOARD_H);
            }
            for (let r = 1; r < ROWS; r++) {
                ctx.moveTo(0, r * CELL + 0.5);
                ctx.lineTo(BOARD_W, r * CELL + 0.5);
            }
            ctx.stroke();
            /* 框 */
            ctx.strokeStyle = 'rgba(255,255,255,0.16)';
            ctx.strokeRect(0.5, 0.5, BOARD_W - 1, BOARD_H - 1);
            /* 已落定的方块 */
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    const t = this.board[r][c];
                    if (t) {
                        this.fillCell(ctx, c, r, COLORS[t], CELL);
                    }
                }
            }
            /* 正在掉的 */
            if (this.cur && !this.over) {
                const cells = this.cellsOf(this.cur);
                for (let i = 0; i < cells.length; i++) {
                    const x = cells[i][0] + this.cur.x;
                    const y = cells[i][1] + this.cur.y;
                    if (y < 0) {
                        continue;
                    }
                    this.fillCell(ctx, x, y, COLORS[this.cur.type], CELL);
                }
            }
            this.drawNext();
        },
        fillCell(ctx, x, y, color, size) {
            ctx.fillStyle = color;
            ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(x * size + 1, y * size + 1, size - 2, 2);
        },
        drawNext() {
            const ctx = this.nctx;
            if (!ctx || !this.next) {
                return;
            }
            ctx.clearRect(0, 0, 4 * NEXT_CELL, 4 * NEXT_CELL);
            const cells = SHAPES[this.next][0];
            for (let i = 0; i < cells.length; i++) {
                this.fillCell(ctx, cells[i][0], cells[i][1], COLORS[this.next], NEXT_CELL);
            }
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.over) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newGame();
                }
                return true;
            }
            if (name === 'PLAY_PAUSE' || name === 'LONG_CENTER') {
                this.paused = !this.paused;
                if (!this.paused) {
                    this.startTimer();
                }
                return true;
            }
            if (this.paused) {
                return true;
            }
            if (name === 'LEFT') {
                if (this.move(-1, 0)) { this.draw(); }
                return true;
            }
            if (name === 'RIGHT') {
                if (this.move(1, 0)) { this.draw(); }
                return true;
            }
            if (name === 'DOWN') {
                if (this.move(0, 1)) {
                    this.score += 1;
                    this.draw();
                }
                return true;
            }
            if (name === 'UP') {
                this.rotate();
                return true;
            }
            if (name === 'CENTER') {
                this.hardDrop();
                return true;
            }
            return true;
        },
        handleBack() {
            this.stopTimer();
            return false;
        },
        isPlaying() {
            return !this.over && !this.paused;
        }
    }
};
</script>

<style scoped>
/* ---------- 俄罗斯方块 ----------
 *
 * 左边 10×20 的场地（canvas 画的），右边信息栏：下一个方块 + 按键说明。
 */
.trlayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.tr-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 9.8vh;
    padding: 1.4vh 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.tr-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.tr-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.tr-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

/* 场地：210×420 CSS 像素。
   盘面按 vh 定尺寸（电视是 16:9，vh 和 vw 一样；窗口比 16:9 宽的时候盘面会缩，不会掉到屏幕下面） */
.tr-board {
    position: absolute;
    top: 11.5vh;
    left: 8vw;
    width: 39vh;
    height: 78vh;
}

.tr-side {
    position: absolute;
    top: 7vw;
    left: calc(8vw + 41vh);
    width: 24vw;
}

.tr-next-label {
    font-size: 11px;
    font-size: 1.15vw;
    letter-spacing: 0.2em;
    color: var(--ink-3);
}

.tr-next {
    display: block;
    margin-top: 0.6vw;
    width: 6.7vw;
    height: 6.7vw;
}

.tr-keys {
    margin-top: 2.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    line-height: 2;
    color: var(--ink-2);
}

.tr-keys b {
    display: inline-block;
    min-width: 5vw;
    margin-right: 0.6vw;
    font-weight: 400;
    color: var(--ink-1);
}

/* 结束 / 暂停 */
.tr-over {
    position: absolute;
    top: 22vw;
    left: 0;
    right: 0;
    text-align: center;
}

.tr-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.tr-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.tr-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

.tr-hint {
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
