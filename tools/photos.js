/**
 * 照片浏览的后端：目录列表 + 缩略图 + 大图。
 *
 * 两个数据源（前端 PhotosApp.vue 里用常量 SOURCE 写死用哪个）：
 *   local  本仓库的 photos/ 目录（直接读本地文件）
 *   smf    share-my-file 上的 G:/喵喵相册（本机没挂 G 盘，只能走 HTTP 代理）
 *
 * 接口（不带 src，用哪个源由服务端的 ACTIVE 决定）：
 *   GET /api/pb/list?dir=                   列一层：{ label, dirs:[{name}], files:[{name,size}] }
 *   GET /api/pb/thumb?dir=&file=            缩略图（smf 转发 /api/thumb，缩略图由 smf 生成和缓存）
 *   GET /api/pb/full?dir=&file=             大图（原图，不压缩）
 *
 * 只处理图片后缀（jpg/jpeg/png/webp/gif/bmp）；视频和 .lnk 一律忽略。
 * 路径只允许在根目录下面（不许 ..、不许绝对路径），文件名不许带分隔符。
 * 这层是纯转发：不缓存、不压缩、不往磁盘写——不复制用户的私人照片。
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const SMF_BASE = process.env.SMF_BASE || 'http://share-my-file.com:9007';
const LOCAL_ROOT = path.join(__dirname, '..', 'photos');
const SMF_ROOT = 'G:/喵喵相册';

/* 用哪个源写死在这里（服务端决定，前端不传 src）：
   换源改 ACTIVE 一行，换相册改 SMF_ROOT。 */
const ACTIVE = 'smf';

const IMG_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'];
const THUMB_SIZE = 320;        // 缩略图长边（smf 的 /api/thumb 上限 512）

const SOURCES = {
    local: { kind: 'local', root: LOCAL_ROOT, label: 'photos' },
    smf: { kind: 'smf', root: SMF_ROOT, label: '喵喵相册' }
};

/* ---------- 路径校验 ---------- */

/** 相对目录：只允许一层层的普通名字，不许 .. 、绝对路径、反斜杠。 */
function safeRel(dir) {
    const d = (dir || '').replace(/^\/+/, '');
    if (!d) {
        return '';
    }
    const parts = d.split('/');
    for (const p of parts) {
        if (!p || p === '.' || p === '..' || p.indexOf('\\') >= 0 || /[<>:"|?*]/.test(p)) {
            return null;
        }
    }
    return parts.join('/');
}

/** 文件名：单个名字 + 图片后缀。 */
function safeName(name) {
    if (!name || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0) {
        return null;
    }
    if (name === '.' || name === '..') {
        return null;
    }
    if (IMG_EXT.indexOf(path.extname(name).toLowerCase()) < 0) {
        return null;
    }
    return name;
}

function isImage(name) {
    return IMG_EXT.indexOf(path.extname(name).toLowerCase()) >= 0;
}

/* ---------- HTTP ---------- */

function httpGet(url) {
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
        req.setTimeout(20000, () => { req.destroy(new Error('请求超时：' + url)); });
    });
}

/* ---------- share-my-file 路径 ---------- */

/** 'G:/喵喵相册/三岁' → 'G%3A/%E5%96%B5%E5%96%B5%E7%9B%B8%E5%86%8C/%E4%B8%89%E5%B2%81' */
function smfEncode(p) {
    return p.split('/').map(encodeURIComponent).join('/');
}

function smfAbs(rel, name) {
    let p = SMF_ROOT;
    if (rel) {
        p += '/' + rel;
    }
    if (name) {
        p += '/' + name;
    }
    return p;
}

/* ---------- 列表 ---------- */

function listLocal(rel) {
    const dirAbs = path.resolve(LOCAL_ROOT, rel);
    if (dirAbs !== LOCAL_ROOT && dirAbs.indexOf(LOCAL_ROOT + path.sep) !== 0) {
        return null;
    }
    let names;
    try {
        names = fs.readdirSync(dirAbs);
    } catch (err) {
        return { dirs: [], files: [] };
    }
    const dirs = [];
    const files = [];
    names.forEach((n) => {
        let st;
        try {
            st = fs.statSync(path.join(dirAbs, n));
        } catch (err) {
            return;
        }
        if (st.isDirectory()) {
            dirs.push({ name: n });
        } else if (isImage(n)) {
            files.push({ name: n, size: st.size });
        }
    });
    dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    files.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return { dirs: dirs, files: files };
}

async function listSmf(rel) {
    const url = SMF_BASE + '/api/files/' + smfEncode(smfAbs(rel, ''));
    let data;
    try {
        data = await httpGet(url);
    } catch (err) {
        return null;
    }
    const entries = (data && data.entries) || [];
    const dirs = [];
    const files = [];
    entries.forEach((e) => {
        const n = e.name;
        if (!n) {
            return;
        }
        if (e.is_dir === true) {
            dirs.push({ name: n });
        } else if (isImage(n)) {
            files.push({ name: n, size: e.size || 0 });
        }
    });
    dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    files.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return { dirs: dirs, files: files };
}

