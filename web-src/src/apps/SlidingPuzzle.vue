<template>
    <section class="slayer">
        <div class="sl-head">
            <span class="sl-title">华容道</span>
            <span v-if="mode === 'play'" class="sl-info">
                步数 <b>{{ moves }}</b> · 用时 <b>{{ timeText }}</b> · 最佳 <b>{{ bestText }}</b>
            </span>
        </div>

        <!-- 选尺寸 -->
        <div v-if="mode === 'menu'" class="sl-menu">
            <div v-for="(s, i) in sizes" :key="s" class="sl-size" :class="{ sel: i === selIdx }">
                <div class="sl-size-name">{{ s }}×{{ s }}</div>
                <div class="sl-size-best">{{ bestLabel(s) }}</div>
            </div>
        </div>

        <!-- 棋盘 -->
        <div v-else class="sl-board" :class="'n' + size" :style="boardStyle">
            <div v-for="(v, i) in grid" :key="i" class="sl-cell">
                <div v-if="v" class="sl-tile">{{ v }}</div>
            </div>
        </div>

        <div v-if="mode === 'play' && solved" class="sl-done">
            <div class="sl-done-title">完成！</div>
            <div class="sl-done-sub">{{ moves }} 步 · {{ timeText }}<span v-if="newRecord"> · 新纪录</span></div>
        </div>

        <div class="sl-hint">{{ hint }}</div>
    </section>
</template>

<script>
/* 数字华容道：3×3 / 4×4 / 5×5，记录每个尺寸的最佳成绩（步数少优先，同部数比用时）。
 * 成绩存服务器：GET/POST /api/save/puzzle（不用 localStorage）。
 *
 * 遥控器：菜单左右选尺寸、OK 开始；游戏中方向键滑动方块（按的方向就是方块滑动的方向）、
 * OK 重新开始、返回回菜单。
 */
const APP_KEY = 'puzzle';
const SIZES = [3, 4, 5];

export default {
    name: 'SlidingPuzzle',
    data() {
        return {
            sizes: SIZES,
            selIdx: 0,
            mode: 'menu',       // menu | play
            size: 3,
            grid: [],
            blankIdx: 0,
            moves: 0,
            elapsedSec: 0,
            started: false,
            solved: false,
            newRecord: false,
            best: {}            // { "3": { moves, time }, ... }
        };
    },
    computed: {
        timeText() {
            return this.fmtTime(this.elapsedSec);
        },
        boardStyle() {
            const n = this.size;
            return {
                gridTemplateColumns: 'repeat(' + n + ', 1fr)',
                gridTemplateRows: 'repeat(' + n + ', 1fr)'
            };
        },
        bestText() {
            const rec = this.best[this.size];
            return rec ? rec.moves + ' 步' : '--';
        },
        hint() {
            if (this.mode === 'menu') {
                return '左右选择 · OK 开始 · 返回退出';
            }
            if (this.solved) {
                return 'OK 再来一局 · 返回退出';
            }
            return '方向键滑动方块 · OK 重新开始 · 返回退出';
        }
    },
    created() {
        this._timer = null;
        this._startAt = 0;
    },
    mounted() {
        this.loadBest();
    },
    beforeDestroy() {
        this.stopTimer();
    },
    methods: {
        fmtTime(s) {
            const m = Math.floor(s / 60);
            const ss = s % 60;
            return (m < 10 ? '0' + m : '' + m) + ':' + (ss < 10 ? '0' + ss : '' + ss);
        },
        bestLabel(s) {
            const rec = this.best[s];
            return rec ? '最佳 ' + rec.moves + ' 步 · ' + this.fmtTime(rec.time) : '暂无记录';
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
        startTimer() {
            this.stopTimer();
            this._timer = setInterval(() => {
                this.elapsedSec = Math.floor((Date.now() - this._startAt) / 1000);
            }, 500);
        },
        stopTimer() {
            if (this._timer) {
                clearInterval(this._timer);
                this._timer = null;
            }
        },
        /* 从解好的状态随机走若干步打乱，保证一定可解 */
        makeShuffled(n) {
            const arr = [];
            for (let i = 1; i < n * n; i++) {
                arr.push(i);
            }
            arr.push(0);
            let blank = n * n - 1;
            let prev = -1;
            const steps = n * n * 10;
            for (let k = 0; k < steps; k++) {
                const r = Math.floor(blank / n);
                const c = blank % n;
                const cand = [];
                if (r > 0 && blank - n !== prev) { cand.push(blank - n); }
                if (r < n - 1 && blank + n !== prev) { cand.push(blank + n); }
                if (c > 0 && blank - 1 !== prev) { cand.push(blank - 1); }
                if (c < n - 1 && blank + 1 !== prev) { cand.push(blank + 1); }
                if (!cand.length) {
                    if (r > 0) { cand.push(blank - n); }
                    if (r < n - 1) { cand.push(blank + n); }
                    if (c > 0) { cand.push(blank - 1); }
                    if (c < n - 1) { cand.push(blank + 1); }
                }
                const pick = cand[Math.floor(Math.random() * cand.length)];
                arr[blank] = arr[pick];
                arr[pick] = 0;
                prev = blank;
                blank = pick;
            }
            return { arr: arr, blank: blank };
        },
        startGame(size) {
            this.stopTimer();
            const sh = this.makeShuffled(size);
            this.size = size;
            this.grid = sh.arr;
            this.blankIdx = sh.blank;
            this.moves = 0;
            this.elapsedSec = 0;
            this.started = false;
            this.solved = false;
            this.newRecord = false;
            this.mode = 'play';
        },
        leavePlay() {
            this.stopTimer();
            this.mode = 'menu';
        },
        /* 按箭头方向滑动方块：LEFT = 空位右边的方块向左滑入空位，依此类推 */
        move(name) {
            const n = this.size;
            const b = this.blankIdx;
            const r = Math.floor(b / n);
            const c = b % n;
            let t = -1;
            if (name === 'LEFT' && c < n - 1) { t = b + 1; }
            else if (name === 'RIGHT' && c > 0) { t = b - 1; }
            else if (name === 'UP' && r < n - 1) { t = b + n; }
            else if (name === 'DOWN' && r > 0) { t = b - n; }
            if (t < 0) {
                return;
            }
            const g = this.grid.slice();
            g[b] = g[t];
            g[t] = 0;
            this.grid = g;
            this.blankIdx = t;
            this.moves++;
            if (!this.started) {
                this.started = true;
                this._startAt = Date.now();
                this.startTimer();
            }
            if (this.checkSolved()) {
                this.finish();
            }
        },
        checkSolved() {
            const n = this.size;
            for (let i = 0; i < n * n - 1; i++) {
                if (this.grid[i] !== i + 1) {
                    return false;
                }
            }
            return true;
        },
        finish() {
            this.stopTimer();
            this.elapsedSec = Math.max(0, Math.floor((Date.now() - this._startAt) / 1000));
            this.solved = true;
            const rec = this.best[this.size];
            const better = !rec || this.moves < rec.moves ||
                (this.moves === rec.moves && this.elapsedSec < rec.time);
            if (better) {
                this.newRecord = true;
                const nb = Object.assign({}, this.best);
                nb[this.size] = { moves: this.moves, time: this.elapsedSec };
                this.best = nb;
                this.saveBest(nb);
            }
        },
        /* ---------- 按键（由 App 宿主转发） ---------- */
        handleKey(name) {
            if (this.mode === 'menu') {
                if (name === 'LEFT' || name === 'UP') {
                    this.selIdx = (this.selIdx + SIZES.length - 1) % SIZES.length;
                    return true;
                }
                if (name === 'RIGHT' || name === 'DOWN') {
                    this.selIdx = (this.selIdx + 1) % SIZES.length;
                    return true;
                }
                if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.startGame(SIZES[this.selIdx]);
                    return true;
                }
                return true;
            }
            if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                this.startGame(this.size);
                return true;
            }
            if (name === 'LEFT' || name === 'RIGHT' || name === 'UP' || name === 'DOWN') {
                if (!this.solved) {
                    this.move(name);
                }
                return true;
            }
            return true;
        },
        handleBack() {
            if (this.mode === 'play') {
                this.leavePlay();
                return true;
            }
            return false;
        },
        isPlaying() {
            return false;
        }
    }
};
</script>

