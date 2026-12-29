<template>
    <section class="snlayer">
        <div class="sn-head">
            <span class="sn-title">贪吃蛇</span>
            <span class="sn-info">
                得分 <b>{{ score }}</b> · 长度 <b>{{ snake.length }}</b> · 最佳 <b>{{ best }}</b>
            </span>
        </div>

        <canvas class="sn-board" ref="board"></canvas>

        <div class="sn-side">
            <div class="sn-keys">
                <div><b>方向键</b> 转向</div>
                <div><b>长按 OK</b> 暂停</div>
                <div><b>OK</b> 开始 / 重来</div>
                <div><b>返回</b> 退出</div>
            </div>
            <div class="sn-tip">撞墙或咬到自己就结束</div>
        </div>

        <div v-if="over" class="sn-over">
            <div class="sn-over-title">游戏结束</div>
            <div class="sn-over-sub">得分 {{ score }}<span v-if="newRecord"> · 新纪录</span></div>
            <div class="sn-over-hint">按 OK 再来一局</div>
        </div>
        <div v-else-if="paused" class="sn-over">
            <div class="sn-over-title">已暂停</div>
            <div class="sn-over-hint">长按 OK 继续</div>
        </div>
        <div v-else-if="!started" class="sn-over">
            <div class="sn-over-title">贪吃蛇</div>
            <div class="sn-over-hint">按 OK 开始</div>
        </div>

        <div class="sn-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 贪吃蛇：20×15 的场地，方向键转向。
 *
 * 遥控器：方向键转向、长按 OK 暂停、OK 开始/重来、返回退出。
 * 最高分存服务器：GET/POST /api/save/snake（不用 localStorage）。
 */
const APP_KEY = 'snake';
const COLS = 20;
const ROWS = 15;
const CELL = 22;
const BOARD_W = COLS * CELL;
const BOARD_H = ROWS * CELL;

const DIRS = {
    UP: { x: 0, y: -1 },
    DOWN: { x: 0, y: 1 },
    LEFT: { x: -1, y: 0 },
    RIGHT: { x: 1, y: 0 }
};

