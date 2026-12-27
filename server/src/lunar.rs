//! Rust port of `lunar.js` from the original birthday project.
//!
//! Behaviour is intentionally identical to the JavaScript version, including
//! its quirks (see `to_lunar` for the 1891 special case and the
//! "leap month is the month after the regular one" convention).

use chrono::{Datelike, NaiveDate};

use crate::lunar_info::LUNAR_INFO;

pub const MIN_YEAR: i32 = 1891;
pub const MAX_YEAR: i32 = 2100;

const GAN: [&str; 10] = ["庚", "辛", "壬", "癸", "甲", "乙", "丙", "丁", "戊", "己"];
const ZHI: [&str; 12] = [
    "申", "酉", "戌", "亥", "子", "丑", "寅", "卯", "辰", "巳", "午", "未",
];
const ZODIAC: [&str; 12] = [
    "猴", "鸡", "狗", "猪", "鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊",
];
const MONTH_NAMES: [&str; 13] = [
    "", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月",
];
const DAY_NAMES: [&str; 11] = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

/// Result of a solar → lunar conversion, matching the array returned by
/// `Lunar.toLunar` in JavaScript.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LunarDate {
    pub year: i32,
    pub month: i32,
    pub day: i32,
    pub gan_zhi: String,
    pub zodiac: String,
    pub month_name: String,
    pub day_name: String,
    /// Leap month number, 0 when the year has no leap month.
    pub leap_month: i32,
}

fn year_data(year: i32) -> Option<[i32; 4]> {
    let idx = year - MIN_YEAR;
    if idx < 0 || idx as usize >= LUNAR_INFO.len() {
        return None;
    }
    Some(LUNAR_INFO[idx as usize])
}

