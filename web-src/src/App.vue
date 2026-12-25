<template>
    <div>
        <!-- 照片轮播当背景（照片来自服务器 /photos 目录） -->
        <div class="bg photo" id="bg">
            <div v-for="(p, i) in photos" :key="p.url" class="photo-slide" :class="{ on: i === slideIdx }"
                :style="photoStyle(p)"></div>
            <div class="photo-scrim"></div>
        </div>
        <div class="glow g1"></div>
        <div class="glow g2"></div>
        <div class="glow g3"></div>

        <header class="head">
            <span class="city">{{ weather.city || '--' }}</span>
            <span class="clock">{{ timeStr }}</span>
            <span class="date">{{ dateStr }}</span>
        </header>

        <main class="center">
            <div class="icon" v-html="weatherIcon"></div>
            <div class="hero">
                <span v-if="tempParts">{{ tempParts.sign }}{{ tempParts.intPart }}<template v-if="tempParts.frac"><span
                            class="dp"></span>{{ tempParts.frac }}</template></span>
                <span v-else>--</span>
                <sup>°C</sup>
            </div>
            <div class="word">{{ weather.weather || '--' }}</div>
            <div class="range">{{ trange }}</div>
        </main>

        <footer class="pills">
            <span class="pill">湿度<b>{{ humidityText }}</b></span>
            <span class="pill">风<b>{{ windText }}</b>km/h</span>
            <span class="pill">空气<b>{{ weather.aqiText || '--' }}</b></span>
            <span class="pill">PM2.5<b>{{ pm25Text }}</b></span>
            <span v-if="birthdayHtml" class="pill bday" v-html="birthdayHtml"></span>
            <span class="pill apps">▼ 应用</span>
        </footer>

        <!-- 应用列表：按【下】进入，视频是第一个 app -->
        <app-list :apps="apps" :index="appIndex" :open="appListOpen"></app-list>

        <!-- 当前打开的 app -->
        <component v-if="activeApp" :is="activeApp.component" ref="app"></component>

        <!-- 省电模式：0:00–6:00 默认进入，纯黑背景，只留一个很淡的时钟 -->
        <section class="psave" :class="{ on: psActive }">
            <div class="psave-clock">{{ psClockStr }}</div>
        </section>
    </div>
</template>

<script>
import AppList from './components/AppList.vue';
import { APPS } from './apps';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

// 预览用：地址带 ?mock=2026-08-12 时，把「今天」固定成那天
//（只影响时钟的日期和生日，时间还是真实时间；不带参数就正常）
const MOCK = (function () {
    const m = /[?&]mock=(\d{4})-(\d{2})-(\d{2})/.exec(location.search);
    return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
})();

// 背景照片暂时关掉（图片文件还留在 photos/ 里，改回 true 就恢复）
const SHOW_PHOTOS = false;

/* ---------- 省电模式参数 ----------
 * 默认 0:00–6:00：屏幕换成纯黑底（只留一个很淡的时钟），
 * 并停掉天气/生日的 10 分钟定时轮询。按任意键离开省电模式 10 分钟，
 * 10 分钟内没再按键、且还在时间段内，就再进去。
 * 视频播放时不进省电模式（按键/退出视频会重新计这 10 分钟）。
 */
const PS_START = 0;
const PS_END = 6;
const PS_WAKE_MS = 10 * 60 * 1000;

/* OK 按住多久算「长按」 */
const HOLD_MS = 600;

// 非响应式状态（单实例，放模块级就行）
let psWakeUntil = 0;
let pollTimers = [];

const KEYMAP = {
    ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
    Enter: 'CENTER', ' ': 'CENTER', Escape: 'BACK',
    /* 电脑上没遥控器，用键盘补上「播放键」和「长按 OK」：
       P = 播放/暂停键（换块、插旗…），F = 长按 OK（翻转、暂停…） */
    p: 'PLAY_PAUSE', P: 'PLAY_PAUSE', MediaPlayPause: 'PLAY_PAUSE',
    f: 'LONG_CENTER', F: 'LONG_CENTER'
};

