<template>
    <section class="applist" :class="{ on: open }">
        <div class="al-ambient" :style="ambientStyle"></div>
        <div class="al-dots"></div>

        <header class="al-top">
            <div>
                <div class="al-eyebrow">TV Dashboard</div>
                <h1 class="al-title">应用</h1>
            </div>
            <div class="al-clock">
                <div class="al-clock-time">{{ clockTime }}</div>
                <div class="al-clock-date">{{ clockDate }}</div>
            </div>
        </header>

        <div class="al-layout">
            <div class="al-grid">
                <div v-for="(a, i) in apps" :key="a.id" class="al-tile" :class="{ sel: i === index }"
                    :style="tileStyle(a)">
                    <span class="al-tile-icon" v-html="a.icon"></span>
                    <span class="al-tile-name">{{ a.name }}</span>
                </div>
            </div>

            <aside v-if="current" class="al-spot" :style="spotStyle">
                <div class="al-spot-icon" v-html="current.icon"></div>
                <div class="al-spot-name">{{ current.name }}</div>
                <div class="al-spot-cat">{{ current.cat }}</div>
                <div class="al-spot-desc">{{ current.desc }}</div>
                <div class="al-spot-open"><span class="al-key">OK</span>打开</div>
                <div class="al-spot-mark" v-html="current.icon"></div>
            </aside>
        </div>

        <footer class="al-hints">
            <div class="al-hint-group">
                <span><span class="al-key">↑↓←→</span>选择</span>
                <span><span class="al-key">OK</span>打开</span>
            </div>
            <div>共 {{ apps.length }} 个应用</div>
        </footer>
    </section>
</template>

<script>
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
}

export default {
    name: 'AppList',
    props: {
        apps: { type: Array, required: true },
        index: { type: Number, default: 0 },
        open: { type: Boolean, default: false }
    },
    data() {
        return {
            clockTime: '',
            clockDate: '',
            clockTimer: null
        };
    },
    computed: {
        current() {
            return this.apps[this.index] || this.apps[0] || null;
        },
        ambientStyle() {
            const a = this.current;
            if (!a || !a.rgb) {
                return {};
            }
            return {
                background: 'radial-gradient(circle at 16% 8%, rgba(' + a.rgb + ', 0.24), rgba(' + a.rgb + ', 0) 55%),' +
                    'radial-gradient(circle at 92% 96%, rgba(' + a.rgb + ', 0.10), rgba(' + a.rgb + ', 0) 50%)'
            };
        },
        spotStyle() {
            const a = this.current;
            return a ? { '--acc': a.accent, '--acc-rgb': a.rgb } : {};
        }
    },
    mounted() {
        this.tickClock();
        this.clockTimer = setInterval(this.tickClock, 1000);
    },
    beforeDestroy() {
        if (this.clockTimer) {
            clearInterval(this.clockTimer);
        }
    },
    methods: {
        tileStyle(a) {
            return { '--acc': a.accent, '--acc-rgb': a.rgb };
        },
        tickClock() {
            const d = new Date();
            this.clockTime = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
            this.clockDate = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEKDAYS[d.getDay()];
        }
    }
};
</script>

<style scoped>
/* ---------- 应用列表 ----------
 * 仪表盘按【下】进入：左边 5 列应用网格，右边当前应用的详情卡片，
 * 背景光晕跟着当前应用的主题色变。在视频层（z-index 20）下面、省电层上面。
 * 单位按 960x540 视口换算：1vw = 9.6px。
 */
.applist {
    --al-ink-1: #f0efec;
    --al-ink-2: rgba(240, 239, 236, 0.72);
    --al-ink-3: rgba(240, 239, 236, 0.48);
    --al-line: rgba(255, 255, 255, 0.09);
    --al-card: rgba(255, 255, 255, 0.045);

    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: none;
    background: var(--plane);
    color: var(--al-ink-1);
    z-index: 15;
}

.applist.on {
    display: block;
}

.al-ambient {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
}

.al-dots {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    opacity: 0.6;
    background-image: radial-gradient(rgba(255, 255, 255, 0.045) 1px, rgba(0, 0, 0, 0) 1px);
    background-size: 2.708vw 2.708vw;
}

.al-top {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 9.583vw;
    padding: 2.5vw 3.75vw 0 3.75vw;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
}

.al-eyebrow {
    font-size: 11px;
    font-size: 1.146vw;
    font-weight: 600;
    letter-spacing: 0.24em;
    color: var(--al-ink-3);
    text-transform: uppercase;
}

.al-title {
    font-size: 28px;
    font-size: 2.917vw;
    font-weight: 700;
    margin-top: 0.625vw;
    letter-spacing: 0.02em;
}

.al-clock {
    text-align: right;
}

