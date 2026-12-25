/**
 * 日历拼图的数据（棋盘 + 拼图）。
 *
 * 棋盘是一张 7×7 的「日历」：
 *   第 0、1 行：12 个月（每行 6 个，右边空一格）
 *   第 2~5 行：1~28 号（每行 7 个）
 *   第 6 行：29、30、31 号
 * 共 43 格。8 块拼图盖住 41 格，只留下「今天所在的月份格」和
 * 「今天所在的日期格」空着 —— 366 个日期都有解（tools/calendar-verify.mjs 验过）。
 *
 * 格子坐标 (x, y) 从左上角 (0,0) 开始。
 */
const MONTH_LABELS = ['一月', '二月', '三月', '四月', '五月', '六月',
    '七月', '八月', '九月', '十月', '十一月', '十二月'];

function buildBoard() {
    const cells = [];
    let month = 0;
    let day = 0;
    for (let y = 0; y < 7; y++) {
        if (y < 2) {
            /* 月份：两行，每行 6 个 */
            for (let x = 0; x < 6; x++) {
                month++;
                cells.push({ x: x, y: y, kind: 'month', index: month, label: MONTH_LABELS[month - 1] });
            }
        } else {
            /* 日期：1~28 每行 7 个，最后一行只有 29、30、31 */
            const n = (y === 6) ? 3 : 7;
            for (let x = 0; x < n; x++) {
                day++;
                cells.push({ x: x, y: y, kind: 'day', index: day, label: String(day) });
            }
        }
    }
    return { cols: 7, rows: 7, cells: cells };
}

/* 8 块拼图：1 个 2×3 长条 + 7 个五连方（L N P U V Y Z） */
const PIECES = [
    { id: 'rect', name: '长条', color: '#7d8b9c', cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
    { id: 'L', name: 'L', color: '#b5794a', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]] },
    { id: 'N', name: 'N', color: '#7f9a5c', cells: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]] },
    { id: 'P', name: 'P', color: '#9573b5', cells: [[0, 0], [0, 1], [1, 0], [1, 1], [0, 2]] },
    { id: 'U', name: 'U', color: '#c06a63', cells: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]] },
    { id: 'V', name: 'V', color: '#5f9bb0', cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
    { id: 'Y', name: 'Y', color: '#b39b52', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 1]] },
    { id: 'Z', name: 'Z', color: '#8085b8', cells: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]] }
];

export const BOARD = buildBoard();
export { PIECES };
