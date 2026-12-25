/**
 * 校验日历拼图：366 个日期（12 月 × 31 日，但 2 月只到 28/29）是否都有解。
 *
 *   node tools/calendar-verify.mjs
 *
 * 棋盘和拼图数据在 web-src/src/apps/calendarPuzzleLayout.mjs。
 */
import { BOARD, PIECES } from '../web-src/src/apps/calendarPuzzleLayout.mjs';
import { solve } from '../web-src/src/apps/calendarSolver.mjs';

const MONTH_CELLS = BOARD.cells.filter((c) => c.kind === 'month');
const DAY_CELLS = BOARD.cells.filter((c) => c.kind === 'day');

function openCells(month, day) {
    const m = MONTH_CELLS.filter((c) => c.index === month)[0];
    const d = DAY_CELLS.filter((c) => c.index === day)[0];
    if (!m || !d) {
        return null;
    }
    return [m, d];
}

let bad = 0;
let count = 0;
const t0 = Date.now();
for (let mo = 1; mo <= 12; mo++) {
    const days = (mo === 2) ? 28 : 31;
    for (let da = 1; da <= days; da++) {
        const oc = openCells(mo, da);
        if (!oc) {
            console.log('缺格子：' + mo + '/' + da);
            bad++;
            continue;
        }
        const s = solve(BOARD, PIECES, oc);
        count++;
        if (!s) {
            console.log('无解：' + mo + '/' + da);
            bad++;
        }
    }
}
console.log('棋盘 ' + BOARD.cols + '×' + BOARD.rows + '，' + BOARD.cells.length + ' 格；拼图 ' + PIECES.length + ' 块');
console.log('检查 ' + count + ' 个日期，无解 ' + bad + ' 个，用时 ' + (Date.now() - t0) + ' ms');
