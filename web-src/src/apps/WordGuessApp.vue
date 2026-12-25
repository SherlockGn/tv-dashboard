<template>
    <section class="wglayer">
        <div class="wg-head">
            <span class="wg-title">猜单词</span>
            <span class="wg-info">机会 <b>{{ lives }}</b> · 最高分 <b>{{ best }}</b> · 胜 <b>{{ wins }}</b> 负 <b>{{ loses }}</b></span>
        </div>

        <div class="wg-word">
            <span v-for="(c, i) in shown" :key="i" class="wg-ch" :class="{ on: c !== '_' }">{{ c === '_' ? '' : c }}</span>
        </div>

        <div class="wg-status">
            <span class="wg-lives">
                机会<b v-for="i in MAX_LIVES" :key="i" class="wg-dot" :class="{ dead: i > lives }">●</b>
            </span>
            <span class="wg-wrong" v-if="wrong.length">猜错 {{ wrong.join(' ') }}</span>
            <span class="wg-tip" v-if="tipText">提示：{{ tipText }}</span>
        </div>

        <div class="wg-kbd">
            <div class="wg-row" v-for="(r, ri) in keys" :key="ri">
                <div v-for="(k, ci) in r" :key="ri + '-' + ci" class="wg-key" :class="keyClass(k, ri, ci)">
                    {{ k }}
                </div>
            </div>
        </div>

        <div class="wg-hint">{{ hintText }}</div>

        <div v-if="over" class="wg-over">
            <div class="wg-over-title">{{ over === 'win' ? '答对了！' : '机会用完了' }}</div>
            <div class="wg-over-sub">{{ word }} · {{ wordCn }}<span v-if="over === 'win'"> · 本局 {{ score }} 分</span></div>
            <div class="wg-over-hint">按 OK 再来一局</div>
        </div>
    </section>
</template>

<script>
/* 猜单词（吊死鬼）：猜一个英文单词，猜错字母扣一次机会，机会用完就输。
 *
 * 遥控器：方向键在屏幕键盘上选字母、OK 猜；键盘右下角是「提示」（给中文意思，最多用 2 次）；
 * 结束后 OK 再来一局、返回退出。
 *
 * 成绩存服务器：GET/POST /api/save/wordguess（最高分 + 胜负场次）。
 */
import { WORDS } from './words';

const APP_KEY = 'wordguess';
const MAX_LIVES = 6;
const MAX_TIPS = 2;

