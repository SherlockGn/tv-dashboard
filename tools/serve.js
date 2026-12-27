/**
 * 本地仪表盘服务器：把 dist/ 目录（web-src 的构建产物）用 HTTP 暴露出去。
 *
 * 电视上的 APK 会去 http://<你的局域网IP>:<端口>/dash.html 加载仪表盘，
 * 所以改完 web-src/ 里的文件、跑 npm run build 后，电视刷新一下就是新的，
 * 不需要重新编译 APK。
 *
 *   node tools/serve.js         默认 0.0.0.0:8000
 *   node tools/serve.js 9000    换端口
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');
const weather = require('./weather');
const photos = require('./photos');
const videos = require('./videos');
const gomoku = require('./gomoku');
const calendar = require('./calendar');
const { videoGuid } = require('./videoguid');

const ROOT = path.join(__dirname, '..', 'dist'); // Vue 构建产物（web-src/ → npm run build）
const PHOTOS = path.join(__dirname, '..', 'photos');
const VIDEOS = path.join(__dirname, '..', 'videos');
const ANNIVERSARIES = path.join(__dirname, '..', 'anniversaries.json');
const SAVES = path.join(__dirname, '..', 'saves'); // 各 app 的存档：saves/<app>.json
const PORT = Number(process.argv[2]) || 8000;
const BIRTHDAY_API = process.env.BIRTHDAY_API || 'http://127.0.0.1:2999';

// 农历换算（来自 birthday 项目，用农历过生日的人需要）
if (typeof Lunar === 'undefined') {
    vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'lunar.js'), 'utf8'));
}

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webm': 'video/webm',
    '.mp4': 'video/mp4'
};

const PHOTO_EXT = ['.jpg', '.jpeg', '.png', '.webp'];
const VIDEO_EXT = ['.webm', '.mp4'];

function sendJson(res, code, obj) {
    const body = Buffer.from(JSON.stringify(obj), 'utf8');
    res.writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': body.length,
        'Cache-Control': 'no-store, must-revalidate'
    });
    res.end(body);
}

/** 照片列表：扫 photos/ 目录，按文件名排序。 */
function listPhotos() {
    let names = [];
    try {
        names = fs.readdirSync(PHOTOS);
    } catch (err) {
        return [];
    }
    return names
        .filter((n) => PHOTO_EXT.indexOf(path.extname(n).toLowerCase()) >= 0)
        .sort()
        .map((n) => ({ name: n, url: '/photos/' + encodeURIComponent(n) }));
}

/** 视频列表：扫 videos/ 目录下的子文件夹，每个文件夹一组文件。
 *  电视的 WebView（Chrome 66）只解得动 VP9/WebM，mp4 标成「需转码」。
 *  每个文件带上缩略图地址 videos/.thumb/<guid>.jpg（guid 由相对路径算出，O(1) 查找）。
 *  缩略图要先跑 node tools/videothumbs.js 生成；没有的话网页用默认图。 */
function listVideos() {
    let dirs = [];
    try {
        dirs = fs.readdirSync(VIDEOS).filter((n) => {
            if (n.charAt(0) === '.') { return false; }   // .thumb 等隐藏目录不算
            try {
                return fs.statSync(path.join(VIDEOS, n)).isDirectory();
            } catch (err) {
                return false;
            }
        }).sort();
    } catch (err) {
        return [];
    }
    const out = [];
    dirs.forEach((dir) => {
        let names = [];
        try {
            names = fs.readdirSync(path.join(VIDEOS, dir));
        } catch (err) {
            return;
        }
        const files = names
            .filter((n) => VIDEO_EXT.indexOf(path.extname(n).toLowerCase()) >= 0)
            .sort()
            .map((n) => ({
                name: n,
                path: dir + '/' + n,
                url: '/videos/' + encodeURIComponent(dir) + '/' + encodeURIComponent(n),
                thumb: '/vthumbs/' + videoGuid(dir + '/' + n) + '.jpg',
                playable: path.extname(n).toLowerCase() === '.webm'
            }));
        if (files.length) {
            out.push({ name: dir, files: files });
        }
    });
    return out;
}

