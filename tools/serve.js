/**
 * 本地仪表盘服务器：把 web/ 目录用 HTTP 暴露出去。
 *
 * 电视上的 APK 会去 http://<你的局域网IP>:<端口>/dash.html 加载仪表盘，
 * 所以改完 web/ 里的文件，只要电视刷新一下就是新的，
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

const ROOT = path.join(__dirname, '..', 'web');
const PHOTOS = path.join(__dirname, '..', 'photos');
const PORT = Number(process.argv[2]) || 8000;
const BIRTHDAY_API = process.env.BIRTHDAY_API || 'http://127.0.0.1:2999';

// 农历换算（来自 birthday 项目，用农历过生日的人需要）
vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'lunar.js'), 'utf8'));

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
    '.ico': 'image/x-icon'
};

const PHOTO_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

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

/** 从 birthday 项目（BIRTHDAY_API，默认 127.0.0.1:2999）取全部生日，
 *  只挑今天过生日的。pref = solar/lunar/both 决定按公历还是农历。 */
async function todayBirthdays() {
    let list;
    try {
        list = await httpGetJson(BIRTHDAY_API + '/api/birthdays');
    } catch (err) {
        console.error('生日数据获取失败：' + (err && err.message ? err.message : err));
        return [];
    }
    if (!Array.isArray(list)) {
        return [];
    }
    const now = new Date();
    const sm = now.getMonth() + 1;
    const sd = now.getDate();
    const lunar = lunarToday(now);
    const out = [];
    list.forEach((item) => {
        const pref = item.pref || 'both';
        if ((pref === 'solar' || pref === 'both') && item.solarMonth === sm && item.solarDay === sd) {
            out.push({ name: item.name });
            return;
        }
        if ((pref === 'lunar' || pref === 'both') && lunar &&
            item.lunarMonth === lunar.lunarMonth && item.lunarDay === lunar.lunarDay &&
            !!item.isLeapMonth === lunar.isLeapMonth) {
            out.push({ name: item.name });
        }
    });
    return out;
}

const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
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

    // 生日：从 birthday 项目（2999）取，只返回今天过生日的
    if (urlPath === '/api/birthdays') {
        todayBirthdays().then((data) => sendJson(res, 200, data));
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
    console.log('\n改完 web/ 里的文件，电视上按【菜单键】重新加载即可生效。');
    console.log('天气接口：http://<上面的地址>/api/weather');
    if (!process.execArgv.some((a) => a.indexOf('--use-system-ca') >= 0)) {
        console.log('提示：没加 --use-system-ca 的话，天气接口可能连不上外网。');
    }
});