export default {
    name: 'WordGuessApp',
    data() {
        return {
            MAX_LIVES: MAX_LIVES,
            keys: [
                ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
                ['J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'],
                ['S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '提示']
            ],
            kr: 0,             // 光标所在行
            kc: 0,             // 光标所在列
            word: '',          // 谜底（大写）
            wordCn: '',        // 谜底的中文意思
            guessed: {},       // 字母 → 'hit' | 'miss'
            lives: MAX_LIVES,
            tipsUsed: 0,
            tipText: '',
            over: null,        // null | 'win' | 'lose'
            score: 0,
            best: 0,
            wins: 0,
            loses: 0
        };
    },
    computed: {
        /* 单词的显示：猜到的显示字母，没猜到的显示下划线 */
        shown() {
            const out = [];
            for (let i = 0; i < this.word.length; i++) {
                const c = this.word[i];
                out.push(this.guessed[c] === 'hit' ? c : '_');
            }
            return out;
        },
        wrong() {
            return Object.keys(this.guessed).filter((c) => this.guessed[c] === 'miss').sort();
        },
        hintText() {
            if (this.over) {
                return 'OK 再来一局 · 返回退出';
            }
            return '方向键选字母 · OK 猜 · 返回退出';
        }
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
                    if (!d) {
                        return;
                    }
                    if (typeof d.best === 'number') {
                        this.best = d.best;
                    }
                    if (typeof d.wins === 'number') {
                        this.wins = d.wins;
                    }
                    if (typeof d.loses === 'number') {
                        this.loses = d.loses;
                    }
                })
                .catch(() => { /* 取不到就当没记录 */ });
        },
        saveRecord() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/save/' + APP_KEY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ best: this.best, wins: this.wins, loses: this.loses })
            }).catch(() => { /* 存不上就只留本次会话里的记录 */ });
        },
        /* ---------- 局面 ---------- */
        newGame() {
            const w = WORDS[Math.floor(Math.random() * WORDS.length)];
            this.word = w.w;
            this.wordCn = w.c;
            /* 26 个字母先都建好：Vue 2 里事后往对象上加属性不会触发重渲染，
             * 猜中的字母就显示不出来了 */
            const g = {};
            for (let i = 0; i < 26; i++) {
                g[String.fromCharCode(65 + i)] = '';
            }
            this.guessed = g;
            this.lives = MAX_LIVES;
            this.tipsUsed = 0;
            this.tipText = '';
            this.over = null;
            this.score = 0;
            this.kr = 0;
            this.kc = 0;
        },
        /* ---------- 猜字母 ---------- */
        guess(ch) {
            if (this.over || this.guessed[ch]) {
                return;
            }
            this.guessed[ch] = this.word.indexOf(ch) >= 0 ? 'hit' : 'miss';
            if (this.guessed[ch] === 'miss') {
                this.lives--;
                if (this.lives <= 0) {
                    this.lives = 0;
                    this.finish('lose');
                }
                return;
            }
            /* 猜对了：看看是不是全猜出来了 */
            for (let i = 0; i < this.word.length; i++) {
                if (this.guessed[this.word[i]] !== 'hit') {
                    return;
                }
            }
            this.finish('win');
        },
        useTip() {
            if (this.over || this.tipsUsed >= MAX_TIPS) {
                return;
            }
            this.tipsUsed++;
            this.tipText = this.wordCn;
        },
        finish(kind) {
            this.over = kind;
            if (kind === 'win') {
                this.score = this.lives * 10 + (this.tipsUsed === 0 ? 10 : 0);
                this.wins++;
                if (this.score > this.best) {
                    this.best = this.score;
                }
            } else {
                this.loses++;
            }
            this.saveRecord();
        },
        /* ---------- 画 ---------- */
        keyClass(k, ri, ci) {
            const cls = {};
            if (!this.over && ri === this.kr && ci === this.kc) {
                cls.cur = true;
            }
            if (k === '提示') {
                cls.tip = true;
                if (this.tipsUsed >= MAX_TIPS) {
                    cls.off = true;
                }
                return cls;
            }
            const g = this.guessed[k];
            if (g === 'hit') {
                cls.hit = true;
            } else if (g === 'miss') {
                cls.miss = true;
            }
            return cls;
        },
        moveCursor(dx, dy) {
            if (dy) {
                this.kr = Math.max(0, Math.min(this.keys.length - 1, this.kr + dy));
                this.kc = Math.min(this.kc, this.keys[this.kr].length - 1);
                return;
            }
            const row = this.keys[this.kr];
            this.kc = Math.max(0, Math.min(row.length - 1, this.kc + dx));
        },
        /* ---------- 按键 ---------- */
        handleKey(name) {
            if (this.over) {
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
                const k = this.keys[this.kr][this.kc];
                if (k === '提示') {
                    this.useTip();
                } else {
                    this.guess(k);
                }
                return true;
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
/* ---------- 猜单词 ----------
 *
 * 上面是单词（一格一个字母，没猜到的是下划线），下面是 26 个字母的屏幕键盘。
 * 屏幕键盘用方向键选、OK 猜——电视上没法敲字母，只能这样。
 */

.wglayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.wg-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 8vh;
    padding: 1.4vh 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.wg-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

.wg-info {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--ink-2);
}

.wg-info b {
    margin: 0 0.2vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

/* 单词：一格一个字母 */
.wg-word {
    position: absolute;
    top: 12vh;
    left: 0;
    right: 0;
    height: 10vh;
    display: flex;
    align-items: center;
    justify-content: center;
}

.wg-ch {
    width: 5.4vh;
    height: 8vh;
    margin: 0 0.5vh;
    box-sizing: border-box;
    border-bottom: 2px solid rgba(255, 255, 255, 0.22);
    text-align: center;
    font-family: var(--font-num);
    font-size: 22px;
    font-size: 4.6vh;
    line-height: 8vh;
    color: var(--ink-1);
}

.wg-ch.on {
    border-bottom-color: rgba(255, 255, 255, 0.5);
}

/* 状态行：机会、猜错的字母、提示 */
.wg-status {
    position: absolute;
    top: 23vh;
    left: 0;
    right: 0;
    height: 4vh;
    text-align: center;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}

.wg-dot {
    margin: 0 0.15vw;
    font-size: 13px;
    font-size: 1.35vw;
    color: #4ec9b0;
}

.wg-dot.dead {
    color: rgba(255, 255, 255, 0.2);
}

.wg-wrong {
    margin-left: 1.4vw;
    color: #e0605a;
}

.wg-tip {
    margin-left: 1.4vw;
    color: var(--ink-2);
}

/* 键盘：9 列 × 3 行 */
.wg-kbd {
    position: absolute;
    top: 31vh;
    left: 50%;
    margin-left: -45vh;
    width: 90vh;
}

.wg-row {
    height: 9vh;
    margin-bottom: 1.2vh;
    display: flex;
}

.wg-key {
    box-sizing: border-box;
    width: 9vh;
    height: 7.8vh;
    margin: 0 0.5vh;
    border: 1px solid var(--hairline);
    border-radius: 0.8vh;
    background: rgba(255, 255, 255, 0.05);
    color: var(--ink-2);
    text-align: center;
    line-height: 7.8vh;
    font-family: var(--font-num);
    font-size: 18px;
    font-size: 3.8vh;
}

.wg-key.tip {
    font-family: inherit;
    font-size: 12px;
    font-size: 1.25vw;
    color: #fab219;
}

.wg-key.tip.off {
    color: rgba(255, 255, 255, 0.2);
}

.wg-key.cur {
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.2);
    color: var(--ink-1);
}

.wg-key.hit {
    background: rgba(78, 201, 176, 0.18);
    border-color: rgba(78, 201, 176, 0.5);
    color: var(--ink-1);
}

.wg-key.miss {
    color: rgba(224, 96, 90, 0.75);
    text-decoration: line-through;
}

.wg-hint {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 1.6vh;
    text-align: center;
    font-size: 11px;
    font-size: 1.1vw;
    color: var(--ink-3);
    letter-spacing: 0.12em;
}

/* 结束：整屏压一层暗色，文字在正中 */
.wg-over {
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

.wg-over-title {
    font-size: 22px;
    font-size: 2.2vw;
    letter-spacing: 0.2em;
    color: var(--ink-1);
}

.wg-over-sub {
    margin-top: 1vw;
    font-size: 13px;
    font-size: 1.3vw;
    color: var(--ink-2);
}

.wg-over-hint {
    margin-top: 1.4vw;
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
}
</style>