/* ---------- 天气图标：发丝线单色图标 ---------- */
const ICONS = {
    sun: '<svg viewBox="0 0 64 64" fill="none">' +
        '<circle cx="32" cy="32" r="11" stroke="#f0efec" stroke-width="2" opacity="0.85"/>' +
        '<path d="M32 12v-6M32 58v-6M12 32H6M58 32h-6M18 18l-4-4M50 50l-4-4M46 18l4-4M14 50l4-4"' +
        ' stroke="#fab219" stroke-width="2" stroke-linecap="round" opacity="0.75"/></svg>',
    cloud: '<svg viewBox="0 0 64 64" fill="none">' +
        '<path d="M18 44H46a8 8 0 0 0 2.5-15.5A13 13 0 0 0 24 25a10 10 0 0 0-6 19z"' +
        ' stroke="#dbe7ff" stroke-width="2" stroke-linejoin="round" opacity="0.85"/></svg>',
    rain: '<svg viewBox="0 0 64 64" fill="none">' +
        '<path d="M18 44H46a8 8 0 0 0 2.5-15.5A13 13 0 0 0 24 25a10 10 0 0 0-6 19z"' +
        ' stroke="#dbe7ff" stroke-width="2" stroke-linejoin="round" opacity="0.85"/>' +
        '<path d="M26 46.5l-1.4 3.6M34 46.5l-1.4 3.6M42 46.5l-1.4 3.6" stroke="#9fd0ff" stroke-width="2.2"' +
        ' stroke-linecap="round" opacity="0.75"/></svg>',
    snow: '<svg viewBox="0 0 64 64" fill="none">' +
        '<path d="M18 44H46a8 8 0 0 0 2.5-15.5A13 13 0 0 0 24 25a10 10 0 0 0-6 19z"' +
        ' stroke="#dbe7ff" stroke-width="2" stroke-linejoin="round" opacity="0.85"/>' +
        '<path d="M25 47v4M23 49h4M39 47v4M37 49h4" stroke="#cfeaff" stroke-width="1.8" stroke-linecap="round"' +
        ' opacity="0.75"/></svg>'
};

function iconFor(code) {
    if (code === 0 || code === 1) {
        return ICONS.sun;
    }
    if (code === 2 || code === 3 || code === 45 || code === 48) {
        return ICONS.cloud;
    }
    if (code >= 71 && code <= 77) {
        return ICONS.snow;
    }
    if (code >= 85 && code <= 86) {
        return ICONS.snow;
    }
    if (code >= 51) {
        return ICONS.rain;
    }
    return ICONS.cloud;
}

const BDAY_ICON = '<svg class="bday-icon" viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" ' +
    'stroke-linejoin="round">' +
    '<path d="M3 20h18M5 20v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4"/>' +
    '<path d="M8 13V9.5M12 13V8M16 13v-3.5"/>' +
    '<circle cx="8" cy="7.6" r="1.1"/><circle cx="12" cy="6.2" r="1.1"/><circle cx="16" cy="8.2" r="1.1"/>' +
    '</svg>';

function pad(n) {
    return n < 10 ? '0' + n : '' + n;
}