/// Whether the given solar year is a leap year.
pub fn is_leap_year(year: i32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

/// Heavenly stem and earthly branch year, e.g. 1987 -> Ding-Mao.
pub fn lunar_year(year: i32) -> String {
    let s = year.to_string();
    // The JavaScript version indexes the year string at position 3, i.e. the
    // last digit for every four digit year.
    let gan_index = s.chars().nth(3).and_then(|c| c.to_digit(10)).unwrap_or(0) as usize;
    let zhi_index = (year % 12) as usize;
    format!("{}{}", GAN[gan_index], ZHI[zhi_index])
}

/// Zodiac year, e.g. 1987 -> Rabbit.
pub fn zodiac_year(year: i32) -> String {
    ZODIAC[(year % 12) as usize].to_string()
}

/// Number of days in a solar month.
pub fn solar_month_days(year: i32, month: i32) -> i32 {
    let feb = if is_leap_year(year) { 29 } else { 28 };
    let table = [0, 31, feb, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if month < 1 || month as usize > table.len() - 1 {
        return 0;
    }
    table[month as usize]
}

/// Day count of every lunar month in the given lunar year (12 or 13 entries).
pub fn lunar_months(year: i32) -> Vec<i32> {
    let Some(data) = year_data(year) else {
        return Vec::new();
    };
    let leap = data[0];
    let bit = format!("{:b}", data[3]);
    let mut months: Vec<i32> = bit.chars().map(|c| c.to_digit(10).unwrap_or(0) as i32).collect();
    // Pad to 16 entries on the left.
    while months.len() < 16 {
        months.insert(0, 0);
    }
    let len = if leap == 0 { 12 } else { 13 };
    months.truncate(len);
    for m in months.iter_mut() {
        *m += 29;
    }
    months
}

/// Day count of a single lunar month.
pub fn lunar_month_days(year: i32, month: i32) -> i32 {
    let months = lunar_months(year);
    if month < 1 {
        return 0;
    }
    months.get(month as usize - 1).copied().unwrap_or(0)
}

/// Cumulative day count of every lunar month in the year.
pub fn lunar_year_months(year: i32) -> Vec<i32> {
    let months = lunar_months(year);
    let Some(data) = year_data(year) else {
        return Vec::new();
    };
    let len = if data[0] == 0 { 12 } else { 13 };
    let mut res = Vec::with_capacity(len);
    for i in 0..len {
        let mut temp = 0;
        for m in months.iter().take(i + 1) {
            temp += m;
        }
        res.push(temp);
    }
    res}

/// Total number of days in the lunar year.
pub fn lunar_year_days(year: i32) -> i32 {
    let months = lunar_year_months(year);
    match months.len() {
        0 => 0,
        len => {
            if months[len - 1] == 0 {
                months[len - 2]
            } else {
                months[len - 1]
            }
        }
    }
}

/// Which month is the leap month in this lunar year (0 = no leap month).
pub fn leap_month(year: i32) -> i32 {
    year_data(year).map(|d| d[0]).unwrap_or(0)
}

/// Days between the lunar new year and the given lunar date.
pub fn between_lunar_days(year: i32, month: i32, day: i32) -> i32 {
    let months = lunar_months(year);
    let mut res = 0;
    let mut i = 1;
    while i < month {
        res += months.get((i - 1) as usize).copied().unwrap_or(0);
        i += 1;
    }
    res + day - 1
}

/// Days between two solar dates.
pub fn between_solar_days(
    year: i32,
    month: i32,
    day: i32,
    l_month: i32,
    l_day: i32,
) -> i32 {
    let (Some(d1), Some(d2)) = (
        NaiveDate::from_ymd_opt(year, month as u32, day as u32),
        NaiveDate::from_ymd_opt(year, l_month as u32, l_day as u32),
    ) else {
        return 0;
    };
    (d1 - d2).num_days() as i32
}

/// Chinese month name, e.g. 6 -> "June" (the lunar name).
pub fn chinese_month(month: i32) -> String {
    if month < 0 || month as usize >= MONTH_NAMES.len() {
        return String::new();
    }
    MONTH_NAMES[month as usize].to_string()
}

/// Chinese day name, e.g. 12 -> "12th" (the lunar name).
pub fn chinese_number(num: i32) -> String {
    match num {
        n if n <= 10 => format!("初{}", DAY_NAMES[n as usize]),
        n if n < 20 => format!("十{}", DAY_NAMES[(n - 10) as usize]),
        20 => "二十".to_string(),
        n if n < 30 => format!("廿{}", DAY_NAMES[(n - 20) as usize]),
        30 => "三十".to_string(),
        _ => String::new(),
    }
}

/// Convert a solar date to a lunar date.
pub fn to_lunar(year: i32, month: i32, day: i32) -> Option<LunarDate> {
    let data = year_data(year)?;

    // The original library special-cases the first days of the minimum year.
    if year == MIN_YEAR && month <= 2 && day <= 9 {
        return Some(LunarDate {
            year: 1891,
            month: 1,
            day: 1,
            gan_zhi: "辛卯".to_string(),
            zodiac: "兔".to_string(),
            month_name: "正月".to_string(),
            day_name: "初一".to_string(),
            leap_month: 0,
        });
    }

    let between = between_solar_days(year, month, day, data[1], data[2]);
    lunar_by_between(year, between)
}

/// Convert a lunar date to a solar date.
///
/// `month` follows the JavaScript convention: when the year has a leap month,
/// the leap month is passed as the month right after the regular one (e.g.
/// a leap fifth month is passed as 6).
pub fn to_solar(year: i32, month: i32, day: i32) -> Option<(i32, i32, i32)> {
    let data = year_data(year)?;
    let between = between_lunar_days(year, month, day);
    let base = NaiveDate::from_ymd_opt(year, data[1] as u32, data[2] as u32)?;
    let d = base + chrono::Duration::days(between as i64);
    Some((d.year(), d.month() as i32, d.day() as i32))
}

/// Build a lunar date from the number of days since the lunar new year.
fn lunar_by_between(year: i32, between: i32) -> Option<LunarDate> {
    let mut year = year;
    let mut t;
    let mut e;
    let mut leap = 0;

    if between == 0 {
        t = 1;
        e = 1;
    } else {
        year = if between > 0 { year } else { year - 1 };
        let year_month = lunar_year_months(year);
        leap = leap_month(year);
        let between = if between > 0 {
            between
        } else {
            lunar_year_days(year) + between
        };

        t = 0;
        e = 0;
        for (i, ym) in year_month.iter().enumerate() {
            if between == *ym {
                t = i as i32 + 2;
                e = 1;
                break;
            } else if between < *ym {
                t = i as i32 + 1;
                let prev = if i == 0 { 0 } else { year_month[i - 1] };
                e = between - prev + 1;
                break;
            }
        }
        if t == 0 {
            return None;
        }
    }

    let month_name = if leap != 0 && t == leap + 1 {
        format!("闰{}", chinese_month(t - 1))
    } else {
        chinese_month(if leap != 0 && leap + 1 < t { t - 1 } else { t })
    };

    Some(LunarDate {
        year,
        month: t,
        day: e,
        gan_zhi: lunar_year(year),
        zodiac: zodiac_year(year),
        month_name,
        day_name: chinese_number(e),
        leap_month: leap,
    })
}
