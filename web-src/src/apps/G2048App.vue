<template>
    <section class="g8layer">
        <div class="g8-head">
            <span class="g8-title">2048</span>
            <span class="g8-info">分数 <b>{{ score }}</b> · 最高 <b>{{ best }}</b></span>
        </div>

        <div class="g8-board">
            <div v-for="i in 16" :key="'s' + i" class="g8-slot" :style="slotStyle(i)"></div>
            <div v-for="t in tiles" :key="t.id" class="g8-tile" :class="{ dead: t.dead }" :style="tileStyle(t)">
                <div class="g8-in" :class="[sizeOf(t.v), { pop: t.isNew }]" :style="{ background: bgOf(t.v) }">{{ t.v }}</div>
            </div>
        </div>

        <div class="g8-side">
            <div class="g8-keys">
                <div><b>上下左右</b> 滑动</div>
                <div><b>OK</b> 继续 / 重开</div>
            </div>
            <div class="g8-tip">方向键把相同的数字并到一起，凑到 2048。</div>
        </div>

        <div v-if="over" class="g8-over">
            <div class="g8-over-title">没步了</div>
            <div class="g8-over-sub">分数 {{ score }}</div>
            <div class="g8-over-hint">按 OK 再来一局</div>
        </div>
        <div v-else-if="won" class="g8-won">达成 2048 · 按 OK 继续</div>

        <div class="g8-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 2048：4×4 的盘，方向键滑动，相同数字自动合并。
 *
 * 遥控器：上下左右滑动、OK 继续/重开、返回退出。
 * 最高分存服务器：GET/POST /api/save/g2048（不用 localStorage）。
 */
const APP_KEY = 'g2048';
const N = 4;
const CELL = 17.6;        // 一格的边长（vh）
const GAP = 1.24;         // 格间距（vh）
const PITCH = CELL + GAP;

/* 底色都压得比较暗，数字一律白色（电视上不靠颜色说事） */
const BG = {
    2: '#333a48', 4: '#414c66', 8: '#1f6f52', 16: '#1f5f96', 32: '#5a3a8c',
    64: '#8c3a5f', 128: '#8a5a1f', 256: '#8c2f2f', 512: '#6b6a1f',
    1024: '#1f6f6f', 2048: '#7a6a12'
};

