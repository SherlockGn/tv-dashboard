/**
 * 日历拼图的数据（棋盘 + 拼图）。
 *
 * 棋盘是 8 行 × 7 列的「日历」，共 56 格，其中角上 6 格用不上 → 50 格可放：
 *
 *   第 0 行  一月 ~ 六月        （右边一格空着）
 *   第 1 行  七月 ~ 十二月      （右边一格空着）
 *   第 2~5 行 1 ~ 28 号，每行 7 个
 *   第 6 行  29 30 31 日 一 二 三
 *   第 7 行  （左四格空着）  四 五 六
 *
 * 10 块拼图盖住 47 格，只留下「今天所在的月份格」「今天所在的日期格」
 * 和「今天所在的星期格」空着。
 *
 * 棋盘 / 拼图跟 morefreeze/CalendarPuzzle 一致，
 * 12×31×7 = 2604 个日期组合全部有解（tools/calendar-verify.mjs 验过）。
 *
 * 格子坐标 (x, y) 从左上角 (0,0) 开始。
 */
const MONTH_LABELS = ['一月', '二月', '三月', '四月', '五月', '六月',
    '七月', '八月', '九月', '十月', '十一月', '十二月'];

/* 星期格的位置（列, 行）：第 6 行 日一二三，第 7 行 四五六 */
const WEEK_POS = [[3, 6], [4, 6], [5, 6], [6, 6], [4, 7], [5, 7], [6, 7]];
const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
function buildBoard() {
    const cells = [];
    let month = 0;
    let day = 0;
    for (let y = 0; y < 8; y++) {
        if (y < 2) {
            /* 月份：两行，每行 6 个 */
            for (let x = 0; x < 6; x++) {
                month++;
                cells.push({ x: x, y: y, kind: 'month', index: month, label: MONTH_LABELS[month - 1] });
            }
        } else if (y < 6) {
            /* 日期：1~28 每行 7 个 */
            for (let x = 0; x < 7; x++) {
                day++;
                cells.push({ x: x, y: y, kind: 'day', index: day, label: String(day) });
            }
        } else if (y === 6) {
            /* 第 6 行：29、30、31 号，后面跟着星期日~星期三 */
            for (let x = 0; x < 3; x++) {
                day++;
                cells.push({ x: x, y: y, kind: 'day', index: day, label: String(day) });
            }
            for (let x = 3; x < 7; x++) {
                const i = WEEK_POS.findIndex((w) => w[0] === x && w[1] === y);
                cells.push({ x: x, y: y, kind: 'week', index: i, label: WEEK_LABELS[i] });
            }
        } else {
            /* 第 7 行：星期四~星期六 */
            for (let x = 4; x < 7; x++) {
                const i = WEEK_POS.findIndex((w) => w[0] === x && w[1] === y);
                cells.push({ x: x, y: y, kind: 'week', index: i, label: WEEK_LABELS[i] });
            }
        }
    }
    return { cols: 7, rows: 8, cells: cells };
}

/* 10 块拼图，共 47 格：直 4、T、L、弯 4、Z、N、Q、V、U、角 4 */
const PIECES = [
    { id: 'I', name: '直', color: '#4f86c6', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
    { id: 'T', name: 'T', color: '#e07a5f', cells: [[1, 0], [1, 1], [0, 2], [1, 2], [2, 2]] },
    { id: 'L', name: 'L', color: '#3fa796', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]] },
    { id: 'S', name: '弯', color: '#c05a8e', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    { id: 'Z', name: 'Z', color: '#8e7dbe', cells: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]] },
    { id: 'N', name: 'N', color: '#d9a441', cells: [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1]] },
    { id: 'Q', name: 'Q', color: '#6b8f3a', cells: [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1]] },
    { id: 'V', name: 'V', color: '#7d8b9c', cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
    { id: 'U', name: 'U', color: '#b5654a', cells: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
    { id: 'J', name: '角', color: '#5b6b8c', cells: [[0, 0], [0, 1], [0, 2], [1, 2]] }
];

export const BOARD = buildBoard();
export { PIECES };
