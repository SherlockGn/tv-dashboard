/**
 * 生成启动图标和 Android TV 的 banner（横幅）。
 * 零依赖：手写 PNG 编码（zlib 是 Node 内置）。
 *
 *   node tools/gen-icons.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/* ---------- PNG 编码 ---------- */
const CRC_TABLE = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c;
    }
    return t;
})();

function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // color type: RGBA
    const stride = width * 4;
    const raw = Buffer.alloc((stride + 1) * height);
    for (let y = 0; y < height; y++) {
        raw[y * (stride + 1)] = 0; // filter type: none
        rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
    }
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', ihdr),
        chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

/* ---------- 画布 ---------- */
function canvas(width, height, bg) {
    const buf = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i++) {
        buf[i * 4] = bg[0];
        buf[i * 4 + 1] = bg[1];
        buf[i * 4 + 2] = bg[2];
        buf[i * 4 + 3] = 255;
    }
    return buf;
}

function blend(buf, width, height, x, y, color, alpha) {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    const a = Math.max(0, Math.min(1, alpha));
    buf[i] = Math.round(buf[i] * (1 - a) + color[0] * a);
    buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + color[1] * a);
    buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + color[2] * a);
    buf[i + 3] = 255;
}

/** 圆角矩形，带 1px 抗锯齿边缘。 */
function roundRect(buf, width, height, x, y, w, h, r, color) {
    const x0 = Math.round(x), y0 = Math.round(y);
    const x1 = Math.round(x + w), y1 = Math.round(y + h);
    const rr = Math.min(r, w / 2, h / 2);
    for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
            const dx = Math.max(x0 + rr - px - 0.5, px + 0.5 - (x1 - rr), 0);
            const dy = Math.max(y0 + rr - py - 0.5, py + 0.5 - (y1 - rr), 0);
            const d = Math.sqrt(dx * dx + dy * dy);
            const alpha = Math.max(0, Math.min(1, rr - d + 0.5));
            if (alpha > 0) blend(buf, width, height, px, py, color, alpha);
        }
    }
}

/* ---------- 图形 ---------- */
const ACCENT = [79, 140, 255];
const WHITE = [255, 255, 255];
const BG = [11, 16, 32];
const CARD = [24, 33, 59];
const MUTED = [46, 58, 96];

/** 应用图标：圆角蓝底 + 白色屏幕 + 底座。 */
function drawIcon(size) {
    const buf = canvas(size, size, BG);
    const s = size / 192; // 以 192 为设计基准
    roundRect(buf, size, size, 0, 0, size, size, 44 * s, ACCENT);
    roundRect(buf, size, size, 40 * s, 44 * s, 112 * s, 74 * s, 10 * s, WHITE);
    roundRect(buf, size, size, 74 * s, 118 * s, 44 * s, 12 * s, 6 * s, WHITE);
    roundRect(buf, size, size, 46 * s, 130 * s, 100 * s, 12 * s, 6 * s, [38, 96, 214]);
    return buf;
}

/** Android TV 启动横幅：320x180（xhdpi）。 */
function drawBanner(width, height) {
    const buf = canvas(width, height, BG);
    const s = width / 320;
    roundRect(buf, width, height, 24 * s, 26 * s, 56 * s, 34 * s, 8 * s, ACCENT);
    roundRect(buf, width, height, 92 * s, 34 * s, 76 * s, 12 * s, 6 * s, WHITE);
    roundRect(buf, width, height, 92 * s, 52 * s, 46 * s, 8 * s, 4 * s, MUTED);
    roundRect(buf, width, height, 24 * s, 84 * s, 272 * s, 26 * s, 8 * s, CARD);
    roundRect(buf, width, height, 24 * s, 118 * s, 272 * s, 26 * s, 8 * s, CARD);
    roundRect(buf, width, height, 24 * s, 84 * s, 6 * s, 26 * s, 3 * s, ACCENT);
    roundRect(buf, width, height, 24 * s, 118 * s, 6 * s, 26 * s, 3 * s, ACCENT);
    return buf;
}

/* ---------- 输出 ---------- */
const resDir = path.join(__dirname, '..', 'app', 'src', 'main', 'res');

const icons = [
    ['mipmap-mdpi', 48],
    ['mipmap-hdpi', 72],
    ['mipmap-xhdpi', 96],
    ['mipmap-xxhdpi', 144],
    ['mipmap-xxxhdpi', 192]
];

for (const [dir, size] of icons) {
    const out = path.join(resDir, dir);
    fs.mkdirSync(out, { recursive: true });
    const png = encodePng(size, size, drawIcon(size));
    fs.writeFileSync(path.join(out, 'ic_launcher.png'), png);
    console.log(`${dir}/ic_launcher.png  ${size}x${size}  ${png.length} B`);
}

const bannerDir = path.join(resDir, 'drawable-xhdpi');
fs.mkdirSync(bannerDir, { recursive: true });
const banner = encodePng(320, 180, drawBanner(320, 180));
fs.writeFileSync(path.join(bannerDir, 'app_banner.png'), banner);
console.log(`drawable-xhdpi/app_banner.png  320x180  ${banner.length} B`);
