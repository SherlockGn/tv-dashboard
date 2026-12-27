#!/usr/bin/env node
/**
 * 生成 MP4 解码探测用的样本和页面（给电视 WebView 测 H.264 到底能不能解）。
 *
 *   node tools/mkprobe.js
 *
 * 产出（都在 dist/ 下，会被 npm run build 清掉）：
 *   dist/probe/*.mp4   6 个 6~10 秒的测试片（不同 profile / 分辨率 / 有无音轨）
 *   dist/probe.html    探测页：逐个真播一遍，结果写屏幕上，同时 POST 到 /api/save/probe
 *
 * 电视上打开方式：把 dist/dash.html 换成跳转到 /probe.html，然后按【菜单键】重载，
 * 结果会写进 saves/probe.json（服务器自动落盘，不用截图）。
 *
 * ffmpeg 从 PATH 取，也可以 FFMPEG=... 指定。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PROBE = path.join(DIST, 'probe');
const PAGE = path.join(__dirname, 'probe', 'mp4-probe.html');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

/* 样本：[文件名, 宽, 高, profile, level, 有无音轨] */
const CLIPS = [
    ['a-baseline-720.mp4', 1280, 720, 'baseline', '3.0', true],
    ['b-main-1080.mp4', 1920, 1080, 'main', '3.1', true],
    ['c-high-1080.mp4', 1920, 1080, 'high', '4.0', true],
    ['d-high-1080-noaudio.mp4', 1920, 1080, 'high', '4.0', false],
    ['e-baseline-1080.mp4', 1920, 1080, 'baseline', '4.0', true],
    ['f-audio-only.mp4', 0, 0, '', '', true]
];

function ff(args) {
    const r = spawnSync(FFMPEG, args, { encoding: 'utf8' });
    if (r.status !== 0) {
        throw new Error('ffmpeg 失败：' + (r.stderr || '').split('\n').slice(-4).join('\n'));
    }
}

function main() {
    fs.mkdirSync(PROBE, { recursive: true });
    CLIPS.forEach((c) => {
        const [name, w, h, profile, level, audio] = c;
        const dst = path.join(PROBE, name);
        const args = ['-y', '-v', 'error'];
        if (!w) {
            // 只有音轨
            args.push('-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '4',
                '-c:a', 'aac', '-b:a', '96k', dst);
        } else {
            args.push('-f', 'lavfi', '-i', 'testsrc2=size=' + w + 'x' + h + ':rate=25');
            if (audio) {
                args.push('-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100');
            }
            args.push('-t', '6', '-c:v', 'libx264', '-profile:v', profile, '-level', level,
                '-pix_fmt', 'yuv420p');
            if (audio) {
                args.push('-c:a', 'aac', '-b:a', '96k');
            }
            args.push('-movflags', '+faststart', dst);
        }
        ff(args);
        console.log('✓ ' + name);
    });
    fs.copyFileSync(PAGE, path.join(DIST, 'probe.html'));
    console.log('✓ dist/probe.html（从 tools/probe/mp4-probe.html 复制）');
}

main();
