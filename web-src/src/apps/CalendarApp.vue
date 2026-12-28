<template>
    <section class="clayer on">
        <div class="chead">
            <span class="ctitle">{{ month }} 月</span>
            <span class="cyear">{{ year }} 年</span>
            <span class="chint">▲ 上个月　▼ 下个月　OK 回到本月</span>
        </div>

        <div class="clgrid">
            <div class="cl-wd" v-for="w in weekHeader" :key="w">{{ w }}</div>
            <div v-for="(c, i) in cells" :key="'c' + i" class="cl-cell" :class="c.cls">
                <div class="cl-top">
                    <span class="cl-num">{{ c.d }}</span>
                    <span class="cl-lunar" v-if="c.lunar">{{ c.lunar }}</span>
                </div>
                <div class="cl-items">
                    <div v-for="(it, k) in c.items.slice(0, 2)" :key="k" class="cl-item" :class="it.kind">
                        <i class="cl-dot"></i>{{ it.name }}
                    </div>
                    <div v-if="c.items.length > 2" class="cl-item more">还有 {{ c.items.length - 2 }} 项</div>
                </div>
            </div>
        </div>

        <div v-if="error" class="cl-error">{{ error }}</div>
    </section>
</template>

<script>
/* 日历 app：整月月视图，标出生日、纪念日、法定节假日和调休上班日。
 *
 * 【上】上一月，【下】下一月。
 * 数据来自服务器 /api/calendar?year=&month=（生日/纪念日/节假日 + 农历都在服务端算好）。
 */
export default {
    name: 'CalendarApp',
    data() {
        const now = new Date();
        return {
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            raw: [],               // 服务器给的 42 格（含上/下个月的补位）
            weekHeader: ['日', '一', '二', '三', '四', '五', '六'],
            error: ''
        };
    },
    computed: {
        /* 服务器已经排好 42 格，这里只加样式类 */
        cells() {
            const today = new Date();
            return this.raw.map((d) => {
                const cls = [];
                if (d.out) {
                    cls.push('out');
                }
                if (d.wd === 0 || d.wd === 6) {
                    cls.push('weekend');
                }
                if (d.items.some((it) => it.kind === 'holiday')) {
                    cls.push('holiday');
                }
                if (d.items.some((it) => it.kind === 'workday')) {
                    cls.push('workday');
                }
                if (!d.out && d.d === today.getDate() && this.month === today.getMonth() + 1 &&
                    this.year === today.getFullYear()) {
                    cls.push('today');
                }
                return {
                    d: d.d,
                    // 平时不写农历；只有有人按农历过生日那天才标出来
                    lunar: d.items.some((it) => it.lunar) ? d.lunar : '',
                    items: d.items,
                    cls: cls.join(' ')
                };
            });
        }
    },
    mounted() {
        this.load();
    },
    methods: {
        load() {
            this.error = '';
            const url = '/api/calendar?year=' + this.year + '&month=' + this.month;
            fetch(url).then((r) => {
                if (!r.ok) {
                    throw new Error('HTTP ' + r.status);
                }
                return r.json();
            }).then((data) => {
                this.raw = data.cells || [];
            }).catch((err) => {
                this.error = '日历加载失败：' + (err && err.message ? err.message : err);
            });
        },
        shift(delta) {
            let m = this.month + delta;
            let y = this.year;
            if (m < 1) {
                m = 12;
                y -= 1;
            } else if (m > 12) {
                m = 1;
                y += 1;
            }
            this.month = m;
            this.year = y;
            this.load();
        },
        /* OK：回到今天所在的月份 */
        goToday() {
            const now = new Date();
            const y = now.getFullYear();
            const m = now.getMonth() + 1;
            if (this.year !== y || this.month !== m) {
                this.year = y;
                this.month = m;
                this.load();
            }
        },
        handleKey(name) {
            if (name === 'UP') {
                this.shift(-1);
                return true;
            }
            if (name === 'DOWN') {
                this.shift(1);
                return true;
            }
            if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                this.goToday();
                return true;
            }
            return true;      // 左右在这个 app 里不做事，但吃掉，别漏给下层
        }
    }
};
</script>

