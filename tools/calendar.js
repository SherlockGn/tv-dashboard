/**
 * 日历数据：给前端一整月的日历（生日 / 纪念日 / 法定节假日 / 调休上班日 + 农历）。
 *
 * 数据来源：
 *   - 生日：birthday 服务（默认 127.0.0.1:2999）的 /api/birthdays，返回全部生日
 *   - 纪念日：仓库根目录 anniversaries.json（公历）
 *   - 节假日：仓库根目录 holidays.json（来自 chinese-holidays，2016-2027）
 *       type=holiday 是法定节假日放假，type=workingday 是调休上班日（补班）
 *   - 农历：tools/lunar.js（农历换公历 / 公历换农历）
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

if (typeof Lunar === 'undefined') {
    vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'lunar.js'), 'utf8'));
}

const ROOT = path.join(__dirname, '..');
const HOLIDAYS_FILE = path.join(ROOT, 'holidays.json');
const ANNIVERSARIES_FILE = path.join(ROOT, 'anniversaries.json');

function readJson(file, dflt) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
        return dflt;
    }
}

function pad2(n) {
    return n < 10 ? '0' + n : String(n);
}

/** 'YYYY-MM-DD' 里的年月日（按 UTC 算，避免时区偏移） */
function ymd(y, m, d) {
    return y + '-' + pad2(m) + '-' + pad2(d);
}

/* ---------- 节假日 ---------- */
let holidayMapCache = null;

/** 把 holidays.json 摊平成「日期 → [{name,type}]」 */
function holidayMap() {
    if (holidayMapCache) {
        return holidayMapCache;
    }
    const all = readJson(HOLIDAYS_FILE, {});
    const map = {};
    Object.keys(all).forEach((year) => {
        (all[year] || []).forEach((h) => {
            const s = h.start.split('-');
            const e = h.end.split('-');
            const t0 = Date.UTC(Number(s[0]), Number(s[1]) - 1, Number(s[2]));
            const t1 = Date.UTC(Number(e[0]), Number(e[1]) - 1, Number(e[2]));
            for (let t = t0; t <= t1; t += 86400000) {
                const d = new Date(t);
                const key = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
                if (!map[key]) {
                    map[key] = [];
                }
                map[key].push({ name: h.name, type: h.type });
            }
        });
    });
    holidayMapCache = map;
    return map;
}

/* ---------- 纪念日 ---------- */
let anniversaryCache = null;

/** anniversaries.json → {'月-日': [名字]} */
function anniversaryMap() {
    if (anniversaryCache) {
        return anniversaryCache;
    }
    const list = readJson(ANNIVERSARIES_FILE, []);
    const map = {};
    (Array.isArray(list) ? list : []).forEach((a) => {
        if (!a || !a.month || !a.day) {
            return;
        }
        const key = Number(a.month) + '-' + Number(a.day);
        if (!map[key]) {
            map[key] = [];
        }
        map[key].push(a.name || '纪念日');
    });
    anniversaryCache = map;
    return map;
}

/* ---------- 农历 ---------- */
/**
 * 农历生日 → 某一年对应的公历日期；当年没有这个农历月（比如闰月）就返回 null。
 * lunar.js 的 toSolar 用「调整过的月份序号」：闰月排在 L 之后，L 之后的月份要 +1。
 */
function lunarToSolar(lunarYear, lunarMonth, lunarDay, isLeapMonth) {
    try {
        if (lunarYear < Lunar.MIN_YEAR || lunarYear > Lunar.MAX_YEAR) {
            return null;
        }
        const leap = Lunar.leapMonth(lunarYear);
        let m;
        if (isLeapMonth) {
            if (leap !== lunarMonth) {
                return null;      // 这一年没有这个闰月
            }
            m = lunarMonth + 1;
        } else {
            m = (leap && lunarMonth > leap) ? lunarMonth + 1 : lunarMonth;
        }
        const s = Lunar.toSolar(lunarYear, m, lunarDay);
        if (!s || !s[0]) {
            return null;
        }
        return s;
    } catch (err) {
        return null;
    }
}

/* ---------- 生日 ---------- */
/**
 * 生日列表 → 本月的 'YYYY-MM-DD' → [{name, lunar}]
 * pref 是用户填的偏好：solar 只按公历过、lunar 只按农历过、both 都标。
 * 农历生日要算农历年 Y-1 / Y / Y+1 三年的公历日期（年末年初会跨年）。
 */
