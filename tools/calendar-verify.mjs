/**
 * 校验日历拼图：12 月 × 31 日 × 7 个星期 = 2604 个组合是否都有解。
 *
 *   node tools/calendar-verify.mjs
 *
 * 棋盘和拼图数据在 web-src/src/apps/calendarPuzzleLayout.mjs。
 */
import { BOARD, PIECES } from '../web-src/src/apps/calendarPuzzleLayout.mjs';
import { solve } from '../web-src/src/apps/calendarSolver.mjs';

const MONTH_CELLS = BOARD.cells.filter((c) => c.kind === 'month');
const DAY_CELLS = BOARD.cells.filter((c) => c.kind === 'day');
const WEEK_CELLS = BOARD.cells.filter((c) => c.kind === 'week');

function openCells(month, day, week) {
    const m = MONTH_CELLS.filter((c) => c.index === month)[0];
    const d = DAY_CELLS.filter((c) => c.index === day)[0];
    const w = WEEK_CELLS.filter((c) => c.index === week)[0];
    if (!m || !d || !w) {
        return null;
    }
    return [m, d, w];
}

let bad = 0;
let count = 0;
const t0 = Date.now();
for (let mo = 1; mo <= 12; mo++) {
    for (let da = 1; da <= 31; da++) {
        for (let we = 0; we < 7; we++) {
            const oc = openCells(mo, da, we);
            if (!oc) {
                console.log('缺格子：' + mo + '/' + da + '/' + we);
                bad++;
                continue;
            }
            const s = solve(BOARD, PIECES, oc);
            count++;
            if (!s) {
                console.log('无解：' + mo + '/' + da + '/' + we);
                bad++;
            }
        }
    }
}
console.log('棋盘 ' + BOARD.cols + '×' + BOARD.rows + '，' + BOARD.cells.length + ' 格；拼图 ' + PIECES.length + ' 块');
console.log('检查 ' + count + ' 个日期组合，无解 ' + bad + ' 个，用时 ' + (Date.now() - t0) + ' ms');