/** 通用存档：saves/<app>.json。GET 取整个对象（没有就 {}）；POST 顶层字段合并后写回。 */
const SAVE_NAME = /^[a-zA-Z0-9_-]{1,40}$/;

function readSave(name) {
    try {
        const obj = JSON.parse(fs.readFileSync(path.join(SAVES, name + '.json'), 'utf8'));
        return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch (err) {
        return {};
    }
}

function writeSave(name, obj) {
    fs.mkdirSync(SAVES, { recursive: true });
    fs.writeFileSync(path.join(SAVES, name + '.json'), JSON.stringify(obj, null, 2), 'utf8');
}

function handleSave(req, res, name) {
    if (!SAVE_NAME.test(name)) {
        sendJson(res, 400, { error: 'bad name' });
        return;
    }
    if (req.method === 'GET') {
        sendJson(res, 200, readSave(name));
        return;
    }
    if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('405');
        return;
    }
    let body = '';
    let tooBig = false;
    req.setEncoding('utf8');
    req.on('data', (c) => {
        body += c;
        if (body.length > 65536) {
            tooBig = true;
            req.destroy();
        }
    });
    req.on('end', () => {
        if (tooBig) {
            return;
        }
        let patch;
        try {
            patch = JSON.parse(body || '{}');
        } catch (err) {
            sendJson(res, 400, { error: 'bad json' });
            return;
        }
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
            sendJson(res, 400, { error: 'bad json' });
            return;
        }
        const merged = Object.assign({}, readSave(name), patch);
        writeSave(name, merged);
        sendJson(res, 200, merged);
    });
}

/** 带 Range 支持地发一个文件（视频拖进度条要用）。 */
function sendFileRange(req, res, file, type) {
    let st;
    try {
        st = fs.statSync(file);
    } catch (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404');
        return;
    }
    const range = req.headers.range;
    const base = {
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store, must-revalidate'
    };
    if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        if (m) {
            let start = m[1] === '' ? st.size - (m[2] === '' ? 0 : Number(m[2])) : Number(m[1]);
            let end = m[2] === '' || m[1] === '' ? st.size - 1 : Number(m[2]);
            if (isNaN(start)) { start = 0; }
            if (isNaN(end) || end >= st.size) { end = st.size - 1; }
            if (start > end) {
                res.writeHead(416, { 'Content-Range': 'bytes */' + st.size });
                res.end();
                return;
            }
            res.writeHead(206, Object.assign({}, base, {
                'Content-Range': 'bytes ' + start + '-' + end + '/' + st.size,
                'Content-Length': end - start + 1
            }));
            fs.createReadStream(file, { start: start, end: end }).pipe(res);
            return;
        }
    }
    res.writeHead(200, Object.assign({}, base, { 'Content-Length': st.size }));
    fs.createReadStream(file).pipe(res);
}

function httpGetJson(url) {
    return new Promise((resolve, reject) => {
        const req = http.get(url, (res) => {
            if (res.statusCode !== 200) {
                res.resume();
                reject(new Error('HTTP ' + res.statusCode + ' ' + url));
                return;
            }
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { body += c; });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(body));
                } catch (err) {
                    reject(new Error('返回的不是 JSON：' + url));
                }
            });
        });
        req.on('error', reject);
        req.setTimeout(3000, () => { req.destroy(new Error('请求超时：' + url)); });
    });
}

/** 今天对应的农历月/日（闰月单独标出）。 */
function lunarToday(now) {
    try {
        const r = Lunar.toLunar(now.getFullYear(), now.getMonth() + 1, now.getDate());
        if (!r) {
            return null;
        }
        const leapMonthOfYear = Lunar.leapMonth(r[0]);
        let isLeapMonth = false;
        let lunarMonth = r[1];
        if (leapMonthOfYear > 0 && lunarMonth > leapMonthOfYear) {
            lunarMonth--;
            if (lunarMonth === leapMonthOfYear) {
                isLeapMonth = true;
            }
        }
        return { lunarMonth: lunarMonth, lunarDay: r[2], isLeapMonth: isLeapMonth };
    } catch (err) {
        return null;
    }
}

/** 预览用：?mock=YYYY-MM-DD 指定「今天」，不带就用真实日期。 */
function parseMockDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0) : null;
}