function birthdayMap(birthdays, year, month) {
    const map = {};
    const add = (key, name, lunar) => {
        if (!map[key]) {
            map[key] = [];
        }
        if (!map[key].some((b) => b.name === name && b.lunar === lunar)) {
            map[key].push({ name: name, lunar: !!lunar });
        }
    };
    (Array.isArray(birthdays) ? birthdays : []).forEach((b) => {
        if (!b || !b.name) {
            return;
        }
        const pref = b.pref || 'both';
        if ((pref === 'solar' || pref === 'both') && Number(b.solarMonth) === month && b.solarDay) {
            add(ymd(year, month, Number(b.solarDay)), b.name, false);
        }
        if (pref === 'lunar' || pref === 'both') {
            [year - 1, year, year + 1].forEach((ly) => {
                const s = lunarToSolar(ly, Number(b.lunarMonth), Number(b.lunarDay), !!b.isLeapMonth);
                if (s && s[0] === year && s[1] === month) {
                    add(ymd(s[0], s[1], s[2]), b.name, true);
                }
            });
        }
    });
    return map;
}

/* ---------- 整月 ---------- */
/** 月份归一化（month 可能是 0 或 13） */
function normMonth(year, month) {
    let y = year;
    let m = month;
    while (m < 1) {
        m += 12;
        y -= 1;
    }
    while (m > 12) {
        m -= 12;
        y += 1;
    }
    return { y: y, m: m };
}

/** 某一天：公历日号、星期、农历、当天的事项 */
function dayInfo(bmap, ann, year, month, d, out) {
    const key = ymd(year, month, d);
    const items = [];
    (holidayMap()[key] || []).forEach((h) => {
        items.push({
            kind: h.type === 'workingday' ? 'workday' : 'holiday',
            name: h.type === 'workingday' ? h.name + '（班）' : h.name
        });
    });
    (bmap[key] || []).forEach((b) => {
        items.push({ kind: 'birthday', name: b.name + (b.lunar ? '（农历）' : ''), lunar: b.lunar });
    });
    (ann[month + '-' + d] || []).forEach((name) => items.push({ kind: 'anniversary', name: name }));
    const l = Lunar.toLunar(year, month, d);
    return {
        d: d,
        wd: new Date(year, month - 1, d).getDay(),
        lunar: l[5] + l[6],
        items: items,
        out: !!out          // true = 上个月/下个月的日子，网页里画成灰色
    };
}

/**
 * 某年某月的日历，固定 42 格（7 列 × 6 行）。
 * 首尾的空格用上个月末尾 / 下个月开头补齐，标成 out（灰色显示）。
 * 返回：{year, month, weekHeader, cells:[{d, wd, lunar, items, out}]}
 * items 的 kind：holiday 放假 / workday 调休上班 / birthday 生日 / anniversary 纪念日
 */
function monthData(birthdays, year, month) {
    const dim = new Date(year, month, 0).getDate();
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const prevDim = new Date(year, month - 1, 0).getDate();
    const ann = anniversaryMap();
    // 生日要算三个月：本月 + 上个月（补空格用） + 下个月（补空格用）
    const prev = normMonth(year, month - 1);
    const next = normMonth(year, month + 1);
    const bmap = Object.assign(
        {},
        birthdayMap(birthdays, prev.y, prev.m),
        birthdayMap(birthdays, year, month),
        birthdayMap(birthdays, next.y, next.m)
    );
    const cells = [];

    // 开头：上个月末尾几天
    for (let i = firstWeekday - 1; i >= 0; i--) {
        cells.push(dayInfo(bmap, ann, prev.y, prev.m, prevDim - i, true));
    }
    // 本月
    for (let d = 1; d <= dim; d++) {
        cells.push(dayInfo(bmap, ann, year, month, d, false));
    }
    // 结尾：下个月开头几天，补满 42 格
    let nd = 1;
    while (cells.length < 42) {
        cells.push(dayInfo(bmap, ann, next.y, next.m, nd, true));
        nd++;
    }
    return {
        year: year,
        month: month,
        weekHeader: ['日', '一', '二', '三', '四', '五', '六'],
        cells: cells
    };
}

module.exports = { monthData, lunarToSolar, holidayMap, anniversaryMap };