<style scoped>
.slayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.sl-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.sl-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.sl-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.sl-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

.sl-menu {
    position: absolute;
    top: 15vw;
    left: 0;
    right: 0;
    text-align: center;
}

.sl-size {
    display: inline-block;
    vertical-align: top;
    width: 16vw;
    margin: 0 1.2vw;
    padding: 2vw 0 1.6vw 0;
    border: 1px solid var(--hairline);
    border-radius: 1vw;
    background: rgba(255, 255, 255, 0.05);
    color: var(--ink-2);
}

.sl-size.sel {
    color: var(--ink-1);
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
}

.sl-size-name {
    font-family: var(--font-num);
    font-size: 24px;
    font-size: 2.6vw;
    font-weight: 300;
}

.sl-size-best {
    margin-top: 0.6vw;
    font-size: 10px;
    font-size: 1vw;
    color: var(--ink-3);
}

.sl-board {
    position: absolute;
    top: 6.5vw;
    left: 0;
    right: 0;
    margin: 0 auto;
    width: 64vh;
    height: 64vh;
    display: grid;
    padding: 0.6vw;
    background: rgba(255, 255, 255, 0.04);
    border-radius: 1vw;
}

.sl-cell {
    padding: 0.28vw;
}

.sl-tile {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--hairline);
    border-radius: 0.6vw;
    background: rgba(255, 255, 255, 0.10);
    color: var(--ink-1);
    font-family: var(--font-num);
    font-weight: 300;
}

.sl-board.n3 .sl-tile {
    font-size: 44px;
    font-size: 4.6vw;
}

.sl-board.n4 .sl-tile {
    font-size: 32px;
    font-size: 3.4vw;
}

.sl-board.n5 .sl-tile {
    font-size: 22px;
    font-size: 2.6vw;
}

.sl-done {
    position: absolute;
    left: 0;
    right: 0;
    top: 42%;
    padding: 1.4vw 0;
    text-align: center;
    background: rgba(11, 13, 18, 0.86);
}

.sl-done-title {
    font-size: 24px;
    font-size: 2.6vw;
    letter-spacing: 0.3em;
    text-indent: 0.3em;
    color: var(--ink-1);
}

.sl-done-sub {
    margin-top: 0.5vw;
    font-family: var(--font-num);
    font-size: 12px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.sl-hint {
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