<style scoped>
/* ---------- 日历层 ----------
 *
 * 960x540 的视口：上面一条标题，下面 7 列 × 6 行。
 * 颜色：放假=红、调休上班=橙、生日=青、纪念日=紫。
 */

.clayer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: var(--plane);
    z-index: 20;
}

.chead {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.4vw;
    padding: 1.5vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.ctitle {
    font-size: 20px;
    font-size: 2.1vw;
    color: var(--ink-1);
}

.cyear {
    margin-left: 0.6vw;
    font-size: 13px;
    font-size: 1.25vw;
    color: var(--ink-3);
}

.clunar {
    margin-left: 1vw;
    font-size: 12px;
    font-size: 1.1vw;
    color: var(--ink-3);
}

.chint {
    margin-left: auto;
    font-size: 12px;
    font-size: 1.15vw;
    color: var(--ink-3);
}

.clgrid {
    position: absolute;
    top: 5.8vw;
    left: 1.4vw;
    right: 1.4vw;
    /* 高度跟着内容走：表格固定 6 行，用四边定位撑出来的多余高度会让左边框在表格下方多出一截 */
    height: auto;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    /* 表格框：外框的左边和上边在这里，其余三边由格子自己的右/下边框补上 */
    border-left: 1px solid var(--cl-line);
    border-top: 1px solid var(--cl-line);
}

/* 七列等宽。用 calc 避免 1/7 的四舍五入把最后一列挤到下一行 */
.cl-wd,
.cl-cell {
    width: calc(100% / 7);
}

.cl-wd {
    height: 2.1vw;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-size: 1.05vw;
    color: var(--ink-3);
    border-right: 1px solid var(--cl-line);
    border-bottom: 1px solid var(--cl-line);
}

.cl-cell {
    height: 6.9vw;
    padding: 0.3vw 0.4vw;
    overflow: hidden;
    border-right: 1px solid var(--cl-line);
    border-bottom: 1px solid var(--cl-line);
    /* 格子里的内容（日期号 + 事件）整体垂直居中 */
    display: flex;
    flex-direction: column;
    justify-content: center;
}

.cl-top {
    display: flex;
    align-items: baseline;
    justify-content: center;
}

.cl-num {
    font-size: 15px;
    font-size: 1.5vw;
    color: var(--ink-1);
}

.cl-cell.weekend .cl-num {
    color: var(--ink-3);
}

.cl-cell.holiday .cl-num {
    color: #e0605a;
}

.cl-cell.workday .cl-num {
    color: #fab219;
}

.cl-cell.today .cl-num {
    color: var(--accent);
    font-weight: 700;
    text-decoration: underline;
}

/* 上个月 / 下个月的补位日子：整体压成灰色（写在状态色之后，压得住它们） */
.cl-cell.out .cl-num {
    color: rgba(255, 255, 255, 0.28);
}

.cl-cell.out .cl-lunar {
    color: rgba(255, 255, 255, 0.18);
}

.cl-cell.out .cl-items {
    opacity: 0.45;
}

.cl-lunar {
    margin-left: 0.35vw;
    font-size: 10px;
    font-size: 0.85vw;
    color: var(--ink-3);
}

.cl-items {
    margin-top: 0.15vw;
    text-align: center;
}

.cl-item {
    font-size: 10px;
    font-size: 0.8vw;
    line-height: 1.45;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.cl-dot {
    display: inline-block;
    width: 0.34vw;
    height: 0.34vw;
    margin-right: 0.25vw;
    border-radius: 0.17vw;
    background: var(--ink-3);
    vertical-align: middle;
}

.cl-item.holiday .cl-dot {
    background: #e0605a;
}

.cl-item.workday .cl-dot {
    background: #fab219;
}

.cl-item.birthday .cl-dot {
    background: #4ec9b0;
}

.cl-item.anniversary .cl-dot {
    background: #b48ce8;
}

.cl-item.more {
    color: var(--ink-3);
}

.cl-error {
    position: absolute;
    left: 2.6vw;
    bottom: 1.4vw;
    font-size: 12px;
    font-size: 1.15vw;
    color: #e0605a;
}
</style>
