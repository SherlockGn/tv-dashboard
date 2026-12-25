#!/usr/bin/env node
/**
 * 给 videos/ 下所有 .webm 生成缩略图，平铺放到 videos/.thumb/<guid>.jpg
 *
 * 文件名 guid 由视频的相对路径算出来（如 "动画/Sleeping bunnies.webm" → md5 → 标准 UUID 格式），
 * 所以查找是 O(1)、不用索引文件：同一路径永远得到同一个 guid，直接拼 .thumb/<guid>.jpg 即可。
 * 改视频名 / 挪文件夹会得到新 guid，重跑脚本就补上。
 *
 * 用法：node tools/videothumbs.js [--force]
 *   --force  已有的缩略图也重新生成
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..', 'videos');
const OUT = path.join(ROOT, '.thumb');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FORCE = process.argv.indexOf('--force') >= 0;
const CONC = 3;

/** 相对路径 → 确定性 guid（uuid 格式，md5 派生） */
function guidOf(rel) {
    const h = crypto.createHash('md5').update(rel.split(path.sep).join('/')).digest('hex');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-5' + h.slice(13, 16) + '-' +
        ((parseInt(h[16], 16) & 3) | 8).toString(16) + h.slice(17, 20) + '-' + h.slice(20, 32);
}

/** 递归找 .webm，跳过 .thumb；返回相对 videos/ 的路径 */
function walk(dir, out) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch (err) { return out; }
    names.forEach((n) => {
        if (n === '.thumb') { return; }
        const abs = path.join(dir, n);
        let st;
        try { st = fs.statSync(abs); } catch (err) { return; }
        if (st.isDirectory()) {
            walk(abs, out);
        } else if (path.extname(n).toLowerCase() === '.webm') {
            out.push(path.relative(ROOT, abs));
        }
    });
    return out;
}

function runOne(rel) {
    return new Promise((resolve) => {
        const src = path.join(ROOT, rel);
        const dst = path.join(OUT, guidOf(rel) + '.jpg');
        if (!FORCE && fs.existsSync(dst) && fs.statSync(dst).size > 0) {
            resolve('skip');
            return;
        }
        const tmp = dst + '.tmp.jpg';
        const tryAt = (ss) => new Promise((res) => {
            try { if (fs.existsSync(tmp)) { fs.unlinkSync(tmp); } } catch (err) { /* ignore */ }
            const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-ss', String(ss),
                '-i', src, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', '-y', tmp]);
            let err = '';
            p.stderr.on('data', (d) => { err += d; });
            p.on('error', () => res({ ok: false, ss: -1 }));
            p.on('close', (code) => {
                const ok = code === 0 && fs.existsSync(tmp) && fs.statSync(tmp).size > 0;
                res({ ok: ok, msg: err.trim() });
            });
        });
        Promise.resolve().then(async () => {
            let r = await tryAt(2);
            if (!r.ok && r.ss !== -1) { r = await tryAt(0); }
            if (!r.ok) {
                console.log('失败: ' + rel + (r.msg ? ' — ' + r.msg.split('\n').pop() : ''));
                resolve('fail');
                return;
            }
            fs.renameSync(tmp, dst);
            resolve('done');
        });
    });
}

(async () => {
    if (!fs.existsSync(ROOT)) { console.log('没有 videos/ 目录'); process.exit(1); }
    fs.mkdirSync(OUT, { recursive: true });
    const files = walk(ROOT, []).sort();
    console.log('找到 ' + files.length + ' 个 webm');
    let next = 0; const stat = { done: 0, skip: 0, fail: 0 };
    const worker = async () => {
        while (next < files.length) {
            const rel = files[next++];
            const r = await runOne(rel);
            stat[r] = (stat[r] || 0) + 1;
            if (r !== 'skip') { console.log((r === 'done' ? '生成 ' : '失败 ') + rel + ' → ' + guidOf(rel) + '.jpg'); }
        }
    };
    await Promise.all(Array.from({ length: CONC }, worker));
    console.log('完成：新生成 ' + stat.done + '，跳过 ' + stat.skip + '，失败 ' + stat.fail + ' → ' + OUT);
    if (stat.fail) { process.exit(1); }
})();