export default {
    name: 'SnakeApp',
    data() {
        return {
            snake: [],            // [{x,y}] 头在第一个
            dir: DIRS.RIGHT,
            queue: [],            // 待生效的转向，最多两个
            food: { x: 0, y: 0 },
            score: 0,
            best: 0,
            started: false,
            over: false,
            paused: false,
            newRecord: false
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
            if (!this.started) {
                return '方向键转向 · OK 开始 · 返回退出';
            }
            return '方向键转向 · 长按 OK 暂停 · 返回退出';
        }
    },
    created() {
        this._timer = null;
    },
    mounted() {
        const dpr = window.devicePixelRatio || 1;
        const board = this.$refs.board;
        if (board) {
            board.width = BOARD_W * dpr;
            board.height = BOARD_H * dpr;
            this.ctx = board.getContext('2d');
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        this.loadBest();
        this.reset();
    },
    beforeDestroy() {
        this.stopTimer();
    },
    methods: {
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
        reset() {
            this.stopTimer();
            const cx = Math.floor(COLS / 2);
            const cy = Math.floor(ROWS / 2);
            this.snake = [
                { x: cx, y: cy },
                { x: cx - 1, y: cy },
                { x: cx - 2, y: cy }
            ];
            this.dir = DIRS.RIGHT;
            this.queue = [];
            this.score = 0;
            this.started = false;
            this.over = false;
            this.paused = false;
            this.newRecord = false;
            this.placeFood();
            this.draw();
        },
        placeFood() {
            let x = 0;
            let y = 0;
            let guard = 0;
            do {
                x = Math.floor(Math.random() * COLS);
                y = Math.floor(Math.random() * ROWS);
                guard++;
            } while (guard < 500 && this.onSnake(x, y));
            this.food = { x: x, y: y };
        },
        onSnake(x, y) {
            for (let i = 0; i < this.snake.length; i++) {
                if (this.snake[i].x === x && this.snake[i].y === y) {
                    return true;
                }
            }
            return false;
        },
        startGame() {
            this.started = true;
            this.startTimer();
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
        /* 每次 tick 现算速度：分数涨了就跟着变慢一点，但不能在 step() 里重建
           定时链，否则会多出一条链同时跑，吃一个果子速度就翻倍。 */
        speed() {
            return Math.max(110, 220 - this.score);
        },
        startTimer() {
            this.stopTimer();
            const tick = () => {
                if (!this.started || this.over || this.paused) {
                    return;
                }
                this.step();
                if (this.over || this.paused) {
                    return;
                }
                this._timer = setTimeout(tick, this.speed());
            };
            this._timer = setTimeout(tick, this.speed());
        },
        stopTimer() {
            if (this._timer) {
                clearTimeout(this._timer);
                this._timer = null;
            }
        },
        step() {
            if (this.queue.length) {
                this.dir = this.queue.shift();
            }
            const head = this.snake[0];
            const nx = head.x + this.dir.x;
            const ny = head.y + this.dir.y;
            if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) {
                this.gameOver();
                return;
            }
            /* 尾巴这一步会让开，所以撞尾巴不算死 */
            const tail = this.snake[this.snake.length - 1];
            const eating = (nx === this.food.x && ny === this.food.y);
            const tailMoves = !eating;
            for (let i = 0; i < this.snake.length - (tailMoves ? 1 : 0); i++) {
                if (this.snake[i].x === nx && this.snake[i].y === ny) {
                    this.gameOver();
                    return;
                }
            }
            this.snake.unshift({ x: nx, y: ny });
            if (eating) {
                this.score += 1;
                this.placeFood();
            } else {
                this.snake.pop();
            }
            this.draw();
        },
        /* ---------- 画 ---------- */
        draw() {
            const ctx = this.ctx;
            if (!ctx) {
                return;
            }
            ctx.clearRect(0, 0, BOARD_W, BOARD_H);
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
            ctx.strokeStyle = 'rgba(255,255,255,0.16)';
            ctx.strokeRect(0.5, 0.5, BOARD_W - 1, BOARD_H - 1);
            /* 果子 */
            if (this.started) {
                ctx.fillStyle = '#e2954a';
                ctx.beginPath();
                ctx.arc((this.food.x + 0.5) * CELL, (this.food.y + 0.5) * CELL, CELL * 0.32, 0, Math.PI * 2);
                ctx.fill();
            }
            /* 蛇 */
            for (let i = this.snake.length - 1; i >= 0; i--) {
                const s = this.snake[i];
                const head = i === 0;
                ctx.fillStyle = head ? '#3987e5' : 'rgba(57,135,229,0.55)';
                ctx.fillRect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, CELL - 2);
                if (head) {
                    ctx.fillStyle = 'rgba(255,255,255,0.35)';
                    ctx.fillRect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, 3);
                }
            }
        },
        /* ---------- 按键 ---------- */
        turn(name) {
            const d = DIRS[name];
            if (!d) {
                return;
            }
            const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
            if (d.x === -last.x && d.y === -last.y) {
                return;                 // 不能直接掉头
            }
            if (d.x === last.x && d.y === last.y) {
                return;                 // 同方向不用记
            }
            if (this.queue.length < 2) {
                this.queue.push(d);
            }
        },
        handleKey(name) {
            if (this.over) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.reset();
                    this.startGame();
                }
                return true;
            }
            if (!this.started) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.startGame();
                    return true;
                }
                this.turn(name);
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
            if (name === 'UP' || name === 'DOWN' || name === 'LEFT' || name === 'RIGHT') {
                this.turn(name);
                return true;
            }
            return true;
        },
        handleBack() {
            this.stopTimer();
            return false;
        },
        isPlaying() {
            return this.started && !this.over && !this.paused;
        }
    }
};
</script>

<style scoped>
/* ---------- 贪吃蛇 ----------
 *
 * 20×15 的场地（canvas 画的），右边只有按键说明。
 */
.snlayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.sn-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 9.8vh;
    padding: 1.4vh 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.sn-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.sn-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.sn-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

/* 场地：440×330 CSS 像素。
   盘面按 vh 定尺寸（电视是 16:9，vh 和 vw 一样；窗口比 16:9 宽的时候盘面会缩，不会掉到屏幕下面） */
.sn-board {
    position: absolute;
    top: 16vh;
    left: 8vw;
    width: 81.33vh;
    height: 61vh;
}

.sn-side {
    position: absolute;
    top: 9vw;
    left: calc(8vw + 83vh);
    width: 26vw;
}

.sn-keys {
    font-size: 12px;
    font-size: 1.2vw;
    line-height: 2;
    color: var(--ink-2);
}

.sn-keys b {
    display: inline-block;
    min-width: 6vw;
    margin-right: 0.6vw;
    font-weight: 400;
    color: var(--ink-1);
}

.sn-tip {
    margin-top: 2vw;
    font-size: 11px;
    font-size: 1.15vw;
    color: var(--ink-3);
}

.sn-over {
    position: absolute;
    top: 22vw;
    left: 0;
    right: 0;
    text-align: center;
}

.sn-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.sn-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.sn-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

.sn-hint {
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
