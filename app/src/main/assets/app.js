/* 仪表盘逻辑。两种宿主：
 *   1. APK（WebView）：由 MainActivity 调用 window.tvKey(name) / window.tvBack()
 *   2. 浏览器：直接监听键盘，走同一套 tvKey/tvBack
 * 两者共用下面的实现，行为一致。 */
(function () {
    'use strict';

    var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    function pad(n) {
        return n < 10 ? '0' + n : '' + n;
    }

    function tick() {
        var d = new Date();
        var h = pad(d.getHours());
        var m = pad(d.getMinutes());
        var s = pad(d.getSeconds());
        document.getElementById('time').textContent = h + ':' + m;
        document.getElementById('date').textContent =
            d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEKDAYS[d.getDay()];
        document.getElementById('card-time').textContent = h + ':' + m + ':' + s;
    }

    tick();
    setInterval(tick, 1000);

    var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
    var overlay = document.getElementById('overlay');
    var overlayTitle = document.getElementById('overlay-title');
    var overlayBody = document.getElementById('overlay-body');
    var overlayClose = document.getElementById('overlay-close');
    var current = 0;

    function focusCard(index) {
        if (cards.length === 0) {
            return;
        }
        var i = index;
        if (i < 0) {
            i = cards.length - 1;
        }
        if (i >= cards.length) {
            i = 0;
        }
        current = i;
        cards[i].focus();
    }

    cards.forEach(function (card, index) {
        card.addEventListener('focus', function () {
            current = index;
        });
    });

    function openOverlay(card) {
        overlayTitle.textContent = card.getAttribute('data-title') || '';
        overlayBody.textContent = card.getAttribute('data-detail') || '';
        overlay.hidden = false;
        overlayClose.focus();
    }

    function closeOverlay() {
        overlay.hidden = true;
        focusCard(current);
    }

    overlayClose.addEventListener('click', closeOverlay);

    function isOverlayOpen() {
        return overlay.hidden === false;
    }

    /** APK 宿主调用的入口。 */
    window.tvKey = function (name) {
        if (isOverlayOpen()) {
            if (name === 'CENTER' || name === 'BACK') {
                closeOverlay();
            }
            return;
        }
        if (name === 'LEFT') {
            focusCard(current - 1);
        } else if (name === 'RIGHT') {
            focusCard(current + 1);
        } else if (name === 'UP' || name === 'DOWN') {
            // 目前只有一行卡片，上下键暂时不移动焦点
            focusCard(current);
        } else if (name === 'CENTER') {
            openOverlay(cards[current]);
        }
    };

    /** APK 宿主调用的入口，返回 '1' 表示已消费返回键。 */
    window.tvBack = function () {
        if (isOverlayOpen()) {
            closeOverlay();
            return '1';
        }
        return '0';
    };

    // 浏览器形态：键盘直接驱动。APK 里由 Activity 消费按键，这里不重复响应。
    document.addEventListener('keydown', function (e) {
        if (window.__tvHost) {
            return;
        }
        var map = {
            ArrowLeft: 'LEFT',
            ArrowRight: 'RIGHT',
            ArrowUp: 'UP',
            ArrowDown: 'DOWN',
            Enter: 'CENTER',
            ' ': 'CENTER',
            Escape: 'BACK'
        };
        var name = map[e.key];
        if (!name) {
            return;
        }
        e.preventDefault();
        if (name === 'BACK') {
            window.tvBack();
        } else {
            window.tvKey(name);
        }
    });
})();
