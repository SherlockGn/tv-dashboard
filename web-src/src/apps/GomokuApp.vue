<template>
    <section class="gmlayer">
        <div class="gm-head">
            <span class="gm-title">五子棋</span>
            <span v-if="mode === 'play'" class="gm-info">
                你执<b>{{ color === 'black' ? '黑' : '白' }}</b> · 第 <b>{{ moves.length + 1 }}</b> 手
                <span v-if="thinking" class="gm-think"> · 电脑思考中…</span>
            </span>
        </div>

        <!-- 选先后手 -->
        <div v-if="mode === 'menu'" class="gm-menu">
            <div class="gm-opt" :class="{ sel: selIdx === 0 }">
                <div class="gm-opt-name">执黑 · 先手</div>
                <div class="gm-opt-sub">你先下，电脑执白</div>
            </div>
            <div class="gm-opt" :class="{ sel: selIdx === 1 }">
                <div class="gm-opt-name">执白 · 后手</div>
                <div class="gm-opt-sub">电脑执黑先下</div>
            </div>
        </div>

        <!-- 棋盘 15×15 -->
        <div v-else class="gm-board">
            <div v-for="(c, i) in cells" :key="i" class="gm-cell" :class="{ cur: c.cur }"
                 @click="onCellClick(i)">
                <span v-if="c.v" class="gm-stone" :class="[c.v === 1 ? 'black' : 'white', { last: c.last }]"></span>
            </div>
        </div>

        <div v-if="winner" class="gm-over">
            <div class="gm-over-title">{{ overTitle }}</div>
            <div class="gm-over-sub">共 <b>{{ moves.length }}</b> 手</div>
            <div class="gm-over-hint">按 OK 再来一局 · 返回退出</div>
        </div>

        <div class="gm-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 五子棋：自由规则（无禁手），15×15，五连或以上即胜。
 *
 * 电脑走 Rapfi 引擎，接口是无状态的：POST /api/gomoku/move，
 * 每次把整盘棋（按落子顺序）发过去，服务器不记棋局。
 *
 * 遥控器：方向键移光标、OK 落子、返回退出。
 */
const SIZE = 15;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const API = '/api/gomoku/move';
const THINK_MS = 1000;

export default {
    name: 'GomokuApp',
    data() {
        return {
            size: SIZE,
            mode: 'menu',        // menu | play
            selIdx: 0,           // 0 = 执黑先手, 1 = 执白后手
            color: 'black',      // 玩家执的颜色
            moves: [],           // [[x, y], ...] 按落子顺序，第 0 手是黑
            cx: 7,
            cy: 7,
            thinking: false,
            errText: '',
            winner: '',          // '' | 'black' | 'white' | 'draw'
            seq: 0               // 请求代号：退出/重开时 +1，旧回复作废
        };
    },
    computed: {
        cells() {
            const grid = [];
            for (let i = 0; i < SIZE * SIZE; i++) {
                grid.push(0);
            }
            const n = this.moves.length;
            for (let i = 0; i < n; i++) {
                const m = this.moves[i];
                grid[m[1] * SIZE + m[0]] = i % 2 === 0 ? 1 : 2;
            }
            const last = n ? this.moves[n - 1] : null;
            const canCursor = this.mode === 'play' && !this.winner && !this.thinking && !this.errText;
            const out = [];
            for (let y = 0; y < SIZE; y++) {
                for (let x = 0; x < SIZE; x++) {
                    out.push({
                        v: grid[y * SIZE + x],
                        cur: canCursor && x === this.cx && y === this.cy,
                        last: !!last && last[0] === x && last[1] === y
                    });
                }
            }
            return out;
        },
        humanTurn() {
            const toMove = this.moves.length % 2 === 0 ? 'black' : 'white';
            return toMove === this.color;
        },
        overTitle() {
            if (this.winner === 'draw') {
                return '平局';
            }
            return this.winner === this.color ? '你赢了！' : '电脑赢了';
        },
        hint() {
            if (this.mode === 'menu') {
                return '左右选先后手 · OK 开始 · 返回退出';
            }
            if (this.winner) {
                return 'OK 再来一局 · 返回退出';
            }
            if (this.thinking) {
                return '电脑思考中… · 返回退出';
            }
            if (this.errText) {
                return '电脑走子失败 · 按 OK 重试 · 返回退出';
            }
            return '方向键移光标 · OK 落子 · 返回退出';
        }
    },
    beforeDestroy() {
        this.seq++;
    },
    methods: {
        /* ---------- 开局 ---------- */
        newGame(color) {
            this.seq++;
            this.color = color;
            this.moves = [];
            this.cx = 7;
            this.cy = 7;
            this.thinking = false;
            this.errText = '';
            this.winner = '';
            this.mode = 'play';
            if (this.color === 'white') {
                this.aiMove(); // 电脑执黑先下
            }
        },
        otherColor() {
            return this.color === 'black' ? 'white' : 'black';
        },
        /* ---------- 落子 ---------- */
        onCellClick(i) {
            if (this.mode !== 'play' || this.winner || this.thinking || this.errText || !this.humanTurn) {
                return;
            }
            const x = i % SIZE;
            const y = Math.floor(i / SIZE);
            this.cx = x;
            this.cy = y;
            this.placeHuman(x, y);
        },
        placeHuman(x, y) {
            if (this.cells[y * SIZE + x].v) {
                return;
            }
            const move = [x, y];
            this.moves = this.moves.concat([move]);
            const side = this.moves.length % 2 === 1 ? 'black' : 'white'; // 第奇数手是黑
            if (this.checkWin(x, y, side)) {
                this.winner = side;
                return;
            }
            if (this.moves.length >= SIZE * SIZE) {
                this.winner = 'draw';
                return;
            }
            this.aiMove();
        },
        /* 判断 (x,y) 这一手所在的颜色是否连成 ≥5 */
        checkWin(x, y, side) {
            const v = side === 'black' ? 1 : 2;
            for (let d = 0; d < DIRS.length; d++) {
                const dx = DIRS[d][0];
                const dy = DIRS[d][1];
                let n = 1;
                for (let s = -1; s <= 1; s += 2) {
                    let nx = x + dx * s;
                    let ny = y + dy * s;
                    while (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE &&
                        this.cells[ny * SIZE + nx].v === v) {
                        n++;
                        nx += dx * s;
                        ny += dy * s;
                    }
                }
                if (n >= 5) {
                    return true;
                }
            }
            return false;
        },
        /* ---------- 电脑走子 ---------- */
        aiMove() {
            if (this.mode !== 'play' || this.winner || this.thinking) {
                return;
            }
            const req = ++this.seq;
            this.thinking = true;
            this.errText = '';
            const body = JSON.stringify({
                moves: this.moves,
                color: this.otherColor(),
                ms: THINK_MS
            });
            fetch(API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: body
            })
                .then((r) => r.json())
                .then((d) => {
                    if (req !== this.seq) {
                        return;
                    }
                    this.thinking = false;
                    const m = d && d.move;
                    if (!Array.isArray(m) || m.length !== 2 ||
                        this.cells[m[1] * SIZE + m[0]].v) {
                        this.errText = (d && d.error) || 'bad reply';
                        return;
                    }
                    this.moves = this.moves.concat([[m[0], m[1]]]);
                    const side = this.moves.length % 2 === 1 ? 'black' : 'white';
                    if (this.checkWin(m[0], m[1], side)) {
                        this.winner = side;
                    } else if (this.moves.length >= SIZE * SIZE) {
                        this.winner = 'draw';
                    }
                })
                .catch(() => {
                    if (req !== this.seq) {
                        return;
                    }
                    this.thinking = false;
                    this.errText = 'network';
                });
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.mode === 'menu') {
                if (name === 'LEFT' || name === 'RIGHT' || name === 'UP' || name === 'DOWN') {
                    this.selIdx = 1 - this.selIdx;
                    return true;
                }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newGame(this.selIdx === 0 ? 'black' : 'white');
                }
                return true;
            }
            if (this.winner) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newGame(this.color);
                }
                return true;
            }
            if (name === 'LEFT') {
                this.cx = Math.max(0, this.cx - 1);
                return true;
            }
            if (name === 'RIGHT') {
                this.cx = Math.min(SIZE - 1, this.cx + 1);
                return true;
            }
            if (name === 'UP') {
                this.cy = Math.max(0, this.cy - 1);
                return true;
            }
            if (name === 'DOWN') {
                this.cy = Math.min(SIZE - 1, this.cy + 1);
                return true;
            }
            if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                if (this.thinking) {
                    return true;
                }
                if (this.errText) {
                    this.aiMove();
                    return true;
                }
                if (this.humanTurn) {
                    this.placeHuman(this.cx, this.cy);
                }
                return true;
            }
            return true;
        },
        handleBack() {
            this.seq++;
            this.thinking = false;
            return false;
        },
        isPlaying() {
            return this.mode === 'play' && !this.winner;
        }
    }
};
</script>

