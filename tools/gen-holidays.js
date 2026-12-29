/**
 * 更新节假日 / 调休数据（exe 目录的 holidays.json）。
 *
 *   npm run holidays        或   node --use-system-ca tools/gen-holidays.js
 *
 * 从 npm registry 拉最新的 chinese-holidays 包，把它 data/<年份>.json 合并成：
 *   { "2026": [ { name, start, end, type } ] }
 * type: holiday = 法定节假日放假；workingday = 调休上班日。
 *
 * 零依赖：registry 给的 tar.gz 用 Node 自带的 zlib 解 + 最小 tar 解析。
 * --use-system-ca 是必须的：本机有 MITM 代理，不加 Node 不认它的证书。
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const https = require('https');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'server', 'target', 'release', 'holidays.json');
const META_URL = 'https://registry.npmjs.org/chinese-holidays/latest';

/** 下载一个 URL 的全部内容（最多跟 3 次重定向） */
function download(url, redirects) {
    return new Promise((resolve, reject) => {
        https.get(url, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location &&
                (redirects || 0) < 3) {
                res.resume();
                resolve(download(new URL(res.headers.location, url).href, (redirects || 0) + 1));
                return;
            }
            if (res.statusCode !== 200) {
                res.resume();
                reject(new Error('HTTP ' + res.statusCode + ' ' + url));
                return;
            }
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => resolve(Buffer.concat(chunks)));
            res.on('error', reject);
        }).on('error', reject);
    });
}

/** 最小 tar 解析：只要普通文件的 名字 → 内容 */
function untar(buf) {
    const files = {};
    let off = 0;
    while (off + 512 <= buf.length) {
        const hdr = buf.slice(off, off + 512);
        const name = hdr.slice(0, 100).toString('utf8').replace(/\0.*$/, '');
        if (!name) {
            break;      // 全零块 = 结束
        }
        const size = parseInt(hdr.slice(124, 136).toString('ascii').replace(/\0.*$/, '').trim() || '0', 8);
        const type = String.fromCharCode(hdr[156]);
        if (type === '0' || type === '\0') {
            files[name] = buf.slice(off + 512, off + 512 + size);
        }
        off += 512 + Math.ceil(size / 512) * 512;
    }
    return files;
}

async function main() {
    const meta = JSON.parse((await download(META_URL)).toString('utf8'));
    const tgz = await download(meta.dist.tarball);
    const files = untar(zlib.gunzipSync(tgz));

    const merged = {};
    Object.keys(files)
        .filter((n) => /^package\/data\/\d{4}\.json$/.test(n))
        .sort()
        .forEach((n) => {
            const year = n.match(/(\d{4})\.json$/)[1];
            const list = JSON.parse(files[n].toString('utf8'));
            merged[year] = list.map((h) => ({
                name: h.name,
                start: h.range[0],
                end: h.range[h.range.length - 1],
                type: h.type
            }));
        });

    const years = Object.keys(merged);
    if (!years.length) {
        throw new Error('包里没找到 data/<年份>.json');
    }
    fs.writeFileSync(OUT, JSON.stringify(merged, null, 1) + '\n');
    const count = years.reduce((s, y) => s + merged[y].length, 0);
    console.log('已更新 ' + OUT + '：chinese-holidays@' + meta.version + '，' +
        years.length + ' 年（' + years[0] + '–' + years[years.length - 1] + '），共 ' + count + ' 条');
}

main().catch((err) => {
    console.error('更新失败：' + (err && err.message ? err.message : err));
    process.exit(1);
});