export default {
    name: 'G2048App',
    data() {
        return {
            tiles: [],          // { id, r, c, v, dead?, isNew? }
            score: 0,
            best: 0,
            over: false,
            won: false
        };
    },
    computed: {
        hint() {
            if (this.over) {
                return 'OK 再来一局 · 返回退出';
            }
            return '上下左右滑动 · OK 继续 · 返回退出';
        }
    },
    created() {
        this.idSeq = 0;
    },
    mounted() {
        this.loadBest();
        this.newGame();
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
        newGame() {
            this.tiles = [];
            this.score = 0;
            this.over = false;
            this.won = false;
            this.addRandom();
            this.addRandom();
        },
        /* 盘上还空着的格子，随机放一张 2（偶尔 4） */
        addRandom() {
            const used = {};
            this.tiles.forEach((t) => {
                if (!t.dead) {
                    used[t.r + ',' + t.c] = 1;
                }
            });
            const empty = [];
            for (let r = 0; r < N; r++) {
                for (let c = 0; c < N; c++) {
                    if (!used[r + ',' + c]) {
                        empty.push({ r: r, c: c });
                    }
                }
            }
            if (!empty.length) {
                this.checkOver();
                return;
            }
            const p = empty[Math.floor(Math.random() * empty.length)];
            this.tiles = this.tiles.concat([{
                id: ++this.idSeq,
                r: p.r,
                c: p.c,
                v: Math.random() < 0.9 ? 2 : 4,
                isNew: true
            }]);
        },
        /* 第 k 条线（与移动方向垂直）第 i 格的位置，线头在移动的那一头 */
        cellAt(dir, k, i) {
            if (dir === 'left') {
                return { r: k, c: i };
            }
            if (dir === 'right') {
                return { r: k, c: N - 1 - i };
            }
            if (dir === 'up') {
                return { r: i, c: k };
            }
            return { r: N - 1 - i, c: k };
        },
        move(dir) {
            if (this.over) {
                return;
            }
            const alive = this.tiles.filter((t) => !t.dead);
            if (!alive.length) {
                return;
            }
            /* 把盘拆成 4 条线，每条线从移动方向那头排好 */
            const lines = [];
            for (let k = 0; k < N; k++) {
                const line = [];
                for (let i = 0; i < N; i++) {
                    const p = this.cellAt(dir, k, i);
                    let t = null;
                    for (let j = 0; j < alive.length; j++) {
                        if (alive[j].r === p.r && alive[j].c === p.c) {
                            t = alive[j];
                            break;
                        }
                    }
                    line.push(t);
                }
                lines.push(line);
            }
            let changed = false;
            const keep = [];
            const born = [];
            const gone = [];
            for (let k = 0; k < lines.length; k++) {
                const compact = lines[k].filter(Boolean);
                let slot = 0;
                for (let i = 0; i < compact.length; i++) {
                    const a = compact[i];
                    const b = compact[i + 1];
                    if (b && a.v === b.v) {
                        /* 两张并成一张：老的滑过去淡出，新的原地弹出 */
                        const p = this.cellAt(dir, k, slot++);
                        gone.push({ id: a.id, r: p.r, c: p.c, v: a.v, dead: true });
                        gone.push({ id: b.id, r: p.r, c: p.c, v: b.v, dead: true });
                        born.push({ id: ++this.idSeq, r: p.r, c: p.c, v: a.v * 2, isNew: true });
                        this.score += a.v + b.v;
                        changed = true;
                        i++;
                    } else {
                        const p = this.cellAt(dir, k, slot++);
                        if (a.r !== p.r || a.c !== p.c) {
                            changed = true;
                        }
                        keep.push({ id: a.id, r: p.r, c: p.c, v: a.v });
                    }
                }
            }
            if (!changed) {
                return;
            }
            this.tiles = keep.concat(born, gone);
            /* 淡出动画走完就把老块清掉 */
            clearTimeout(this._cleanT);
            this._cleanT = setTimeout(() => {
                this.tiles = this.tiles.filter((t) => !t.dead);
            }, 220);
            if (!this.won) {
                for (let i = 0; i < this.tiles.length; i++) {
                    if (this.tiles[i].v >= 2048) {
                        this.won = true;
                        break;
                    }
                }
            }
            this.addRandom();
            this.checkOver();
        },
        /* 盘满了又没有能合并的相邻块，就是死局 */
        checkOver() {
            const alive = this.tiles.filter((t) => !t.dead);
            if (alive.length < N * N) {
                return;
            }
            const at = {};
            alive.forEach((t) => {
                at[t.r + ',' + t.c] = t.v;
            });
            for (let r = 0; r < N; r++) {
                for (let c = 0; c < N; c++) {
                    const v = at[r + ',' + c];
                    if (v === undefined) {
                        return;
                    }
                    if (c + 1 < N && at[r + ',' + (c + 1)] === v) {
                        return;
                    }
                    if (r + 1 < N && at[(r + 1) + ',' + c] === v) {
                        return;
                    }
                }
            }
            this.over = true;
            if (this.score > this.best) {
                this.best = this.score;
                this.saveBest(this.score);
            }
        },
        /* ---------- 画 ---------- */
        slotStyle(i) {
            const k = i - 1;               // v-for 从 1 开始
            const r = Math.floor(k / N);
            const c = k % N;
            return {
                width: CELL + 'vh',
                height: CELL + 'vh',
                transform: 'translate(' + (c * PITCH + GAP) + 'vh,' + (r * PITCH + GAP) + 'vh)'
            };
        },
        tileStyle(t) {
            return {
                width: CELL + 'vh',
                height: CELL + 'vh',
                transform: 'translate(' + (t.c * PITCH + GAP) + 'vh,' + (t.r * PITCH + GAP) + 'vh)'
            };
        },
        sizeOf(v) {
            if (v <= 4) {
                return 's0';
            }
            if (v <= 16) {
                return 's1';
            }
            if (v <= 64) {
                return 's2';
            }
            if (v <= 256) {
                return 's3';
            }
            if (v <= 1024) {
                return 's4';
            }
            return 's5';
        },
        bgOf(v) {
            return BG[v] || BG[2048];
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.over) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newGame();
                }
                return true;
            }
            if (name === 'LEFT') {
                this.move('left');
            } else if (name === 'RIGHT') {
                this.move('right');
            } else if (name === 'UP') {
                this.move('up');
            } else if (name === 'DOWN') {
                this.move('down');
            } else if (name === 'CENTER') {
                if (this.won) {
                    this.won = false;
                }
            }
            return true;
        },
        handleBack() {
            return false;
        },
        isPlaying() {
            return !this.over;
        }
    }
};
</script>