/* ---------- 取图 ---------- */

async function getThumb(src, rel, name) {
    const kind = SOURCES[src].kind;
    if (kind === 'local') {
        const file = path.resolve(LOCAL_ROOT, rel, name);
        if (file.indexOf(LOCAL_ROOT + path.sep) !== 0) {
            return null;
        }
        const st = fs.statSync(file);
        return { file: file, size: st.size, type: mimeOf(name) };
    }
    /* smf：缩略图由 smf 自己生成、自己缓存，这层只转发 */
    return {
        url: SMF_BASE + '/api/thumb/' + smfEncode(smfAbs(rel, name)) + '?size=' + THUMB_SIZE,
        type: 'image/png'
    };
}

async function getFull(src, rel, name) {
    const kind = SOURCES[src].kind;
    if (kind === 'local') {
        const file = path.resolve(LOCAL_ROOT, rel, name);
        if (file.indexOf(LOCAL_ROOT + path.sep) !== 0) {
            return null;
        }
        const st = fs.statSync(file);
        return { file: file, size: st.size, type: mimeOf(name) };
    }
    /* smf：直接把原图转发给电视，不压缩、不落盘 */
    return {
        url: SMF_BASE + '/api/content/' + smfEncode(smfAbs(rel, name)),
        type: mimeOf(name)
    };
}

function mimeOf(name) {
    const e = path.extname(name).toLowerCase();
    if (e === '.png') { return 'image/png'; }
    if (e === '.webp') { return 'image/webp'; }
    if (e === '.gif') { return 'image/gif'; }
    if (e === '.bmp') { return 'image/bmp'; }
    return 'image/jpeg';
}

/* ---------- HTTP 输出 ---------- */

function sendBuf(res, buf, type, cacheable) {
    res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': buf.length,
        'Cache-Control': cacheable ? 'private, max-age=86400' : 'no-store, must-revalidate'
    });
    res.end(buf);
}

/** 带 Range 的本地文件（给大图用）。 */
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

/** 一张图三种来路：本地文件 / 远端转发 / 已经在内存里。 */
function sendImage(req, res, v) {
    if (v.file) {
        sendFileRange(req, res, v.file, v.type);
    } else if (v.url) {
        sendRemoteRange(req, res, v.url, v.type);
    } else {
        sendBuf(res, v.buf, v.type, true);
    }
}

/**
 * 远端（share-my-file）的图直接转发给电视：透传 Range，不压缩也不落盘。
 */
function sendRemoteRange(req, res, url, type) {
    const headers = {};
    if (req.headers.range) {
        headers.Range = req.headers.range;
    }
    const r = http.get(url, { headers: headers }, (up) => {
        if (up.statusCode !== 200 && up.statusCode !== 206) {
            up.resume();
            res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('502');
            return;
        }
        const out = {
            'Content-Type': up.headers['content-type'] || type,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'private, max-age=86400'
        };
        if (up.headers['content-length']) {
            out['Content-Length'] = up.headers['content-length'];
        }
        if (up.headers['content-range']) {
            out['Content-Range'] = up.headers['content-range'];
        }
        res.writeHead(up.statusCode, out);
        up.pipe(res);
    });
    r.on('error', (err) => {
        console.error('取图失败：' + (err && err.message ? err.message : err));
        if (!res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('502');
        } else {
            res.destroy();
        }
    });
    r.setTimeout(30000, () => { r.destroy(new Error('请求超时：' + url)); });
}

/**
 * 入口：action = list | thumb | full
 */
async function handle(req, res, action, query) {
    const src = ACTIVE;                    // 源在服务端定，请求里不再带 src
    if (!SOURCES[src]) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('bad src');
        return;
    }
    const rel = safeRel(query.get('dir') || '');
    if (rel === null) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 forbidden');
        return;
    }

    if (action === 'list') {
        const data = SOURCES[src].kind === 'local'
            ? listLocal(rel)
            : await listSmf(rel);
        if (!data) {
            res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'list failed' }));
            return;
        }
        const body = Buffer.from(JSON.stringify({
            label: SOURCES[src].label,
            dir: rel,
            dirs: data.dirs,
            files: data.files
        }), 'utf8');
        res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': body.length,
            'Cache-Control': 'no-store, must-revalidate'
        });
        res.end(body);
        return;
    }

    const name = safeName(query.get('file') || '');
    if (!name) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 forbidden');
        return;
    }

    try {
        if (action === 'thumb' || action === 'full') {
            const v = action === 'thumb' ? await getThumb(src, rel, name) : await getFull(src, rel, name);
            if (!v) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('404');
                return;
            }
            sendImage(req, res, v);
            return;
        }
    } catch (err) {
        console.error('取图失败：' + (err && err.message ? err.message : err));
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('502');
        return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
}

module.exports = { handle: handle };
