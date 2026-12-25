/**
 * 日历拼图求解器（精确覆盖 / Algorithm X）。
 *
 * 棋盘上除了「今天该留空的两格」以外的所有格子都要被拼图盖住，
 * 每块拼图恰好用一次 → 典型的精确覆盖问题。
 *
 * 纯数据驱动：棋盘和拼图形状从 calendarPuzzleLayout.js 传进来，
 * 浏览器（提示功能）和 Node（离线校验所有日期有解）都能用。
 */

/* 形状归一化：左上角挪到 (0,0) */
function normalize(cells) {
    let minX = Infinity;
    let minY = Infinity;
    cells.forEach((c) => {
        if (c[0] < minX) { minX = c[0]; }
        if (c[1] < minY) { minY = c[1]; }
    });
    return cells.map((c) => [c[0] - minX, c[1] - minY]);
}

/* 一块拼图的所有不同朝向（旋转 + 镜像），去重 */
export function orientations(cells) {
    const seen = {};
    const out = [];
    for (let flip = 0; flip < 2; flip++) {
        let c = normalize(cells.map((p) => [p[0], p[1]]));
        if (flip) {
            const mx = Math.max.apply(null, c.map((p) => p[0]));
            c = c.map((p) => [mx - p[0], p[1]]);
        }
        for (let r = 0; r < 4; r++) {
            c = normalize(c);
            const key = c.map((p) => p[0] + ',' + p[1]).sort().join(' ');
            if (!seen[key]) {
                seen[key] = true;
                out.push({ flip: flip, rot: r, cells: c.map((p) => p.slice()) });
            }
            c = c.map((p) => [p[1], -p[0]]);
        }
    }
    return out;
}

/**
 * 解一个棋盘。
 * @param board {cells:[{x,y}], cols, rows}
 * @param pieces [{id, cells:[[x,y],...]}]
 * @param openCells 需要留空的格子（[{x,y}]）
 * @returns null 或 [{pieceIndex, cells:[[x,y],...], flip, rot}]
 */
export function solve(board, pieces, openCells) {
    const open = {};
    openCells.forEach((c) => {
        open[c.x + ',' + c.y] = true;
    });
    const inBoard = {};
    board.cells.forEach((c, i) => {
        inBoard[c.x + ',' + c.y] = i;
    });

    /* 列：0..pieces.length-1 是拼图，后面是棋盘格子（留空的两格不算） */
    const cellCols = [];
    board.cells.forEach((c) => {
        if (!open[c.x + ',' + c.y]) {
            cellCols.push(c);
        }
    });
    const nPiece = pieces.length;
    const nCol = nPiece + cellCols.length;
    const cellColIndex = {};
    cellCols.forEach((c, i) => {
        cellColIndex[c.x + ',' + c.y] = nPiece + i;
    });

    const rows = [];
    const colRows = [];
    for (let i = 0; i < nCol; i++) {
        colRows.push([]);
    }
    pieces.forEach((p, pi) => {
        orientations(p.cells).forEach((o) => {
            const w = Math.max.apply(null, o.cells.map((c) => c[0])) + 1;
            const h = Math.max.apply(null, o.cells.map((c) => c[1])) + 1;
            for (let y = 0; y + h <= board.rows; y++) {
                for (let x = 0; x + w <= board.cols; x++) {
                    const cols = [pi];
                    let ok = true;
                    for (let i = 0; i < o.cells.length; i++) {
                        const cx = x + o.cells[i][0];
                        const cy = y + o.cells[i][1];
                        const ci = cellColIndex[cx + ',' + cy];
                        if (ci === undefined) {
                            ok = false;
                            break;
                        }
                        cols.push(ci);
                    }
                    if (!ok) {
                        continue;
                    }
                    const id = rows.length;
                    rows.push({
                        pieceIndex: pi,
                        flip: o.flip,
                        rot: o.rot,
                        x: x,
                        y: y,
                        cells: o.cells.map((c) => [x + c[0], y + c[1]]),
                        cols: cols
                    });
                    cols.forEach((ci) => {
                        colRows[ci].push(id);
                    });
                }
            }
        });
    });

    const active = new Set();
    for (let i = 0; i < rows.length; i++) {
        active.add(i);
    }
    const solution = [];

    function search(remainingCols) {
        if (remainingCols.length === 0) {
            return true;
        }
        /* 选候选最少的列（MRV） */
        let best = -1;
        let bestCount = Infinity;
        for (let i = 0; i < remainingCols.length; i++) {
            const ci = remainingCols[i];
            let cnt = 0;
            for (let k = 0; k < colRows[ci].length; k++) {
                if (active.has(colRows[ci][k])) {
                    cnt++;
                }
            }
            if (cnt < bestCount) {
                bestCount = cnt;
                best = ci;
                if (cnt === 0) {
                    return false;
                }
            }
        }
        const col = best;   // best 就是列号本身
        const cands = colRows[col].slice();
        for (let k = 0; k < cands.length; k++) {
            const rid = cands[k];
            if (!active.has(rid)) {
                continue;
            }
            const row = rows[rid];
            /* 选中：把和它冲突的行都停掉 */
            const killed = [];
            for (let i = 0; i < row.cols.length; i++) {
                const list = colRows[row.cols[i]];
                for (let m = 0; m < list.length; m++) {
                    const other = list[m];
                    if (active.has(other)) {
                        active.delete(other);
                        killed.push(other);
                    }
                }
            }
            solution.push(row);
            const next = remainingCols.filter((c) => row.cols.indexOf(c) < 0);
            if (search(next)) {
                return true;
            }
            solution.pop();
            killed.forEach((id2) => active.add(id2));
        }
        return false;
    }

    const all = [];
    for (let i = 0; i < nCol; i++) {
        all.push(i);
    }
    if (!search(all)) {
        return null;
    }
    return solution.map((r) => ({
        pieceIndex: r.pieceIndex,
        flip: r.flip,
        rot: r.rot,
        cells: r.cells
    }));
}
