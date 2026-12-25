#!/usr/bin/env node
/**
 * 给 videos/ 下所有 .webm 生成缩略图，平铺放到 videos/.thumb/<guid>.jpg
 *
 * 缩略图不用 ffmpeg，走 Windows 资源管理器的 Shell 缩略图接口（IShellItemImageFactory），
 * 见同目录 shellthumbs.ps1。
 *
 * 文件名 guid 由视频的相对路径算出来（如 "动画/Sleeping bunnies.webm" → md5 → 标准 UUID 格式），
 * 所以查找是 O(1)、不用索引文件：同一路径永远得到同一个 guid，直接拼 .thumb/<guid>.jpg 即可。
 * 改视频名 / 挪文件夹会得到新 guid，重跑脚本就补上。
 *
 * 用法：node tools/videothumbs.js [--force]
 *   --force  已有的缩略图也重新生成
 *
 * 服务器启动时也会调 ensureThumbs()，保证「缩略图先有、视频才上」——网页上永远拿得到图，
 * 还没有的用默认图顶着。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { videoGuid } = require('./videoguid');

const ROOT = path.join(__dirname, '..', 'videos');
const OUT = path.join(ROOT, '.thumb');
const PS1 = path.join(__dirname, 'shellthumbs.ps1');
const W = 480, H = 270;

/** 相对路径 → 确定性 guid（uuid 格式，md5 派生）；和 tools/videoguid.js 同一套算法 */
function guidOf(rel) {
    return videoGuid(rel);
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

/**
 * 补齐缺失的缩略图（已有的跳过）。
 * 返回 { done, skipped, fail }；出错不抛，调用方不该因为缩略图挂掉。
 *
 * 这是「跑之前」的步骤，不是运行时兜底：缩略图必须在 app 起来之前就生成好，
 * 挂在 web-src 的 prebuild 上（npm run build 会先跑它）。
 */
function ensureThumbs(force) {
    if (!fs.existsSync(ROOT)) {
        return { done: 0, skipped: 0, fail: 0, total: 0 };
    }
    fs.mkdirSync(OUT, { recursive: true });
    const files = walk(ROOT, []).sort();
    let skipped = 0;
    const todo = [];
    files.forEach((rel) => {
        const out = path.join(OUT, guidOf(rel) + '.jpg');
        if (!force && fs.existsSync(out) && fs.statSync(out).size > 0) {
            skipped++;
            return;
        }
        todo.push({ in: path.join(ROOT, rel), out: out, rel: rel });
    });
    if (!todo.length) {
        return { done: 0, skipped: skipped, fail: 0, total: files.length };
    }
    const list = path.join(os.tmpdir(), 'videothumbs-' + process.pid + '.json');
    fs.writeFileSync(list, JSON.stringify(todo), 'utf8');
    const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1,
        '-List', list, '-W', String(W), '-H', String(H)], { encoding: 'utf8' });
    try { fs.unlinkSync(list); } catch (err) { /* ignore */ }
    let fail = 0, done = 0;
    (r.stdout || '').split(/\r?\n/).forEach((line) => {
        if (line.indexOf('done ') === 0) {
            done++;
        } else if (line.indexOf('FAIL ') === 0) {
            fail++;
            const m = /^FAIL (\d+)(.*)$/.exec(line);
            console.log('  失败 ' + (m && todo[+m[1]] ? todo[+m[1]].rel : line) + (m ? m[2] : ''));
        }
    });
    if (fail && r.stderr) {
        console.log('  ' + r.stderr.trim().split('\n').pop());
    }
    return { done: done, skipped: skipped, fail: fail, total: files.length };
}

module.exports = { ensureThumbs, guidOf, OUT };

/* 直接跑这个文件时当命令行用 */
if (require.main === module) {
    const force = process.argv.indexOf('--force') >= 0;
    const st = ensureThumbs(force);
    if (st.fail) {
        console.log('成功 ' + st.done + '，失败 ' + st.fail + ' → ' + OUT);
        process.exit(1);
    }
    if (!st.done) {
        console.log('都齐了（' + st.total + ' 个视频）→ ' + OUT);
    } else {
        console.log('新生成 ' + st.done + '，跳过 ' + st.skipped + ' → ' + OUT);
    }
}
