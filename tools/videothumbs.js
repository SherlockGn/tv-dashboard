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
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', 'videos');
const OUT = path.join(ROOT, '.thumb');
const PS1 = path.join(__dirname, 'shellthumbs.ps1');
const FORCE = process.argv.indexOf('--force') >= 0;
const W = 480, H = 270;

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

if (!fs.existsSync(ROOT)) { console.log('没有 videos/ 目录'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const files = walk(ROOT, []).sort();
let skipped = 0;
const todo = [];
files.forEach((rel) => {
    const out = path.join(OUT, guidOf(rel) + '.jpg');
    if (!FORCE && fs.existsSync(out) && fs.statSync(out).size > 0) {
        skipped++;
        return;
    }
    todo.push({ in: path.join(ROOT, rel), out: out, rel: rel });
});
console.log('找到 ' + files.length + ' 个 webm：跳过 ' + skipped + '，要生成 ' + todo.length);
if (todo.length) {
    const list = path.join(os.tmpdir(), 'videothumbs-' + process.pid + '.json');
    fs.writeFileSync(list, JSON.stringify(todo), 'utf8');
    const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1,
        '-List', list, '-W', String(W), '-H', String(H)], { encoding: 'utf8' });
    try { fs.unlinkSync(list); } catch (err) { /* ignore */ }
    let fail = 0, done = 0;
    (r.stdout || '').split(/\r?\n/).forEach((line) => {
        if (line.indexOf('done ') === 0) {
            const t = todo[parseInt(line.slice(5), 10)];
            if (!t) { return; }
            done++;
            console.log('生成 ' + t.rel + ' → ' + path.basename(t.out));
        } else if (line.indexOf('FAIL ') === 0) {
            fail++;
            const m = /^FAIL (\d+)(.*)$/.exec(line);
            console.log('失败 ' + (m && todo[+m[1]] ? todo[+m[1]].rel : line) + (m ? m[2] : ''));
        }
    });
    if (r.status !== 0 || fail) {
        if (r.stderr) { console.log(r.stderr.trim()); }
        if (!fail) { console.log('powershell 退出码 ' + r.status); }
        console.log('成功 ' + done + '，失败 ' + (fail || (todo.length - done)));
        process.exit(1);
    }
    console.log('完成：新生成 ' + done + '，跳过 ' + skipped + ' → ' + OUT);
} else {
    console.log('都齐了 → ' + OUT);
}
