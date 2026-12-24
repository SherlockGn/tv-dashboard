/* 仪表盘逻辑（环境光版）。
 *
 * 电视上的 APK 是全屏 WebView 壳，所有内容都在服务器上；
 * 这里只做三件事：走时钟、每 10 分钟取一次天气数据、轮播照片。
 *
 * 这版是一块「环境光」屏：不接收焦点、不做卡片切换，所有内容按时间轴自己走。
 * APK 里的按键转发（window.tvKey / window.tvBack）保留为空实现，
 * 免得宿主调用时报错。
 */
(function () {
    'use strict';

    var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    // 预览用：地址带 ?mock=2026-08-12 时，把「今天」固定成那天
    //（只影响时钟的日期和生日，时间还是真实时间；不带参数就正常）
    var MOCK = (function () {
        var m = /[?&]mock=(\d{4})-(\d{2})-(\d{2})/.exec(location.search);
        return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
    })();

    function pad(n) {
        return n < 10 ? '0' + n : '' + n;
    }

    function setText(id, text) {
        var el = document.getElementById(id);
        if (el) {
            el.textContent = text;
        }
    }

    /* ---------- 时钟 ---------- */

    function tick() {
        var d = new Date();
        setText('psclock', pad(d.getHours()) + ':' + pad(d.getMinutes()));
        if (MOCK) {
            var m = MOCK.split('-');
            d = new Date(Number(m[0]), Number(m[1]) - 1, Number(m[2]), d.getHours(), d.getMinutes(), d.getSeconds());
        }
        setText('time', pad(d.getHours()) + ':' + pad(d.getMinutes()));
        setText('date', (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEKDAYS[d.getDay()]);
        checkPowerSave();
    }

    /* ---------- 省电模式 ----------
     * 默认 0:00–6:00：屏幕换成纯白底 + 整体调暗（只留一个很淡的时钟），
     * 并停掉天气/生日的 10 分钟定时轮询。按任意键离开省电模式 10 分钟，
     * 10 分钟内没再按键、且还在时间段内，就再进去。
     * 视频播放时不进省电模式（按键/退出视频会重新计这 10 分钟）。
     */
    var PS_START = 0;              // 0 点开始
    var PS_END = 6;                // 6 点结束（不含）
    var PS_WAKE_MS = 10 * 60 * 1000;
    var psWakeUntil = 0;           // 按键唤醒到什么时候
    var psActive = false;
    var pollTimers = [];

    function inPsWindow(d) {
        return d.getHours() >= PS_START && d.getHours() < PS_END;
    }

    function stopPolling() {
        for (var i = 0; i < pollTimers.length; i++) {
            clearInterval(pollTimers[i]);
        }
        pollTimers = [];
    }

    function startPolling() {
        stopPolling();
        if (typeof fetch !== 'function') {
            return;
        }
        pollTimers.push(setInterval(loadWeather, 10 * 60 * 1000));
        pollTimers.push(setInterval(loadBirthdays, 10 * 60 * 1000));
    }

    function applyPowerSave(on) {
        if (on === psActive) {
            return;
        }
        psActive = on;
        var el = document.getElementById('psave');
        if (el) {
            el.className = on ? 'psave on' : 'psave';
        }
        if (document.body) {
            document.body.className = on ? 'powersave' : '';
        }
        if (on) {
            stopPolling();
        } else {
            startPolling();
            // 刚醒过来：数据可能停在半夜，马上拉一次
            loadWeather();
            loadBirthdays();
        }
    }

    function checkPowerSave() {
        var should = inPsWindow(new Date()) && Date.now() >= psWakeUntil;
        if (should && !psActive &&
            window.VideoUI && window.VideoUI.isPlaying && window.VideoUI.isPlaying()) {
            return;
        }
        applyPowerSave(should);
    }

    // 按键：如果在省电模式就唤醒（10 分钟）并吃掉这一下按键；否则只把 10 分钟重新计时
    function psOnKey() {
        var was = psActive;
        if (inPsWindow(new Date())) {
            psWakeUntil = Date.now() + PS_WAKE_MS;
            if (was) {
                applyPowerSave(false);
            }
        }
        return was;
    }

    // 等上面的状态都初始化完再开始走时钟（tick 里会调 checkPowerSave）
    tick();
    setInterval(tick, 1000);

    /* ---------- 天气图标 ----------
     * 画的是发丝线单色图标，颜色跟着墨色走，不抢主角。
     */

    var ICONS = {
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

    /* WMO 天气代码 → 图标 */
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

    /* 空气质量三档：绿 → 黄 → 灰（不用红色），细分档靠数字和文字，不靠颜色单独表意 */
    function dotClass(level) {
        if (level === 'good' || level === 'moderate') {
            return 'dot dot-good';
        }
        if (level === 'light' || level === 'medium') {
            return 'dot dot-warn';
        }
        return 'dot';
    }

    /* ---------- 气温 ----------
     * 大字号下字体里的句点会渲染成方块（电视和 Windows 都一样），
     * 所以小数点用 CSS 画的圆点，不依赖字体字形。
     */
    function renderTemp(t) {
        var el = document.getElementById('temp');
        if (!el) {
            return;
        }
        if (t === null || t === undefined || isNaN(t)) {
            el.innerHTML = '--';
            return;
        }
        var n = Number(t);
        var sign = n < 0 ? '-' : '';
        var abs = Math.abs(n);
        var intPart = Math.floor(abs);
        var frac = Math.round((abs - intPart) * 10);
        if (frac === 10) {
            intPart += 1;
            frac = 0;
        }
        el.innerHTML = sign + intPart + (frac === 0 ? '' :
            '<span class="dp"></span>' + frac);
    }

    /* ---------- 天气数据 ---------- */

    function num(v, digits) {
        if (v === null || v === undefined || isNaN(v)) {
            return '--';
        }
        return Number(v).toFixed(digits === undefined ? 1 : digits);
    }

    function applyWeather(d) {
        if (!d) {
            return;
        }
        setText('city', d.city || '--');
        renderTemp(d.temperature);
        setText('weather', d.weather || '--');

        var range = '--';
        if (d.tempMax !== null && d.tempMax !== undefined && d.tempMin !== null && d.tempMin !== undefined) {
            range = num(d.tempMin, 1) + ' - ' + num(d.tempMax, 1) + '°C';
        }
        setText('trange', range);

        var icon = document.getElementById('icon');
        if (icon) {
            icon.innerHTML = iconFor(d.code);
        }

        setText('p-humidity', num(d.humidity, 0) + '%');
        setText('p-wind', num(d.wind, 1));
        setText('p-aqi', d.aqiText || '--');
        setText('p-pm25', num(d.pm25, 1));
    }

    function loadWeather() {
        if (typeof fetch !== 'function') {
            return;
        }
        fetch('/api/weather')
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (!d || d.error) {
                    throw new Error('接口返回错误');
                }
                applyWeather(d);
            })
            .catch(function () {
                setText('weather', '取不到天气数据');
            });
    }

    // 首次拉取和 10 分钟轮询统一在文件末尾启动（省电时间段里先不拉）。

    /* ---------- 照片轮播 ----------
     * 照片列表由服务器给（/api/photos），服务器读的是 web/photos 目录。
     * 一张都没有时就不显示照片层，只留环境光晕。
     */
    function startCarousel(list) {
        var bg = document.getElementById('bg');
        if (!bg || !list || !list.length) {
            return;
        }
        var scrim = bg.querySelector('.photo-scrim');
        var slides = [];
        for (var i = 0; i < list.length; i++) {
            var d = document.createElement('div');
            d.className = 'photo-slide';
            d.style.backgroundImage = 'url("' + list[i].url + '")';
            bg.insertBefore(d, scrim);
            slides.push(d);
        }
        var cur = 0;
        slides[0].classList.add('on');
        setInterval(function () {
            slides[cur].classList.remove('on');
            cur = (cur + 1) % slides.length;
            slides[cur].classList.add('on');
        }, 6000);
    }

    // 背景照片暂时关掉（图片文件还留在 photos/ 里，改回 true 就恢复）
    var SHOW_PHOTOS = false;
    if (SHOW_PHOTOS && typeof fetch === 'function') {
        fetch('/api/photos')
            .then(function (r) { return r.json(); })
            .then(function (list) {
                if (list && list.length) {
                    startCarousel(list);
                }
            })
            .catch(function () { /* 没照片就算了，只留光晕 */ });
    }

    /* ---------- 生日 ----------
     * 数据来自 birthday 项目（TVDash 服务器去 127.0.0.1:2999 取），
     * 服务器已经挑好今天过生日的人（公历/农历都算），这里只负责显示。
     */
    function renderBirthday(list) {
        var el = document.getElementById('p-bday');
        if (!el) {
            return;
        }
        if (!list || !list.length) {
            el.innerHTML = '';
            el.style.display = 'none';
            return;
        }
        var names = [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].kind === 'anniversary') {
                names.push(list[i].name);
            } else {
                names.push(list[i].name + '的生日');
            }
        }
        el.innerHTML =
            '<svg class="bday-icon" viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" ' +
            'stroke-linejoin="round">' +
            '<path d="M3 20h18M5 20v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4"/>' +
            '<path d="M8 13V9.5M12 13V8M16 13v-3.5"/>' +
            '<circle cx="8" cy="7.6" r="1.1"/><circle cx="12" cy="6.2" r="1.1"/><circle cx="16" cy="8.2" r="1.1"/>' +
            '</svg>' + names.join(' · ');
    }

    function loadBirthdays() {
        if (typeof fetch !== 'function') {
            return;
        }
        fetch('/api/birthdays' + (MOCK ? '?mock=' + MOCK : ''))
            .then(function (r) { return r.json(); })
            .then(function (list) {
                renderBirthday(list);
            })
            .catch(function () { renderBirthday([]); });
    }

    // 和数据刷新一样 10 分钟一次（跨零点也能更新到当天），在末尾统一启动。

    /* ---------- 启动 & 省电模式启动 ---------- */
    checkPowerSave();
    if (!psActive) {
        loadWeather();
        loadBirthdays();
        startPolling();
    }

    /* ---------- APK 宿主接口 ----------
     * 按键先过省电模式（在省电模式里任意键只负责唤醒），
     * 再给视频层（它要处理【下】进入视频、播放时的快进/音量），
     * 视频层不理的键再走这里。
     */
    window.tvKey = function (name) {
        if (psOnKey()) {
            return;
        }
        if (window.VideoUI && window.VideoUI.handleKey(name)) {
            return;
        }
    };

    /* 返回：省电模式先吃掉；视频层再退；退完了才让 APK 退出 app。 */
    window.tvBack = function () {
        if (psOnKey()) {
            return '1';
        }
        if (window.VideoUI && window.VideoUI.handleBack()) {
            return '1';
        }
        return '0';
    };

    // 浏览器预览：在 video.js 的 keydown 之前先过一遍省电模式
    document.addEventListener('keydown', function (e) {
        if (psOnKey()) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);
})();
