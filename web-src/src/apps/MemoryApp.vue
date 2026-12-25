<template>
    <section class="mmlayer">
        <div class="mm-head">
            <span class="mm-title">翻牌</span>
            <span class="mm-info">
                用时 <b>{{ timeText }}</b> · 步数 <b>{{ moves }}</b><span v-if="started"> · 最佳 <b>{{ bestText }}</b></span>
            </span>
        </div>

        <div class="mm-board">
            <div v-for="(c, i) in cards" :key="c.id" class="mm-card" :class="cardClass(i)" :style="cardStyle(i)">
                <span v-if="c.open || c.matched" class="mm-face">{{ c.num }}</span>
                <span v-else class="mm-back"></span>
            </div>
        </div>

        <div v-if="won" class="mm-over">
            <div class="mm-over-title">全配对！</div>
            <div class="mm-over-sub">用时 {{ timeText }} · 步数 {{ moves }}<span v-if="newRecord"> · 新纪录</span></div>
            <div class="mm-over-hint">按 OK 再来一局</div>
        </div>

        <div class="mm-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 翻牌：4×4 共 8 对数字。方向键移光标，OK 翻牌。
 *
 * 遥控器：方向键移光标、OK 翻牌、返回退出。
 * 最佳用时存服务器：GET/POST /api/save/memory（不用 localStorage）。
 */
const APP_KEY = 'memory';
const N = 4;
const PAIRS = 8;
const CARD = 17;           // 一张牌的边长（vh）
const GAP = 1.4;           // 牌间距（vh）
const PITCH = CARD + GAP;

export default {
    name: 'MemoryApp',
    data() {
        return {
            cards: [],          // { id, num, open, matched }
            cx: 0,
            cy: 0,
            first: null,
            second: null,
            locked: false,
            moves: 0,
            elapsed: 0,
            started: false,
            won: false,
            newRecord: false,
            best: 0,
            _timer: null
        };
    },
    computed: {
        timeText() {
            const m = Math.floor(this.elapsed / 60);
            const s = this.elapsed % 60;
            return (m < 10 ? '0' + m : '' + m) + ':' + (s < 10 ? '0' + s : '' + s);
        },
        bestText() {
            return this.best ? this.best + 's' : '--';
        },
        hint() {
            if (this.won) {
                return 'OK 再来一局 · 返回退出';
            }
            return '方向键移光标 · OK 翻牌 · 返回退出';
        }
    },
    created() {
        this._timer = null;
        this._seq = 0;
    },
    mounted() {
        this.loadBest();
        this.newGame();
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
        newGame() {
            this.stopTimer();
            const deck = [];
            for (let i = 1; i <= PAIRS; i++) {
                deck.push(i);
                deck.push(i);
            }
            /* 洗牌 */
            for (let i = deck.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const t = deck[i];
                deck[i] = deck[j];
                deck[j] = t;
            }
            this.cards = deck.map((n) => ({
                id: ++this._seq,
                num: n,
                open: false,
                matched: false
            }));
            this.cx = 0;
            this.cy = 0;
            this.first = null;
            this.second = null;
            this.locked = false;
            this.moves = 0;
            this.elapsed = 0;
            this.started = false;
            this.won = false;
            this.newRecord = false;
        },
        reveal(idx) {
            if (this.won || this.locked) {
                return;
            }
            const c = this.cards[idx];
            if (c.open || c.matched) {
                return;
            }
            c.open = true;
            if (!this.started) {
                this.started = true;
                this.startTimer();
            }
            if (this.first === null) {
                this.first = idx;
                return;
            }
            const a = this.cards[this.first];
            const b = c;
            this.moves++;
            this.first = null;
            if (a.num === b.num) {
                a.matched = true;
                b.matched = true;
                this.checkWin();
                return;
            }
            /* 不是一对，等一下翻回去 */
            this.locked = true;
            setTimeout(() => {
                a.open = false;
                b.open = false;
                this.locked = false;
            }, 800);
        },
        checkWin() {
            for (let i = 0; i < this.cards.length; i++) {
                if (!this.cards[i].matched) {
                    return;
                }
            }
            this.won = true;
            this.stopTimer();
            if (!this.best || this.elapsed < this.best) {
                this.best = this.elapsed;
                this.newRecord = true;
                this.saveBest(this.best);
            }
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
        cardClass(i) {
            const c = this.cards[i];
            return {
                open: c.open,
                matched: c.matched,
                cur: !this.won && i === this.cy * N + this.cx
            };
        },
        moveCursor(dx, dy) {
            this.cx = Math.max(0, Math.min(N - 1, this.cx + dx));
            this.cy = Math.max(0, Math.min(N - 1, this.cy + dy));
        },
        /* ---------- 画 ---------- */
        cardStyle(i) {
            const r = Math.floor(i / N);
            const c = i % N;
            return {
                width: CARD + 'vh',
                height: CARD + 'vh',
                transform: 'translate(' + (c * PITCH + GAP) + 'vh,' + (r * PITCH + GAP) + 'vh)'
            };
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.won) {
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.newGame();
                }
                return true;
            }
            if (name === 'LEFT') { this.moveCursor(-1, 0); return true; }
            if (name === 'RIGHT') { this.moveCursor(1, 0); return true; }
            if (name === 'UP') { this.moveCursor(0, -1); return true; }
            if (name === 'DOWN') { this.moveCursor(0, 1); return true; }
            if (name === 'CENTER') {
                this.reveal(this.cy * N + this.cx);
                return true;
            }
            return true;
        },
        handleBack() {
            this.stopTimer();
            return false;
        },
        isPlaying() {
            return this.started && !this.won;
        }
    }
};
</script>

<style scoped>
/* ---------- 翻牌 ----------
 *
 * 4×4 的牌阵。翻开的牌显示数字（白色），没翻开的只留一个暗记号。
 */
.mmlayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.mm-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 9.8vh;
    padding: 1.4vh 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.mm-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.mm-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.mm-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

/* 牌阵：4×17 + 4×1.4 = 73.6vh 见方。
   盘面按 vh 定尺寸（电视是 16:9，vh 和 vw 一样；窗口比 16:9 宽的时候盘面会缩，不会掉到屏幕下面） */
.mm-board {
    position: absolute;
    top: 14vh;
    left: 50%;
    margin-left: -37vh;
    width: 74vh;
    height: 74vh;
}

.mm-card {
    position: absolute;
    left: 0;
    top: 0;
    box-sizing: border-box;
    border: 1px solid var(--hairline);
    border-radius: 1vw;
    background: rgba(255, 255, 255, 0.06);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 110ms ease-out, background 140ms linear;
}

.mm-card.open {
    background: rgba(255, 255, 255, 0.12);
}

.mm-card.matched {
    border-color: rgba(255, 255, 255, 0.4);
    background: rgba(255, 255, 255, 0.16);
}

.mm-card.cur {
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
}

.mm-face {
    font-family: var(--font-num);
    font-size: 22px;
    font-size: 4vh;
    color: var(--ink-1);
}

.mm-back {
    width: 4.3vh;
    height: 4.3vh;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.22);
    display: block;
}

/* 结束：整屏压一层暗色，文字在正中 */
.mm-over {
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

.mm-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.mm-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.mm-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

.mm-hint {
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