<style scoped>
/* ---------- 五子棋 ----------
 *
 * 光标用方框标出；黑子深、白子浅，最后一手带蓝色描边。
 */
.gmlayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.gm-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.gm-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.gm-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.gm-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

.gm-think {
    color: var(--accent);
}

/* ---------- 选先后手 ---------- */
.gm-menu {
    position: absolute;
    top: 16vw;
    left: 0;
    right: 0;
    text-align: center;
}

.gm-opt {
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

.gm-opt.sel {
    color: var(--ink-1);
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
}

.gm-opt-name {
    font-size: 15px;
    font-size: 1.5vw;
    letter-spacing: 0.1em;
}

.gm-opt-sub {
    margin-top: 0.6vw;
    font-size: 12px;
    font-size: 1.2vw;
}

/* ---------- 棋盘 ---------- */
.gm-board {
    position: absolute;
    top: 7.5vw;
    left: 50%;
    transform: translateX(-50%);
    width: 40vw;
    height: 40vw;
    display: grid;
    grid-template-columns: repeat(15, 1fr);
    grid-template-rows: repeat(15, 1fr);
    border: 1px solid var(--hairline);
    background: rgba(255, 255, 255, 0.04);
}

.gm-cell {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    border: 1px solid rgba(255, 255, 255, 0.07);
    display: flex;
    align-items: center;
    justify-content: center;
}

.gm-cell.cur {
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
}

.gm-stone {
    display: block;
    width: 82%;
    height: 82%;
    border-radius: 50%;
}

.gm-stone.black {
    background: radial-gradient(circle at 35% 30%, #5a5f66 0%, #101114 70%);
    border: 1px solid rgba(255, 255, 255, 0.14);
}

.gm-stone.white {
    background: radial-gradient(circle at 35% 30%, #ffffff 0%, #bfc3c8 75%);
    border: 1px solid rgba(0, 0, 0, 0.25);
}

.gm-stone.last {
    box-shadow: 0 0 0 2px var(--accent);
}

/* ---------- 结束 ---------- */
.gm-over {
    position: absolute;
    top: 22vw;
    left: 0;
    right: 0;
    text-align: center;
}

.gm-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.gm-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.gm-over-sub b {
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

.gm-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

.gm-hint {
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