export default {
    name: 'App',
    components: { AppList },
    data() {
        return {
            now: new Date(),
            weather: {
                city: '--',
                temperature: null,
                weather: '--',
                code: null,
                tempMax: null,
                tempMin: null,
                humidity: null,
                wind: null,
                aqiText: '--',
                pm25: null
            },
            birthdays: [],
            psActive: false,
            photos: [],
            slideIdx: 0,
            apps: APPS,
            appIndex: 0,
            appListOpen: false,
            activeApp: null
        };
    },
    computed: {
        timeStr() {
            return pad(this.now.getHours()) + ':' + pad(this.now.getMinutes());
        },
        psClockStr() {
            return this.timeStr;
        },
        dateStr() {
            let d = this.now;
            if (MOCK) {
                const m = MOCK.split('-');
                d = new Date(Number(m[0]), Number(m[1]) - 1, Number(m[2]), this.now.getHours(), this.now.getMinutes(), this.now.getSeconds());
            }
            return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEKDAYS[d.getDay()];
        },
        /* 大字号下字体里的句点会渲染成方块（电视和 Windows 都一样），
         * 所以小数点用 CSS 画的圆点，不依赖字体字形。 */
        tempParts() {
            const t = this.weather.temperature;
            if (t === null || t === undefined || isNaN(t)) {
                return null;
            }
            const n = Number(t);
            const sign = n < 0 ? '-' : '';
            let intPart = Math.floor(Math.abs(n));
            let frac = Math.round((Math.abs(n) - intPart) * 10);
            if (frac === 10) {
                intPart += 1;
                frac = 0;
            }
            return { sign: sign, intPart: intPart, frac: frac };
        },
        trange() {
            const w = this.weather;
            if (w.tempMax !== null && w.tempMax !== undefined && w.tempMin !== null && w.tempMin !== undefined) {
                return this.num(w.tempMin, 1) + ' - ' + this.num(w.tempMax, 1) + '°C';
            }
            return '--';
        },
        weatherIcon() {
            if (this.weather.code === null || this.weather.code === undefined) {
                return '';
            }
            return iconFor(this.weather.code);
        },
        humidityText() {
            return this.num(this.weather.humidity, 0) + '%';
        },
        windText() {
            return this.num(this.weather.wind, 1);
        },
        pm25Text() {
            return this.num(this.weather.pm25, 1);
        },
        birthdayHtml() {
            if (!this.birthdays.length) {
                return '';
            }
            const names = this.birthdays.map((b) => (
                b.kind === 'anniversary' ? b.name : b.name + '的生日'
            ));
            return BDAY_ICON + names.join(' · ');
        }
    },
    created() {
        psWakeUntil = 0;
        pollTimers = [];
    },
    mounted() {
        this.tick();
        this._tickTimer = setInterval(this.tick, 1000);
        this.checkPowerSave();
        if (!this.psActive) {
            this.loadWeather();
            this.loadBirthdays();
            this.startPolling();
        }
        this.loadPhotos();

        // APK 宿主接口：按键先过省电模式（在省电模式里任意键只负责唤醒），再走应用路由
        // repeat：true 表示这是按住不放自动重复的那一下（遥控器会一直重复发）
        window.tvKey = (name, repeat) => {
            this.pressKey(name, repeat);
        };
        window.tvKeyUp = (name) => {
            /* 新版 APK 会在松手时再送一次，用来分辨「按一下」和「长按」 */
            if (name === 'CENTER') {
                this.endHold();
            }
        };
        window.tvBack = () => {
            if (this.psOnKey()) {
                return '1';
            }
            return this.routeBack();
        };

        // 浏览器里直接调试用键盘；电视上由 APK 调 window.tvKey / tvBack
        if (!window.__tvHost) {
            this._onKeyDown = (e) => {
                const name = KEYMAP[e.key];
                if (!name) {
                    if (this.psOnKey()) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                    return;
                }
                if (this.psOnKey()) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                e.preventDefault();
                if (name === 'BACK') {
                    this.routeBack();
                } else {
                    /* P / F 是「一下一下」的动作，按住不放不要连着发 */
                    if (e.repeat && (name === 'PLAY_PAUSE' || name === 'LONG_CENTER')) {
                        return;
                    }
                    this.pressKey(name, e.repeat);
                }
            };
            this._onKeyUp = (e) => {
                const name = KEYMAP[e.key];
                if (name === 'CENTER') {
                    this.endHold();
                }
            };
            document.addEventListener('keydown', this._onKeyDown, true);
            document.addEventListener('keyup', this._onKeyUp, true);
        }
    },
    beforeDestroy() {
        clearInterval(this._tickTimer);
        this.stopPolling();
        this.clearHold();
        if (this._onKeyDown) {
            document.removeEventListener('keydown', this._onKeyDown, true);
        }
        if (this._onKeyUp) {
            document.removeEventListener('keyup', this._onKeyUp, true);
        }
    },
    methods: {
        /* ---------- 长按 OK ---------- */
        /* 电视上的遥控器不一定有「播放/暂停」键，所以给 OK 加长按：
           押到 HOLD_MS 以上算长按（送 LONG_CENTER），松得快就是普通按一下（送 CENTER）。
           要分辨长按必须知道松手的时间，所以：
             - 浏览器里直接用 keyup
             - 电视上要新版 APK：它在松手时再送一次 window.tvKeyUp，并注入 window.__tvHold
           老 APK 没有 keyup，按键照旧立刻生效，行为不变。
           按住不放时遥控器（和浏览器）会一直重复发 keydown，这些重复要忽略，
           否则长按会被触发好几次（插旗 → 取消旗）。 */
        holdOn() {
            return !window.__tvHost || !!window.__tvHold;
        },
        pressKey(name, repeat) {
            if (this.psOnKey()) {
                this.clearHold();
                return;
            }
            if (name === 'CENTER' && this.holdOn()) {
                this.startHold(repeat);
                return;
            }
            this.routeKey(name);
        },
        startHold(repeat) {
            if (repeat) {
                return;                 // 按住不放时自动重复的那一下，忽略
            }
            this.clearHold();          // 一次新的按下：把上次没收尾的定时器清掉
            this._holdLong = setTimeout(() => {
                this._holdLong = null;
                this.routeKey('LONG_CENTER');
            }, HOLD_MS);
        },
        endHold() {
            if (!this._holdLong) {
                return;                 // 已经判过长按了
            }
            this.clearHold();
            this.routeKey('CENTER');
        },
        clearHold() {
            if (this._holdLong) {
                clearTimeout(this._holdLong);
                this._holdLong = null;
            }
        },
        num(v, digits) {
            if (v === null || v === undefined || isNaN(v)) {
                return '--';
            }
            return Number(v).toFixed(digits === undefined ? 1 : digits);
        },
        tick() {
            this.now = new Date();
            this.checkPowerSave();
        },
        /* ---------- 省电模式 ---------- */
        inPsWindow(d) {
            return d.getHours() >= PS_START && d.getHours() < PS_END;
        },
        stopPolling() {
            for (let i = 0; i < pollTimers.length; i++) {
                clearInterval(pollTimers[i]);
            }
            pollTimers = [];
        },
        startPolling() {
            this.stopPolling();
            if (typeof fetch !== 'function') {
                return;
            }
            pollTimers.push(setInterval(this.loadWeather, 10 * 60 * 1000));
            pollTimers.push(setInterval(this.loadBirthdays, 10 * 60 * 1000));
        },
        applyPowerSave(on) {
            if (on === this.psActive) {
                return;
            }
            this.psActive = on;
            if (document.body) {
                document.body.className = on ? 'powersave' : '';
            }
            if (on) {
                this.stopPolling();
            } else {
                this.startPolling();
                // 刚醒过来：数据可能停在半夜，马上拉一次
                this.loadWeather();
                this.loadBirthdays();
            }
        },
        isPlaying() {
            const ref = this.$refs.app;
            return !!(ref && ref.isPlaying && ref.isPlaying());
        },
        checkPowerSave() {
            const should = this.inPsWindow(new Date()) && Date.now() >= psWakeUntil;
            if (should && !this.psActive && this.isPlaying()) {
                return;
            }
            this.applyPowerSave(should);
        },
        // 按键：如果在省电模式就唤醒（10 分钟）并吃掉这一下按键；否则只把 10 分钟重新计时
        psOnKey() {
            const was = this.psActive;
            if (this.inPsWindow(new Date())) {
                psWakeUntil = Date.now() + PS_WAKE_MS;
                if (was) {
                    this.applyPowerSave(false);
                }
            }
            return was;
        },
        /* ---------- 应用宿主 ---------- */
        routeKey(name) {
            const ref = this.$refs.app;
            if (this.activeApp) {
                if (ref && ref.handleKey && ref.handleKey(name)) {
                    return;
                }
                return;
            }
            if (this.appListOpen) {
                const len = this.apps.length;
                if (!len) {
                    return;
                }
                // 每行 5 个（和 AppList.vue 的 59vw 宽度对应），左右在本行内绕圈，上下换行（保持列，末行短就靠到最后一个）
                const COLS = 5;
                const rows = Math.ceil(len / COLS);
                const row = Math.floor(this.appIndex / COLS);
                const col = this.appIndex % COLS;
                if (name === 'LEFT' || name === 'RIGHT') {
                    const start = row * COLS;
                    const n = Math.min(start + COLS, len) - start;
                    this.appIndex = start + (col + (name === 'RIGHT' ? 1 : -1) + n) % n;
                } else if (name === 'UP' || name === 'DOWN') {
                    const nr = (row + (name === 'DOWN' ? 1 : -1) + rows) % rows;
                    const start = nr * COLS;
                    this.appIndex = Math.min(start + col, Math.min(start + COLS, len) - 1);
                } else if (name === 'CENTER' || name === 'PLAY_PAUSE') {
                    this.openApp(this.apps[this.appIndex]);
                }
                return;
            }
            // 仪表盘上按【下】进应用列表
            if (name === 'DOWN') {
                this.appIndex = 0;
                this.appListOpen = true;
            }
        },
        routeBack() {
            const ref = this.$refs.app;
            if (this.activeApp) {
                if (ref && ref.handleBack && ref.handleBack()) {
                    return '1';
                }
                // app 不消费就退回应用列表
                this.activeApp = null;
                this.appListOpen = true;
                return '1';
            }
            if (this.appListOpen) {
                this.appListOpen = false;
                return '1';
            }
            return '0';
        },
        openApp(app) {
            if (!app) {
                return;
            }
            this.appListOpen = false;
            this.activeApp = app;
        },
        /* ---------- 天气 ---------- */
        applyWeather(d) {
            if (!d) {
                return;
            }
            this.weather = {
                city: d.city || '--',
                temperature: d.temperature,
                weather: d.weather || '--',
                code: d.code,
                tempMax: d.tempMax,
                tempMin: d.tempMin,
                humidity: d.humidity,
                wind: d.wind,
                aqiText: d.aqiText || '--',
                pm25: d.pm25
            };
        },
        loadWeather() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/weather')
                .then((r) => r.json())
                .then((d) => {
                    if (!d || d.error) {
                        throw new Error('接口返回错误');
                    }
                    this.applyWeather(d);
                })
                .catch(() => {
                    this.weather.weather = '取不到天气数据';
                });
        },
        /* ---------- 生日 ---------- */
        loadBirthdays() {
            if (typeof fetch !== 'function') {
                return;
            }
            fetch('/api/birthdays' + (MOCK ? '?mock=' + MOCK : ''))
                .then((r) => r.json())
                .then((list) => {
                    this.birthdays = Array.isArray(list) ? list : [];
                })
                .catch(() => {
                    this.birthdays = [];
                });
        },
        /* ---------- 照片轮播（暂时关闭） ---------- */
        photoStyle(p) {
            return { backgroundImage: 'url("' + p.url + '")' };
        },
        loadPhotos() {
            if (!SHOW_PHOTOS || typeof fetch !== 'function') {
                return;
            }
            fetch('/api/photos')
                .then((r) => r.json())
                .then((list) => {
                    if (list && list.length) {
                        this.photos = list;
                        this.slideIdx = 0;
                        this._photoTimer = setInterval(() => {
                            this.slideIdx = (this.slideIdx + 1) % this.photos.length;
                        }, 6000);
                    }
                })
                .catch(() => { /* 没照片就算了，只留光晕 */ });
        }
    }
};
</script>

