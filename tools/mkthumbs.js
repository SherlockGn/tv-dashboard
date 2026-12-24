/**
 * 批量预热缩略图：把相册里的图挨个过一遍 share-my-file 的 /api/thumb，
 * 让它把缩略图生成好并缓存住（/api/cache 的字节数会涨）。
 *
 * 用法：
 *   node tools/mkthumbs.js                        预热 G:/喵喵相册
 *   node tools/mkthumbs.js "G:/别的相册"           换目录
 *   node tools/mkthumbs.js "G:/喵喵相册" 512        换尺寸
 *
 * 只做 GET，不改任何文件。
 */
const http = require('http');

const SMF_BASE = process.env.SMF_BASE || 'http://share-my-file.com:9007';
const ROOT = process.argv[2] || 'G:/喵喵相册';
const SIZE = process.argv[3] || 320;
const CONC = Number(process.env.THUMB_CONC) || 8;

const IMG_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'];

/** 'G:/喵喵相册/百日' → 'G%3A/%E5%96%B5...'（每段单独编码，斜杠保留） */
function enc(p) {
    return p.split('/').map(encodeURIComponent).join('/');
}

function get(url, binary) {
    return new Promise((resolve, reject) => {
        const req = http.get(url, (res) => {
            if (res.statusCode !== 200) {
                res.resume();
                reject(new Error('HTTP ' + res.statusCode));
                return;
            }
            if (!binary) {
                let body = '';
                res.setEncoding('utf8');
                res.on('data', (c) => { body += c; });
                res.on('end', () => resolve(body));
                return;
            }
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => resolve(Buffer.concat(chunks)));
        });
        req.on('error', reject);
        req.setTimeout(30000, () => req.destroy(new Error('超时')));
    });
}

function isImage(name) {
    return IMG_EXT.indexOf(require('path').extname(name).toLowerCase()) >= 0;
}

async function main() {
    const t0 = Date.now();
    const tree = JSON.parse(await get(SMF_BASE + '/api/tree/' + enc(ROOT), false));
    const entries = Array.isArray(tree) ? tree : (tree.entries || []);
    const files = entries.filter((e) => !e.is_dir && isImage(e.rel || ''));
    console.log('目录：' + ROOT + '，共 ' + files.length + ' 张图');

    let done = 0;
    let bytes = 0;
    let failed = 0;
    const errs = [];

    async function one(rel) {
        const url = SMF_BASE + '/api/thumb/' + enc(ROOT + '/' + rel) + '?size=' + SIZE;
        try {
            const buf = await get(url, true);
            bytes += buf.length;
        } catch (err) {
            failed++;
            if (errs.length < 10) {
                errs.push(rel + ' → ' + err.message);
            }
        }
        done++;
        if (done % 50 === 0 || done === files.length) {
            console.log('  ' + done + '/' + files.length + '  ' +
                (bytes / 1048576).toFixed(1) + ' MB  失败 ' + failed +
                '  ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
        }
    }

    /* 一批一批地跑，最多 CONC 个并发 */
    for (let i = 0; i < files.length; i += CONC) {
        const slice = files.slice(i, i + CONC);
        await Promise.all(slice.map((f) => one(f.rel)));
    }

    console.log('完成：' + done + ' 张，' + (bytes / 1048576).toFixed(1) + ' MB，' +
        '失败 ' + failed + '，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
    if (errs.length) {
        console.log('失败样例：');
        errs.forEach((e) => console.log('  ' + e));
    }
    console.log('smf 缓存现在是：' + await get(SMF_BASE + '/api/cache', false));
}

main().catch((e) => {
    console.error('出错：' + (e && e.message ? e.message : e));
    process.exit(1);
});