/** 本地纪念日（anniversaries.json，不入库）：[{ "month": 1, "day": 1, "name": "纪念日" }]，
 *  取今天命中的。每次现读，改完 json 不用重启。 */
function todayAnniversaries(now) {
    let list;
    try {
        list = JSON.parse(fs.readFileSync(ANNIVERSARIES, 'utf8'));
    } catch (err) {
        return [];
    }
    if (!Array.isArray(list)) {
        return [];
    }
    const m = now.getMonth() + 1;
    const d = now.getDate();
    return list
        .filter((a) => a && Number(a.month) === m && Number(a.day) === d)
        .map((a) => ({ name: a.name, kind: 'anniversary' }));
}

/** 从 birthday 项目（BIRTHDAY_API，默认 127.0.0.1:2999）取全部生日，
 *  只挑今天过生日的；再并上本地纪念日。pref = solar/lunar/both 决定按公历还是农历。 */
async function todayBirthdays(mock) {
    const now = parseMockDate(mock) || new Date();
    const out = todayAnniversaries(now);
    let list;
    try {
        list = await httpGetJson(BIRTHDAY_API + '/api/birthdays');
    } catch (err) {
        console.error('生日数据获取失败：' + (err && err.message ? err.message : err));
        return out;
    }
    if (!Array.isArray(list)) {
        return out;
    }
    const sm = now.getMonth() + 1;
    const sd = now.getDate();
    const lunar = lunarToday(now);
    list.forEach((item) => {
        const pref = item.pref || 'both';
        if ((pref === 'solar' || pref === 'both') && item.solarMonth === sm && item.solarDay === sd) {
            out.push({ name: item.name, kind: 'birthday' });
            return;
        }
        if ((pref === 'lunar' || pref === 'both') && lunar &&
            item.lunarMonth === lunar.lunarMonth && item.lunarDay === lunar.lunarDay &&
            !!item.isLeapMonth === lunar.isLeapMonth) {
            out.push({ name: item.name, kind: 'birthday' });
        }
    });
    return out;
}