<style scoped>

/* ---------- 照片轮播（背景） ---------- */
.photo {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--plane);
}

.photo-slide {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    transform: scale(1.06);
    transition: opacity 0.9s ease;
    background-size: cover;
    background-position: center;
}

.photo-slide.on {
    opacity: 1;
    animation: kenburns 6s linear forwards;
}

@keyframes kenburns {
    from {
        transform: scale(1.06);
    }

    to {
        transform: scale(1);
    }
}

/* 暗蒙版：中心压暗保证主角数字清楚，四周留出照片 */
.photo-scrim {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background:
        radial-gradient(58% 52% at 50% 52%, rgba(11, 13, 18, 0.70) 0%, rgba(11, 13, 18, 0.28) 72%, rgba(11, 13, 18, 0) 100%),
        linear-gradient(180deg, rgba(11, 13, 18, 0.68) 0%, rgba(11, 13, 18, 0.76) 55%, rgba(11, 13, 18, 0.94) 100%);
}

/* ---------- 环境光晕 ---------- */
.glow {
    position: absolute;
    border-radius: 50%;
}

.g1 {
    top: -34vw;
    left: -10vw;
    width: 74vw;
    height: 74vw;
    background: radial-gradient(closest-side, rgba(57, 135, 229, 0.34) 0%, rgba(57, 135, 229, 0) 100%);
    animation: drift1 12s ease-in-out infinite alternate;
}

