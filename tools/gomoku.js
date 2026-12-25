/**
 * 五子棋 AI：无状态封装 Rapfi 引擎（Piskvork / Gomocup 协议）。
 *
 * 服务端不保存任何棋局：前端每次把完整落子顺序发过来（moves），
 * 这里把整盘棋用 BOARD 命令喂给引擎，拿回一手坐标。
 *
 * 引擎文件放在仓库根目录 rapfi/（GPL-3.0 二进制，已 gitignore，不入库）：
 *   pbrain-rapfi-windows-avx2.exe（没有 AVX2 时退回 sse）
 *   config.toml  mix9svqfreestyle_bsmix.bin.lz4  model210901.bin
 * 目录可用环境变量 RAPFI_DIR / RAPFI_EXE 覆盖。
 *
 * 接口：POST /api/gomoku/move
 *   请求 { moves: [[x,y], ...], color: 'black' | 'white', ms?: 思考毫秒 }
 *   moves 按落子先后排列，0 是黑、1 是白……；color 是让引擎执的颜色
 *   回复 { move: [x,y], ms: 耗时 }   坐标 0..14，左上角 (0,0)
 *   出错 { error: '...' }
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SIZE = 15;
const DIR = process.env.RAPFI_DIR || path.join(__dirname, '..', 'rapfi');
const EXES = ['pbrain-rapfi-windows-avx2.exe', 'pbrain-rapfi-windows-sse.exe'];
const MAX_BODY = 65536;

let child = null;
let outBuf = '';
let waiter = null; // { test, resolve, reject, timer }
let chain = Promise.resolve();

function findExe() {
    if (process.env.RAPFI_EXE) {
        return process.env.RAPFI_EXE;
    }
    for (const name of EXES) {
        const p = path.join(DIR, name);
        if (fs.existsSync(p)) {
            return p;
        }
    }
    return '';
}

function failWaiter(err) {
    if (!waiter) {
        return;
    }
    const w = waiter;
    waiter = null;
    clearTimeout(w.timer);
    w.reject(err);
}

function onDead(c, err) {
    if (child !== c) {
        return;
    }
    child = null;
    try {
        c.kill();
    } catch (e) {
        /* 已退出 */
    }
    failWaiter(err);
}

function onLine(line) {
    if (!line || !waiter) {
        return;
    }
    if (line.indexOf('ERROR') === 0) {
        // 引擎报错（比如坐标非法）：这次请求直接失败
        failWaiter(new Error(line.slice(0, 120)));
        return;
    }
    if (waiter.test(line)) {
        const w = waiter;
        waiter = null;
        clearTimeout(w.timer);
        w.resolve(line);
    }
}

function onData(c, d) {
    if (c !== child) {
        return;
    }
    outBuf += d;
    let i;
    while ((i = outBuf.indexOf('\n')) >= 0) {
        const line = outBuf.slice(0, i).replace(/\r$/, '').trim();
        outBuf = outBuf.slice(i + 1);
        onLine(line);
    }
}