.al-clock-time {
    font-family: var(--font-num);
    font-size: 30px;
    font-size: 3.125vw;
    font-weight: 600;
    line-height: 1;
}

.al-clock-date {
    margin-top: 0.625vw;
    font-size: 13px;
    font-size: 1.354vw;
    color: var(--al-ink-2);
}

.al-layout {
    position: absolute;
    top: 10.833vw;
    left: 3.75vw;
    right: 3.75vw;
    height: 37.5vw;
}

.al-grid {
    position: absolute;
    top: 0;
    left: 0;
    width: 70.833vw;
    height: 37.5vw;
    font-size: 0;
}

.al-tile {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    vertical-align: top;
    width: 12.917vw;
    height: 10.833vw;
    margin: 0 0.625vw 1.458vw 0.625vw;
    border: 1px solid var(--al-line);
    border-radius: 1.875vw;
    background: var(--al-card);
    color: var(--al-ink-2);
}

.al-tile-icon {
    width: 4.167vw;
    height: 4.167vw;
    border-radius: 1.25vw;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(var(--acc-rgb), 0.16);
    color: var(--acc);
}

.al-tile-icon >>> svg {
    width: 2.5vw;
    height: 2.5vw;
    display: block;
}

.al-tile-name {
    margin-top: 0.9375vw;
    font-size: 13px;
    font-size: 1.354vw;
    letter-spacing: 0.02em;
}

.al-tile.sel {
    color: var(--al-ink-1);
    border-color: var(--acc);
    background: linear-gradient(160deg, rgba(var(--acc-rgb), 0.30), rgba(var(--acc-rgb), 0.08));
    box-shadow: 0 1.458vw 3.125vw -1.25vw rgba(var(--acc-rgb), 0.6), 0 0 0 1px rgba(var(--acc-rgb), 0.4);
    transform: translateY(-0.208vw) scale(1.03);
}

.al-tile.sel .al-tile-icon {
    background: rgba(var(--acc-rgb), 0.28);
}

.al-spot {
    position: absolute;
    top: 0;
    right: 0;
    width: 19.583vw;
    height: 37.5vw;
    padding: 2.5vw 1.875vw 1.875vw 1.875vw;
    border-radius: 2.292vw;
    overflow: hidden;
    border: 1px solid var(--al-line);
    background: linear-gradient(180deg, rgba(var(--acc-rgb), 0.24), rgba(255, 255, 255, 0.03) 58%);
}

.al-spot-icon {
    width: 5.833vw;
    height: 5.833vw;
    border-radius: 1.667vw;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(var(--acc-rgb), 0.24);
    color: var(--acc);
    border: 1px solid rgba(var(--acc-rgb), 0.4);
}

.al-spot-icon >>> svg {
    width: 3.333vw;
    height: 3.333vw;
    display: block;
}

.al-spot-name {
    margin-top: 1.667vw;
    font-size: 22px;
    font-size: 2.292vw;
    font-weight: 700;
}

.al-spot-cat {
    display: inline-block;
    margin-top: 0.833vw;
    padding: 0.3125vw 0.9375vw;
    border-radius: 999px;
    font-size: 11px;
    font-size: 1.146vw;
    color: var(--al-ink-1);
    background: rgba(var(--acc-rgb), 0.24);
    border: 1px solid rgba(var(--acc-rgb), 0.4);
}

.al-spot-desc {
    margin-top: 1.458vw;
    font-size: 13px;
    font-size: 1.354vw;
    line-height: 1.65;
    color: var(--al-ink-2);
}

.al-spot-open {
    position: absolute;
    left: 1.875vw;
    bottom: 1.875vw;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--al-ink-1);
}

.al-spot-mark {
    position: absolute;
    right: -1.667vw;
    bottom: -1.25vw;
    width: 14.583vw;
    height: 14.583vw;
    color: var(--acc);
    opacity: 0.10;
    pointer-events: none;
}

.al-spot-mark >>> svg {
    width: 100%;
    height: 100%;
    display: block;
}

.al-hints {
    position: absolute;
    left: 3.75vw;
    right: 3.75vw;
    bottom: 1.667vw;
    height: 2.5vw;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-size: 1.25vw;
    color: var(--al-ink-2);
}

.al-hint-group > span {
    margin-right: 2.083vw;
}

.al-key {
    display: inline-block;
    min-width: 2.292vw;
    padding: 0.208vw 0.729vw;
    margin-right: 0.625vw;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-bottom-width: 2px;
    border-radius: 0.625vw;
    background: rgba(255, 255, 255, 0.06);
    font-family: var(--font-num);
    font-size: 11px;
    font-size: 1.146vw;
    font-weight: 600;
    color: var(--al-ink-1);
    text-align: center;
    letter-spacing: 0.04em;
}
</style>