.g2 {
    top: 6vw;
    right: -24vw;
    width: 64vw;
    height: 64vw;
    background: radial-gradient(closest-side, rgba(123, 63, 228, 0.26) 0%, rgba(123, 63, 228, 0) 100%);
    animation: drift2 14s ease-in-out infinite alternate;
}

.g3 {
    bottom: -36vw;
    left: 20vw;
    width: 70vw;
    height: 70vw;
    background: radial-gradient(closest-side, rgba(12, 163, 12, 0.16) 0%, rgba(12, 163, 12, 0) 100%);
    animation: drift3 11s ease-in-out infinite alternate;
}

@keyframes drift1 {
    from {
        transform: translate3d(0, 0, 0);
    }

    to {
        transform: translate3d(14vw, 6vw, 0);
    }
}

@keyframes drift2 {
    from {
        transform: translate3d(0, 0, 0);
    }

    to {
        transform: translate3d(-12vw, 10vw, 0);
    }
}

@keyframes drift3 {
    from {
        transform: translate3d(0, 0, 0);
    }

    to {
        transform: translate3d(-8vw, -8vw, 0);
    }
}

/* ---------- 顶栏：城市 / 时钟 / 日期 ---------- */
.head {
    position: absolute;
    top: 2.4vw;
    left: 2.8vw;
    right: 2.8vw;
    display: flex;
    align-items: baseline;
}