function ensureChild() {
    if (child && child.exitCode === null) {
        return child;
    }
    const exe = findExe();
    if (!exe) {
        throw new Error('找不到 Rapfi 引擎：' + DIR);
    }
    outBuf = '';
    const c = spawn(exe, [], { cwd: DIR, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    child = c;
    c.stdout.setEncoding('utf8');
    c.stdout.on('data', (d) => onData(c, d));
    c.stderr.on('data', () => {});
    c.on('error', (e) => onDead(c, e));
    c.on('exit', (code) => onDead(c, new Error('引擎退出 ' + code)));
    c.stdin.on('error', () => {});
    return c;
}

function killChild() {
    const c = child;
    child = null;
    outBuf = '';
    if (c) {
        try {
            c.kill();
        } catch (e) {
            /* 已退出 */
        }
    }
}

// 等一行满足 test 的输出；超时就杀掉引擎下次重起
function expect(c, test, ms) {
    return new Promise((resolve, reject) => {
        if (c !== child) {
            reject(new Error('引擎已退出'));
            return;
        }
        failWaiter(new Error('请求被替换'));
        const timer = setTimeout(() => {
            if (waiter && waiter.timer === timer) {
                waiter = null;
                killChild();
                reject(new Error('引擎超时'));
            }
        }, ms);
        waiter = { test, resolve, reject, timer };
    });
}

async function ask(moves, color, ms) {
    const c = ensureChild();
    const send = (s) => c.stdin.write(s + '\n');

    // 1. 重置棋盘：START 15 → OK
    let p = expect(c, (l) => l === 'OK', 15000);
    send('START ' + SIZE);
    await p;

    // 2. 规则 / 时间（无回复）
    send('INFO RULE 0'); // freestyle 无禁手
    send('INFO TIMEOUT_TURN ' + ms);
    send('INFO THREAD_NUM 1');

    // 3. 摆上全部棋子：1=自己 2=对手，第一颗非墙棋子决定引擎颜色
    p = expect(c, (l) => /^\d{1,2},\d{1,2}$/.test(l), ms + 8000);
    if (moves.length === 0) {
        send('BEGIN'); // 空盘：引擎执黑先走
    } else {
        send('BOARD');
        moves.forEach((m, i) => {
            const side = i % 2 === 0 ? 'black' : 'white';
            send(m[0] + ',' + m[1] + ',' + (side === color ? '1' : '2'));
        });
        send('DONE');
    }
    const line = await p;
    const parts = line.split(',');
    return [parseInt(parts[0], 10), parseInt(parts[1], 10)];
}

function enqueue(fn) {
    const p = chain.then(fn);
    chain = p.then(() => {}, () => {});
    return p;
}

function validMove(m) {
    return Array.isArray(m) && m.length === 2 &&
        Number.isInteger(m[0]) && Number.isInteger(m[1]) &&
        m[0] >= 0 && m[0] < SIZE && m[1] >= 0 && m[1] < SIZE;
}

function handle(req, res, sendJson) {
    if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'POST only' });
        return;
    }
    let body = '';
    let tooBig = false;
    req.setEncoding('utf8');
    req.on('data', (x) => {
        body += x;
        if (body.length > MAX_BODY) {
            tooBig = true;
            req.destroy();
        }
    });
    req.on('end', () => {
        if (tooBig) {
            return;
        }
        let q;
        try {
            q = JSON.parse(body || '{}');
        } catch (e) {
            sendJson(res, 400, { error: 'bad json' });
            return;
        }
        const moves = q.moves;
        const color = q.color;
        if (!Array.isArray(moves) || moves.length > SIZE * SIZE ||
            (color !== 'black' && color !== 'white')) {
            sendJson(res, 400, { error: 'bad request' });
            return;
        }
        const seen = {};
        for (const m of moves) {
            if (!validMove(m)) {
                sendJson(res, 400, { error: 'bad move' });
                return;
            }
            const k = m[0] + ',' + m[1];
            if (seen[k]) {
                sendJson(res, 400, { error: 'duplicate move' });
                return;
            }
            seen[k] = true;
        }
        const toMove = moves.length % 2 === 0 ? 'black' : 'white';
        if (color !== toMove) {
            sendJson(res, 400, { error: 'not ' + color + ' turn' });
            return;
        }
        let ms = Number(q.ms);
        if (!(ms > 0)) {
            ms = 1000;
        }
        ms = Math.max(200, Math.min(5000, Math.round(ms)));
        const t0 = Date.now();
        enqueue(() => ask(moves, color, ms)).then((move) => {
            sendJson(res, 200, { move, ms: Date.now() - t0 });
        }, (err) => {
            sendJson(res, 500, { error: String(err && err.message || err) });
        });
    });
}

// 服务一起就把引擎拉起来（加载权重 ~1 秒），免得第一手额外等
setTimeout(() => {
    try {
        ensureChild();
    } catch (e) {
        /* 没装引擎时不影响其它接口，请求时再报错 */
    }
}, 0);

process.on('exit', killChild);

module.exports = { handle };
