/**
 * 把 mp4 转成电视能播的 VP9/WebM。
 *
 * 为什么转码：电视的 WebView（Chrome 66）只解得动 VP9/VP8，
 * H.264 一律报 DECODER_ERROR_NOT_SUPPORTED。实测见 README。
 *
 * 用法：
 *   node tools/transcode.js <源目录> [输出目录]
 *   node tools/transcode.js "C:\Users\Neko Gong\Desktop\Sleeping Bunnies Sing Along"
 *
 * 源文件按文件名开头的 [分类] 分组（[动画] xxx.mp4 → videos/动画/xxx.webm）。
 * 源目录里没有 [分类] 前缀时，文件都放在 videos/根目录。
 *
 * 已经转过、且不比源文件旧的会被跳过，可以随时重跑。
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const FFMPEG = process.env.FFMPEG || 'ffmpeg';

const SRC = process.argv[2];
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '..', 'videos'));
const SRC_EXT = ['.mp4', '.m4v', '.mkv', '.mov', '.avi', '.webm', '.wmv', '.flv'];
// 默认单路：转码很吃 CPU，别把机器占满。机器闲的时候可以用 JOBS=2 加快。
const JOBS = Number(process.env.JOBS) || 1;

// 电视 960x540 的 CSS 视口，但源是 640x426，保持原分辨率即可
const VP9_ARGS = [
    '-c:v', 'libvpx-vp9',
    '-b:v', '0',
    '-crf', '36',
    '-row-mt', '1',
    '-cpu-used', '8',
    '-deadline', 'realtime',
    '-c:a', 'libopus',
    '-b:a', '64k'
];

function listSources(dir) {
    let names = [];
    try {
        names = fs.readdirSync(dir);
    } catch (err) {
        console.error('读不了源目录：' + dir);
        process.exit(1);
    }
    return names.filter((n) => SRC_EXT.indexOf(path.extname(n).toLowerCase()) >= 0);
}

/** 文件名开头的 [分类] → 子文件夹名。 */
function categoryOf(name) {
    const m = /^\[([^\]]+)\]/.exec(name);
    return m ? m[1] : '';
}

function stripCategory(name) {
    return name.replace(/^\[[^\]]+\]\s*/, '');
}

function mtime(p) {
    try {
        return fs.statSync(p).mtimeMs;
    } catch (err) {
        return 0;
    }
}

function run(args) {
    return new Promise((resolve, reject) => {
        const p = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] });
        let err = '';
        p.stderr.on('data', (c) => { err += c; });
        p.on('error', reject);
        // 降优先级：转码是后台活，不该抢前台
        try {
            os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
        } catch (err2) { /* 拿不到就算了 */ }
        p.on('close', (code) => {
            if (code === 0) {
                resolve();
            } else {
                reject(new Error('ffmpeg 退出码 ' + code + '\n' + err.split('\n').slice(-6).join('\n')));
            }
        });
    });
}

async function main() {
    if (!SRC) {
        console.error('用法：node tools/transcode.js <源目录> [输出目录]');
        process.exit(1);
    }
    const srcDir = path.resolve(SRC);
    const names = listSources(srcDir);
    if (!names.length) {
        console.log('源目录里没有视频文件：' + srcDir);
        return;
    }

    const jobs = [];
    names.forEach((name) => {
        const cat = categoryOf(name);
        const outDir = cat ? path.join(OUT, cat) : OUT;
        const outName = stripCategory(name).replace(/\.[^.]+$/, '') + '.webm';
        const src = path.join(srcDir, name);
        const dst = path.join(outDir, outName);
        jobs.push({ name: name, src: src, dst: dst });
    });

    let done = 0;
    let failed = 0;
    const t0 = Date.now();

    async function worker() {
        while (jobs.length) {
            const job = jobs.shift();
            if (fs.existsSync(job.dst) && mtime(job.dst) >= mtime(job.src)) {
                done++;
                console.log('[' + done + '/' + (done + failed) + '] 跳过（已转过）' + path.basename(job.dst));
                continue;
            }
            fs.mkdirSync(path.dirname(job.dst), { recursive: true });
            try {
                await run(['-y', '-i', job.src, ...VP9_ARGS, job.dst]);
                done++;
                console.log('[' + done + '/' + (done + failed) + '] ✓ ' + path.relative(OUT, job.dst));
            } catch (err) {
                failed++;
                console.error('✗ ' + job.name + '：' + (err && err.message ? err.message : err));
            }
        }
    }

    console.log('源目录：' + srcDir);
    console.log('输出目录：' + OUT);
    console.log('共 ' + names.length + ' 个文件，并发 ' + JOBS + '\n');

    await Promise.all(Array.from({ length: JOBS }, () => worker()));

    const mins = ((Date.now() - t0) / 60000).toFixed(1);
    console.log('\n完成：成功 ' + done + '，失败 ' + failed + '，耗时 ' + mins + ' 分钟');
    if (failed) {
        process.exit(1);
    }
}

main();