<style scoped>
/* ---------- 2048 ----------
 *
 * 左边 4×4 的盘，右边按键说明。数字一律白色，只有底色区分。
 */
.g8layer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.g8-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 9.8vh;
    padding: 1.4vh 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.g8-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.g8-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.g8-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

/* 盘：4×17.6 + 4×1.24 = 75.4vh 见方。
   盘面按 vh 定尺寸（电视是 16:9，vh 和 vw 一样；窗口比 16:9 宽的时候盘面会缩，不会掉到屏幕下面） */
.g8-board {
    position: absolute;
    top: 13.3vh;
    left: 8vw;
    width: 75.4vh;
    height: 75.4vh;
}

.g8-slot {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: 1vw;
    background: rgba(255, 255, 255, 0.05);
}

.g8-tile {
    position: absolute;
    left: 0;
    top: 0;
    transition: transform 110ms ease-out, opacity 130ms linear;
}

.g8-tile.dead {
    opacity: 0;
}

.g8-in {
    width: 100%;
    height: 100%;
    border-radius: 1vw;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: var(--font-num);
    font-weight: 400;
    color: #fff;
}

.g8-in.s0 { font-size: 24px; font-size: 4.3vh; }
.g8-in.s1 { font-size: 21px; font-size: 3.8vh; }
.g8-in.s2 { font-size: 18px; font-size: 3.3vh; }
.g8-in.s3 { font-size: 15px; font-size: 2.8vh; }
.g8-in.s4 { font-size: 13px; font-size: 2.3vh; }
.g8-in.s5 { font-size: 11px; font-size: 2vh; }

.g8-in.pop {
    animation: g8pop 150ms ease-out;
}

@keyframes g8pop {
    from { transform: scale(0.55); }
    to { transform: scale(1); }
}

/* 右边 */
.g8-side {
    position: absolute;
    top: 9vw;
    left: calc(8vw + 77vh);
    width: 30vw;
}

.g8-keys {
    font-size: 12px;
    font-size: 1.2vw;
    line-height: 2;
    color: var(--ink-2);
}

.g8-keys b {
    display: inline-block;
    min-width: 6vw;
    margin-right: 0.6vw;
    font-weight: 400;
    color: var(--ink-1);
}

.g8-tip {
    margin-top: 2.4vw;
    font-size: 11px;
    font-size: 1.1vw;
    line-height: 1.9;
    color: var(--ink-3);
}

/* 结束：整屏压一层暗色，文字在正中 */
.g8-over {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(6, 8, 12, 0.78);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
}

.g8-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.g8-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.g8-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

/* 达成 2048：写在右边空着的栏里 */
.g8-won {
    position: absolute;
    top: 41vh;
    left: calc(8vw + 77vh);
    width: 30vw;
    font-size: 13px;
    font-size: 1.3vw;
    letter-spacing: 0.15em;
    color: var(--ink-1);
}

.g8-hint {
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