const server = http.createServer((req, res) => {
    let urlPath;
    try {
        urlPath = decodeURIComponent(req.url.split('?')[0]);
    } catch (err) {
        // 非法百分号编码（比如没编码的中文路径）：挡掉，别让整个服务器崩掉
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('400 bad request');
        return;
    }
    if (urlPath === '/' || urlPath === '/index.html') {
        urlPath = '/dash.html';
    }

    // 天气/空气质量：服务器去抓，抓完缓存，电视只管取
    if (urlPath === '/api/weather') {
        weather.getWeather().then(
            (data) => sendJson(res, 200, data),
            (err) => {
                console.error('天气数据获取失败：' + (err && err.message ? err.message : err));
                sendJson(res, 502, { error: String(err && err.message ? err.message : err) });
            }
        );
        return;
    }

    // 照片列表（轮播用）
    if (urlPath === '/api/photos') {
        sendJson(res, 200, listPhotos());
        return;
    }

    // 照片浏览：/api/pb/list|thumb|full
    if (urlPath.indexOf('/api/pb/') === 0) {
        const action = urlPath.slice('/api/pb/'.length);
        const qs = new URLSearchParams(req.url.split('?')[1] || '');
        photos.handle(req, res, action, qs);
        return;
    }

    // 视频浏览：/api/vb/list|thumb|full（走 share-my-file）
    if (urlPath.indexOf('/api/vb/') === 0) {
        const action = urlPath.slice('/api/vb/'.length);
        const qs = new URLSearchParams(req.url.split('?')[1] || '');
        videos.handle(req, res, action, qs);
        return;
    }

    // 日历：/api/calendar?year=2026&month=12 —— 整月的生日 / 纪念日 / 节假日 / 调休
    if (urlPath === '/api/calendar') {
        const qs = new URLSearchParams(req.url.split('?')[1] || '');
        const now = new Date();
        const year = Number(qs.get('year')) || now.getFullYear();
        let month = Number(qs.get('month')) || now.getMonth() + 1;
        if (month < 1) { month = 12; }
        if (month > 12) { month = 1; }
        // 生日服务挂了就只显示纪念日和节假日，别让整个日历打不开
        httpGetJson(BIRTHDAY_API + '/api/birthdays').then(
            (list) => sendJson(res, 200, calendar.monthData(list, year, month)),
            () => sendJson(res, 200, calendar.monthData([], year, month))
        );
        return;
    }

    // 视频列表（按文件夹分组）
    if (urlPath === '/api/videos') {
        sendJson(res, 200, listVideos());
        return;
    }

    // 视频缩略图：/vthumbs/<guid>.jpg，文件在 videos/.thumb/ 下（tools/videothumbs.js 生成）
    if (urlPath.indexOf('/vthumbs/') === 0) {
        const name = path.basename(urlPath.slice('/vthumbs/'.length));
        if (!/^[0-9a-f-]{36}\.jpg$/.test(name)) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 not found');
            return;
        }
        const file = path.join(VIDEOS, '.thumb', name);
        if (!fs.existsSync(file)) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 not found');
            return;
        }
        sendFileRange(req, res, file, 'image/jpeg');
        return;
    }

    // 视频文件：videos/<文件夹>/<文件名>，支持 Range
    if (urlPath.indexOf('/videos/') === 0) {
        const rel = decodeURIComponent(urlPath.slice('/videos/'.length));
        const file = path.join(VIDEOS, rel);
        if (!file.startsWith(VIDEOS) || file.indexOf('..') >= 0) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('403 forbidden');
            return;
        }
        sendFileRange(req, res, file, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
        return;
    }

    // 五子棋 AI：POST /api/gomoku/move（无状态，前端带完整棋局）
    if (urlPath === '/api/gomoku/move') {
        gomoku.handle(req, res, sendJson);
        return;
    }

    // 通用存档（app 用）：GET/POST /api/save/<app>
    if (urlPath.indexOf('/api/save/') === 0) {
        handleSave(req, res, urlPath.slice('/api/save/'.length));
        return;
    }

    // 生日：从 birthday 项目（2999）取，只返回今天过生日的
    if (urlPath === '/api/birthdays') {
        const qs = new URLSearchParams(req.url.split('?')[1] || '');
        todayBirthdays(qs.get('mock')).then((data) => sendJson(res, 200, data));
        return;
    }

    // 照片文件：photos/ 目录
    if (urlPath.indexOf('/photos/') === 0) {
        const name = decodeURIComponent(urlPath.slice('/photos/'.length));
        const file = path.join(PHOTOS, name);
        if (!file.startsWith(PHOTOS) || file.indexOf('..') >= 0) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('403 forbidden');
            return;
        }
        fs.readFile(file, (err, data) => {
            if (err) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('404 ' + name);
                return;
            }
            res.writeHead(200, {
                'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
                'Cache-Control': 'no-store, must-revalidate'
            });
            res.end(data);
        });
        return;
    }

    const file = path.join(ROOT, path.normalize(urlPath).replace(/^[/\\]+/, ''));
    if (!file.startsWith(ROOT)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 forbidden');
        return;
    }

    fs.readFile(file, (err, data) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 ' + urlPath);
            return;
        }
        res.writeHead(200, {
            'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
            // 不缓存：改完文件刷新就能看到
            'Cache-Control': 'no-store, must-revalidate'
        });
        res.end(data);
    });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log('仪表盘服务器已启动，根目录：' + ROOT);
    console.log('  本机     http://127.0.0.1:' + PORT + '/dash.html');
    for (const list of Object.values(os.networkInterfaces())) {
        for (const ni of list || []) {
            if (ni.family === 'IPv4' && !ni.internal) {
                console.log('  局域网   http://' + ni.address + ':' + PORT + '/dash.html   ← 电视用这个');
            }
        }
    }
    console.log('\n改完 web-src/ 里的文件，跑 npm run build 后电视上按【菜单键】重新加载即可生效。');
    console.log('天气接口：http://<上面的地址>/api/weather');
    if (!process.execArgv.some((a) => a.indexOf('--use-system-ca') >= 0)) {
        console.log('提示：没加 --use-system-ca 的话，天气接口可能连不上外网。');
    }
});
