/* 视频层：按文件夹选片 + 播放。
 *
 * 数据来自服务器 /api/videos，文件走 /videos/<文件夹>/<文件名>（支持 Range，能拖进度）。
 *
 * 遥控器操作（APK 用 evaluateJavascript 转发按键，所以在电视上 window.tvKey 收到的
 * 名字和浏览器里键盘监听用的是同一套）：
 *   仪表盘上按【下】进入视频层
 *   浏览时：上下选、左右切边栏（文件夹 / 文件）、OK 确认
 *   播放时：左右快退快进、上下调音量、OK 暂停/继续、返回退出播放
 *   【返回】逐层退回，最后退回仪表盘
 */

(function () {
    'use strict';

    var el = {};
    var folders = [];
    var col = 0;          // 0 = 文件夹栏，1 = 文件栏
    var idxF = 0;
    var idxV = 0;
    var mode = 'idle';    // idle | browse | play
    var current = null;
    var mutedByFallback = false;
    var playPending = false;   // play() 还在等媒体数据时为 true

    function $(id) {
        return document.getElementById(id);
    }

    function pad(n) {
        return n < 10 ? '0' + n : '' + n;
    }

    function fmtTime(s) {
        if (!s || isNaN(s)) {
            return '00:00';
        }
        var m = Math.floor(s / 60);
        var ss = Math.floor(s % 60);
        return pad(m) + ':' + pad(ss);
    }

    /* ---------- 列表渲染 ---------- */

    function renderRows(box, items, sel, playable) {
        box.innerHTML = '';
        if (!items.length) {
            var empty = document.createElement('div');
            empty.className = 'vempty';
            empty.textContent = '空';
            box.appendChild(empty);
            return;
        }
        for (var i = 0; i < items.length; i++) {
            var row = document.createElement('div');
            row.className = 'vrow' + (i === sel ? ' sel' : '');
            var name = document.createElement('span');
            name.className = 'vname';
            name.textContent = items[i].name;
            row.appendChild(name);
            if (playable && !items[i].playable) {
                var tag = document.createElement('span');
                tag.className = 'vtag';
                tag.textContent = '需转码';
                row.appendChild(tag);
            }
            box.appendChild(row);
        }
    }

    function renderFolders() {
        renderRows(el.flist, folders, col === 0 ? idxF : -1, false);
        scrollIntoView(el.flist, col === 0 ? idxF : -1);
    }

    function renderFiles() {
        var f = folders[idxF];
        renderRows(el.vlist, f ? f.files : [], col === 1 ? idxV : -1, true);
        scrollIntoView(el.vlist, col === 1 ? idxV : -1);
    }

    /* 文件多的时候只露出选中的那一段：把选中行滚到可视区中间 */
    function scrollIntoView(box, sel) {
        if (!box || sel < 0) {
            return;
        }
        var rows = box.children;
        var row = rows[sel];
        if (!row) {
            return;
        }
        var top = row.offsetTop;
        var bottom = top + row.offsetHeight;
        if (top < box.scrollTop) {
            box.scrollTop = top;
        } else if (bottom > box.scrollTop + box.clientHeight) {
            box.scrollTop = bottom - box.clientHeight;
        }
    }

    function renderPath() {
        if (mode === 'play' && current) {
            el.path.textContent = current.path;
            return;
        }
        var f = folders[idxF];
        el.path.textContent = f ? f.name : '--';
    }

    function renderHint() {
        if (mode === 'play') {
            if (mutedByFallback) {
                el.hint.textContent = '静音播放 · OK 打开声音 · 返回退出';
            } else {
                el.hint.textContent = '左右快进快退 · 上下音量 · OK 暂停 · 返回退出';
            }
            return;
        }
        el.hint.textContent = '上下选择 · 左右切换 · OK 确认 · 返回退出';
    }

    function render() {
        renderFolders();
        renderFiles();
        renderPath();
        renderHint();
    }

    /* ---------- 数据 ---------- */

    function loadVideos() {
        if (typeof fetch !== 'function') {
            return;
        }
        fetch('/api/videos')
            .then(function (r) { return r.json(); })
            .then(function (list) {
                folders = list || [];
                idxF = 0;
                idxV = 0;
                col = 0;
                render();
                updatePill();
            })
            .catch(function () {
                folders = [];
                render();
                updatePill();
            });
    }

    /* 仪表盘底部胶囊：有多少个文件夹就显示“有视频”，并提示按【下】进入 */
    function updatePill() {
        var pill = $('p-video');
        if (!pill) {
            return;
        }
        var n = 0;
        for (var i = 0; i < folders.length; i++) {
            n += folders[i].files.length;
        }
        if (!n) {
            pill.style.display = 'none';
            return;
        }
        pill.style.display = '';
        pill.innerHTML = '▼ 视频<b>' + n + '</b>';
    }

    /* ---------- 层开关 ---------- */

    function openLayer() {
        el.layer.classList.add('on');
        mode = 'browse';
        col = 0;
        render();
        if (!folders.length) {
            loadVideos();
        }
    }

    function closeLayer() {
        stopVideo();
        el.layer.classList.remove('on');
        mode = 'idle';
    }

    /* ---------- 播放 ---------- */

    function play(file) {
        current = file;
        mode = 'play';
        mutedByFallback = false;
        el.layer.classList.add('playing');
        el.name.textContent = file.name;
        // Chrome 66 的 WebView 有个坑：preload=metadata 时，如果在 metadata 还在下载
        // 中就调 play()，这次加载会被丢掉——元素永远停在 readyState=1，
        // 画面出不来、时间也不走（电视上实测过）。
        // 改成 preload=auto 就正常了。
        el.video.preload = 'auto';
        el.video.src = file.url;
        el.video.load();
        startPlay();
        renderPath();
        renderHint();
    }

    /* 发起播放。失败时只在「缺用户手势」的情况下退回静音重放；
     * AbortError 是播放被别处打断（比如用户按了暂停），不该改状态。 */
    function startPlay() {
        playPending = true;
        var p = el.video.play();
        if (!p || !p.then) {
            playPending = false;
            return;
        }
        p.then(function () {
            playPending = false;
            renderHint();
        }).catch(function (err) {
            playPending = false;
            var name = err && err.name ? err.name : '';
            if (name !== 'NotAllowedError' || mutedByFallback) {
                return;
            }
            // 浏览器不让有声自动播放时先静音放，之后用户按 OK 再开声音
            el.video.muted = true;
            mutedByFallback = true;
            renderHint();
            startPlay();
        });
    }

    function stopVideo() {
        if (!el.video) {
            return;
        }
        el.video.pause();
        el.video.removeAttribute('src');
        el.video.load();
        el.layer.classList.remove('playing');
        current = null;
    }

    function backToBrowse() {
        stopVideo();
        mode = 'browse';
        render();
    }

    function togglePlay() {
        if (!el.video || playPending) {
            // 正在起播就按了 OK，等它起完再按
            return;
        }
        if (el.video.paused) {
            // 之前因为缺手势退回静音，这里借用户按 OK 的手势把声音打开
            if (mutedByFallback) {
                el.video.muted = false;
                mutedByFallback = false;
            }
            startPlay();
        } else {
            el.video.pause();
        }
    }

    function seekBy(delta) {
        if (!el.video || !el.video.duration) {
            return;
        }
        var t = el.video.currentTime + delta;
        if (t < 0) {
            t = 0;
        }
        if (t > el.video.duration) {
            t = el.video.duration;
        }
        el.video.currentTime = t;
    }

    function volumeBy(delta) {
        if (!el.video) {
            return;
        }
        var v = el.video.volume + delta;
        if (v < 0) {
            v = 0;
        }
        if (v > 1) {
            v = 1;
        }
        el.video.volume = v;
    }

    /* ---------- 进度条 ---------- */

    function updateProgress() {
        if (!el.video || !el.video.duration) {
            return;
        }
        var pct = (el.video.currentTime / el.video.duration) * 100;
        el.fill.style.width = pct.toFixed(2) + '%';
        el.time.textContent = fmtTime(el.video.currentTime) + ' / ' + fmtTime(el.video.duration);
    }

    /* ---------- 按键 ---------- */

    function handleKey(name) {
        if (mode === 'idle') {
            if (name === 'DOWN') {
                openLayer();
                return true;
            }
            return false;
        }
        if (mode === 'play') {
            if (name === 'LEFT') { seekBy(-10); return true; }
            if (name === 'RIGHT') { seekBy(10); return true; }
            if (name === 'UP') { volumeBy(0.1); return true; }
            if (name === 'DOWN') { volumeBy(-0.1); return true; }
            if (name === 'CENTER' || name === 'PLAY_PAUSE') { togglePlay(); return true; }
            return true;
        }
        // browse
        if (name === 'UP' || name === 'DOWN') {
            var list = col === 0 ? folders : (folders[idxF] ? folders[idxF].files : []);
            if (!list.length) {
                return true;
            }
            var i = col === 0 ? idxF : idxV;
            i += name === 'UP' ? -1 : 1;
            if (i < 0) { i = list.length - 1; }
            if (i >= list.length) { i = 0; }
            if (col === 0) { idxF = i; idxV = 0; } else { idxV = i; }
            render();
            return true;
        }
        if (name === 'LEFT') { col = 0; render(); return true; }
        if (name === 'RIGHT') { col = 1; render(); return true; }
        if (name === 'CENTER') {
            if (col === 0) {
                col = 1;
                idxV = 0;
                render();
                return true;
            }
            var f = folders[idxF];
            var file = f ? f.files[idxV] : null;
            if (file) {
                play(file);
            }
            return true;
        }
        if (name === 'PLAY_PAUSE') {
            var ff = folders[idxF];
            var fl = ff ? ff.files[idxV] : null;
            if (fl) {
                play(fl);
            }
            return true;
        }
        return true;
    }

    function handleBack() {
        if (mode === 'play') {
            backToBrowse();
            return true;
        }
        if (mode === 'browse') {
            closeLayer();
            return true;
        }
        return false;
    }

    /* ---------- 初始化 ---------- */

    function init() {
        el.layer = $('vlayer');
        el.flist = $('vflist');
        el.vlist = $('vfilelist');
        el.path = $('vpath');
        el.video = $('vvideo');
        el.name = $('vname');
        el.time = $('vtime');
        el.fill = $('vfill');
        el.hint = $('vhint');
        if (!el.layer) {
            return;
        }

        el.video.addEventListener('timeupdate', updateProgress);
        el.video.addEventListener('loadedmetadata', updateProgress);
        el.video.addEventListener('ended', function () {
            el.hint.textContent = '播放完毕 · 返回退出';
        });
        el.video.addEventListener('error', function () {
            el.hint.textContent = '这个文件播不了（可能要转成 VP9）';
        });

        // 浏览器里直接调试用键盘；电视上由 APK 调 window.tvKey
        if (!window.__tvHost) {
            document.addEventListener('keydown', function (e) {
                var map = {
                    ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
                    Enter: 'CENTER', ' ': 'CENTER', Escape: 'BACK'
                };
                var name = map[e.key];
                if (!name) {
                    return;
                }
                e.preventDefault();
                if (name === 'BACK') {
                    handleBack();
                } else {
                    handleKey(name);
                }
            });
        }

        window.VideoUI = {
            handleKey: handleKey,
            handleBack: handleBack,
            loadVideos: loadVideos,
            // 播放中不进省电模式
            isPlaying: function () { return mode === 'play'; }
        };

        loadVideos();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
