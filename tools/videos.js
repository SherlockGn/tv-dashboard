/**
 * 视频浏览的后端：全部走 share-my-file 的 HTTP 接口。
 *
 * 为什么不直接读本地文件：SMF 是另一台机器，G: 盘在那台机器上，本机读不到，
 * 所以列表、缩略图、视频流都转发给 SMF，本机一个字节都不落盘。
 *
 * 接口：
 *   GET /api/vb/list?dir=                列一层：{ label, dirs:[{name}], files:[{name,size}] }
 *   GET /api/vb/thumb?dir=&file=         缩略图（转发 SMF /api/thumb，缩略图由 SMF 生成和缓存）
 *   GET /api/vb/full?dir=&file=          视频文件（转发 SMF /api/content，透传 Range，能拖进度）
 *
 * 路径只允许在根目录下面（不许 ..、不许绝对路径），文件名不许带分隔符。
 */
const path = require('path');
const http = require('http');

const SMF_BASE = process.env.SMF_BASE || 'http://share-my-file.com:9007';
const SMF_ROOT = process.env.SMF_VIDEO_ROOT || 'G:/Sing Along';

const VIDEO_EXT = ['.mp4', '.webm', '.mkv', '.mov', '.m4v', '.avi'];
const THUMB_SIZE = 320;        // 缩略图长边（SMF 的 /api/thumb 上限 512）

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

/** 文件名：单个名字 + 视频后缀。 */
function safeName(name) {
    if (!name || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0) {
        return null;
    }
    if (name === '.' || name === '..') {
        return null;
    }
    if (VIDEO_EXT.indexOf(path.extname(name).toLowerCase()) < 0) {
        return null;
    }
    return name;
}

function isVideo(name) {
    return VIDEO_EXT.indexOf(path.extname(name).toLowerCase()) >= 0;
}

function mimeOf(name) {
    const e = path.extname(name).toLowerCase();
    if (e === '.webm') { return 'video/webm'; }
    if (e === '.mkv') { return 'video/x-matroska'; }
    if (e === '.mov') { return 'video/quicktime'; }
    return 'video/mp4';
}

/* ---------- SMF 路径 ---------- */

/** 'G:/Sing Along/x.mp4' → 'G%3A/Sing%20Along/x.mp4'（每段各自编码） */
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
        req.setTimeout(20000, () => { req.destroy(new Error('请求超时：' + url)); });
    });
}

/* ---------- 列表 ---------- */

async function listSmf(rel) {
    const url = SMF_BASE + '/api/files/' + smfEncode(smfAbs(rel, ''));
    let data;
    try {
        data = await httpGetJson(url);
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
        } else if (isVideo(n)) {
            files.push({ name: n, size: e.size || 0 });
        }
    });
    dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    files.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return { dirs: dirs, files: files };
}

/* ---------- 取缩略图 / 视频文件 ---------- */

function getThumb(rel, name) {
    /* 缩略图由 SMF 生成、自己缓存，这层只转发 */
    return {
        url: SMF_BASE + '/api/thumb/' + smfEncode(smfAbs(rel, name)) + '?size=' + THUMB_SIZE,
        type: 'image/png'
    };
}

function getFull(rel, name) {
    /* 视频直接转发给电视，不落盘、不转码 */
    return {
        url: SMF_BASE + '/api/content/' + smfEncode(smfAbs(rel, name)),
        type: mimeOf(name)
    };
}

/* ---------- HTTP 输出 ---------- */

/**
 * 远端（share-my-file）的文件直接转发给电视：透传 Range，能拖进度。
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
        console.error('取视频失败：' + (err && err.message ? err.message : err));
        if (!res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('502');
        } else {
            res.destroy();
        }
    });
    r.setTimeout(60000, () => { r.destroy(new Error('请求超时：' + url)); });
}

/**
 * 入口：action = list | thumb | full
 */
async function handle(req, res, action, query) {
    const rel = safeRel(query.get('dir') || '');
    if (rel === null) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 forbidden');
        return;
    }

    if (action === 'list') {
        const data = await listSmf(rel);
        if (!data) {
            res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'list failed' }));
            return;
        }
        const body = Buffer.from(JSON.stringify({
            label: 'Sing Along',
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

    if (action === 'thumb' || action === 'full') {
        const v = action === 'thumb' ? getThumb(rel, name) : getFull(rel, name);
        sendRemoteRange(req, res, v.url, v.type);
        return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
}

module.exports = { handle: handle };
