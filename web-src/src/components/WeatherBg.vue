<template>
    <div class="wbg">
        <div ref="host" class="wbg-host"></div>
        <!-- 中间压暗，白天晴空太亮，不然上面的白色大字看不清 -->
        <div class="wbg-scrim"></div>
    </div>
</template>

<script>
/* 天气背景：@cos-design/weather-background（MIT）画的 canvas 场景。
 *
 * 场景完全由服务器给的天气数据决定，不用浏览器自己去联网：
 *   code = WMO 天气码（/api/weather 里的 code）
 *   wind = 风速 km/h
 *   server-time = 服务器给的当地时刻（/api/weather 的 updated，如 "2026-12-28T23:45"）
 * 昼夜不能信电视自己的时钟：电视时区/时间可能不对（电脑正常、电视显示白天），
 * 所以用服务器时刻起算，按经过的分钟数往后走。
 *
 * 省电模式下把整个控制器销毁，动画和 rAF 一起停掉，恢复时重建。
 */
import {
    createWeatherBackground,
    mapWmoCodeToWeatherType,
    rainLevelFromWmo,
    snowLevelFromWmo,
    fogLevelFromWmo,
    hailLevelFromWmo,
    kmhToWindLevel
} from '../vendor/weather-background.js';

export default {
    name: 'WeatherBg',
    props: {
        code: { type: Number, default: null },
        wind: { type: Number, default: null },
        serverTime: { type: String, default: '' },
        debugWeather: { type: Object, default: null },
        paused: { type: Boolean, default: false }
    },
    data() {
        return {
            ctrl: null,
            timer: 0,
            timeBaseMin: null,
            timeBaseAt: 0
        };
    },
    watch: {
        code() {
            this.apply();
        },
        wind() {
            this.apply();
        },
        debugWeather() {
            this.apply();
        },
        serverTime(v) {
            if (this.setServerTime(v)) {
                this.applyTime();
            }
        },
        paused(on) {
            if (on) {
                this.destroyCtrl();
            } else {
                this.createCtrl();
            }
        }
    },
    mounted() {
        this.setServerTime(this.serverTime);
        this.createCtrl();
        // 场景里的时间是建场那一刻定死的，推进时间要重建场景，
        // 所以每 10 分钟喂一次新的时刻，让太阳/月亮慢慢走位
        this.timer = setInterval(this.applyTime, 10 * 60 * 1000);
    },
    beforeDestroy() {
        clearInterval(this.timer);
        this.destroyCtrl();
    },
    methods: {
        createCtrl() {
            if (this.ctrl || this.paused) {
                return;
            }
            const host = this.$refs.host;
            if (!host) {
                return;
            }
            this.ctrl = createWeatherBackground(host, this.options());
        },
        destroyCtrl() {
            if (this.ctrl) {
                this.ctrl.destroy();
                this.ctrl = null;
            }
        },
        /* 解析服务器时刻 "YYYY-MM-DDTHH:mm"（当地时区），只取 HH:mm 当基准 */
        setServerTime(v) {
            const m = typeof v === 'string' ? v.match(/T(\d{1,2}):(\d{2})/) : null;
            if (!m) {
                return false;
            }
            const h = Number(m[1]);
            const mi = Number(m[2]);
            if (h > 23 || mi > 59) {
                return false;
            }
            this.timeBaseMin = h * 60 + mi;
            this.timeBaseAt = Date.now();
            return true;
        },
        /* 当前时刻，格式 HH:mm：以服务器时刻为基准，加上经过的分钟数 */
        nowHm() {
            let total;
            if (this.timeBaseMin !== null) {
                total = this.timeBaseMin + Math.floor((Date.now() - this.timeBaseAt) / 60000);
                total = ((total % 1440) + 1440) % 1440;
            } else {
                const d = new Date();
                total = d.getHours() * 60 + d.getMinutes();
            }
            const h = Math.floor(total / 60);
            const m = total % 60;
            return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
        },
        options() {
            const o = {
                fill: true,
                live: false,
                time: this.nowHm()
            };
            if (this.debugWeather && this.debugWeather.weather) {
                /* 调试：强制指定天气，等级用库里的默认值 */
                const d = this.debugWeather;
                o.weather = d.weather;
                if (d.rainLevel) {
                    o.rainLevel = d.rainLevel;
                }
                if (d.snowLevel) {
                    o.snowLevel = d.snowLevel;
                }
                if (d.hailLevel) {
                    o.hailLevel = d.hailLevel;
                }
                if (d.fogLevel) {
                    o.fogLevel = d.fogLevel;
                }
                if (d.smogLevel) {
                    o.smogLevel = d.smogLevel;
                }
                if (d.windLevel) {
                    o.windLevel = d.windLevel;
                }
                return o;
            }
            const c = this.code;
            if (c !== null && c !== undefined && !isNaN(c)) {
                o.weather = mapWmoCodeToWeatherType(c);
                o.rainLevel = rainLevelFromWmo(c);
                o.snowLevel = snowLevelFromWmo(c);
                o.fogLevel = fogLevelFromWmo(c);
                o.hailLevel = hailLevelFromWmo(c);
            }
            const w = this.wind;
            if (w !== null && w !== undefined && !isNaN(w)) {
                o.windLevel = kmhToWindLevel(w);
            }
            return o;
        },
        /* 天气或风变了：换场景 */
        apply() {
            if (!this.ctrl) {
                return;
            }
            this.ctrl.update(this.options());
        },
        /* 时间走了：只更新时刻（库里会重建场景） */
        applyTime() {
            if (!this.ctrl) {
                return;
            }
            this.ctrl.update({ time: this.nowHm() });
        }
    }
};
</script>

<style scoped>
.wbg {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    z-index: 0;
}

.wbg-host {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
}

/* 库里默认给容器加了 12px 圆角，铺满全屏时要去掉 */
.wbg-host >>> .cos-weather-background {
    border-radius: 0;
}

.wbg-scrim {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background:
        radial-gradient(58% 56% at 50% 46%, rgba(5, 7, 15, 0.55) 0%, rgba(5, 7, 15, 0.18) 72%, rgba(5, 7, 15, 0) 100%),
        linear-gradient(180deg, rgba(5, 7, 15, 0.32) 0%, rgba(5, 7, 15, 0.10) 40%, rgba(5, 7, 15, 0.78) 100%);
}
</style>