.city {
    font-size: 11px;
    font-size: 1.15vw;
    letter-spacing: 0.42em;
    color: var(--ink-3);
}

.clock {
    margin-left: auto;
    font-family: var(--font-num);
    font-size: 34px;
    font-size: 3.6vw;
    font-weight: 300;
    color: var(--ink-1);
}

.date {
    margin-left: 1vw;
    font-size: 14px;
    font-size: 1.5vw;
    color: var(--ink-3);
}

/* ---------- 中心：图标 + 气温 + 天气 ---------- */
.center {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding-bottom: 5vw;
    text-align: center;
}

.icon {
    margin-bottom: 2.2vw;
    height: 9.5vw;
}

.icon >>> svg {
    width: 9.5vw;
    height: 9.5vw;
}

.hero {
    font-family: var(--font-num);
    font-size: 90px;
    font-size: 11vw;
    font-weight: 200;
    line-height: 1;
    letter-spacing: -0.02em;
    color: var(--ink-1);
}

.hero sup {
    font-size: 27px;
    font-size: 2.8vw;
    font-weight: 300;
    vertical-align: super;
    color: var(--ink-2);
}

/* 大字号下字体里的句点会变成方块，小数点自己用 CSS 画一个圆点 */
.dp {
    display: inline-block;
    width: 0.10em;
    height: 0.10em;
    border-radius: 50%;
    background: currentColor;
    margin: 0 0.05em;
    vertical-align: baseline;
}

.word {
    margin-top: 0.9vw;
    font-size: 17px;
    font-size: 1.7vw;
    font-weight: 300;
    letter-spacing: 0.5em;
    text-indent: 0.5em;
    color: var(--ink-2);
}

/* 最高 / 最低气温，在天气词下面一行 */
.range {
    margin-top: 0.8vw;
    font-family: var(--font-num);
    font-size: 11px;
    font-size: 1.1vw;
    color: var(--ink-2);
    letter-spacing: 0.08em;
}

/* ---------- 底部指标胶囊 ---------- */
.pills {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 2.8vw;
    text-align: center;
}

.pill {
    display: inline-block;
    margin: 0 0.45vw;
    padding: 0.85vw 1.5vw;
    border: 1px solid var(--hairline);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.05);
    font-size: 12px;
    font-size: 1.2vw;
    color: var(--ink-3);
    letter-spacing: 0.04em;
    white-space: nowrap;
}

.pill b {
    margin-left: 0.45vw;
    font-family: var(--font-num);
    font-weight: 400;
    color: var(--ink-1);
}

/* 状态点：颜色只落在标记上，文字保持墨色 */
.dot {
    display: inline-block;
    width: 0.62vw;
    height: 0.62vw;
    margin-right: 0.45vw;
    border-radius: 50%;
    vertical-align: middle;
    background: var(--ink-2);
}

.dot-good {
    background: var(--good);
}

.dot-warn {
    background: var(--warn);
}

/* 生日图标 */
.pill >>> .bday-icon {
    width: 1.5vw;
    height: 1.5vw;
    margin-right: 0.5vw;
    vertical-align: middle;
}

.pill >>> .bday-icon path,
.pill >>> .bday-icon circle {
    stroke: var(--accent);
}


/* ---------- 省电模式 ----------
 * 0:00–6:00 进入：纯黑背景（最省电、夜间不刺眼），只留一个很淡的时钟。
 * 盖在视频层（z-index 20）上面。
 */
.psave {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: none;
    background: #000;
    z-index: 30;
}

.psave.on {
    display: block;
}

.psave-clock {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: var(--font-num);
    font-size: 72px;
    font-size: 9vw;
    font-weight: 200;
    color: rgba(255, 255, 255, 0.28);
    letter-spacing: 0.04em;
}
</style>
