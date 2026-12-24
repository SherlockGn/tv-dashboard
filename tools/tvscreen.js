#!/usr/bin/env node
/**
 * 电视截图：adb screencap -> PNG 文件，自动剥掉 wrapper 多余输出。
 *
 *   node tools/tvscreen.js [输出文件] [设备地址]
 *   node tools/tvscreen.js                       → tv-screen.png，默认设备 192.168.31.187:5555
 *   node tools/tvscreen.js shot.png 192.168.1.5:5555
 *
 * 说明：这台机器上的 adb 调用会经过一层 wrapper，stdout 里会多出一行
 * "Init wrapper sys mutex successful. Pid:..."，直接重定向会污染 PNG，
 * 所以这里按 PNG 魔数（89 50 4e 47）截取真正的图片数据。
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ADB = process.env.ADB || 'C:/Users/Neko Gong/Downloads/adbtools/platform-tools/adb.exe';
const OUT = process.argv[2] || path.join(os.homedir(), 'Downloads', 'tv-screen.png');
const DEVICE = process.argv[3] || '192.168.31.187:5555';
const REMOTE = '/sdcard/tv-screen-tmp.png';

function adb(args, opts) {
    return execFileSync(ADB, args, Object.assign({ encoding: 'buffer' }, opts || {}));
}

// 1. 设备在不在
let devices = '';
try {
    devices = adb(['devices']).toString('utf8');
} catch (err) {
    console.error('adb 调用失败：' + (err.message || err));
    process.exit(1);
}
if (devices.indexOf(DEVICE) < 0 || devices.indexOf(DEVICE + '\tdevice') < 0) {
    console.error('设备不在线，先连接：adb connect ' + DEVICE);
    console.error(devices.trim());
    process.exit(1);
}

// 2. 在电视上截屏
adb(['-s', DEVICE, 'shell', 'screencap', '-p', REMOTE]);

// 3. 拉回来（pull 的输出也会带 wrapper 前缀，所以按魔数切）
const raw = adb(['-s', DEVICE, 'pull', REMOTE, OUT]);
adb(['-s', DEVICE, 'shell', 'rm', '-f', REMOTE]);

const buf = fs.readFileSync(OUT);
const magic = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const idx = buf.indexOf(magic);
if (idx < 0) {
    console.error('拉回来的文件不是 PNG：' + OUT);
    process.exit(1);
}
if (idx > 0) {
    fs.writeFileSync(OUT, buf.slice(idx));
    console.log('剥掉了 ' + idx + ' 字节 wrapper 前缀');
}
console.log('已保存：' + OUT + '（' + fs.statSync(OUT).size + ' 字节）');
