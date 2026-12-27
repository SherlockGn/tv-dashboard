//! Calendar data: one whole month of cells with birthdays, anniversaries,
//! public holidays / make-up workdays, and lunar dates.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use chrono::{Datelike, Duration, NaiveDate};
use serde_json::{json, Value};

use crate::lunar;
use crate::util::{js_truthy, num_coerce, num_str};
use crate::AppState;

type HolidayMap = HashMap<String, Vec<(String, String)>>;
type AnniversaryMap = HashMap<String, Vec<String>>;

pub struct CalendarCache {
    holiday: Mutex<Option<Arc<HolidayMap>>>,
    ann: Mutex<Option<Arc<AnniversaryMap>>>,
}

impl CalendarCache {
    pub fn new() -> Self {
        CalendarCache {
            holiday: Mutex::new(None),
            ann: Mutex::new(None),
        }
    }
}

fn pad2(n: i32) -> String {
    if n < 10 {
        format!("0{n}")
    } else {
        n.to_string()
    }
}

pub fn ymd(y: i32, m: i32, d: i32) -> String {
    format!("{}-{}-{}", y, pad2(m), pad2(d))
}

// ---- cached data files ---------------------------------------------------

fn holiday_map(st: &AppState) -> Arc<HolidayMap> {
    if let Some(m) = &*st.cal_cache.holiday.lock().unwrap() {
        return m.clone();
    }
    let mut map: HolidayMap = HashMap::new();
    if let Ok(text) = std::fs::read_to_string(&st.holidays_file) {
        if let Ok(Value::Object(all)) = serde_json::from_str::<Value>(&text) {
            for (_, arr) in all {
                let items = match arr.as_array() {
                    Some(a) => a,
                    None => continue,
                };
                for h in items {
                    let start = h.get("start").and_then(|v| v.as_str()).and_then(parse_ymd);
                    let end = h.get("end").and_then(|v| v.as_str()).and_then(parse_ymd);
                    let (Some(start), Some(end)) = (start, end) else {
                        continue;
                    };
                    let name = h.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let typ = h.get("type").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let mut d = start;
                    while d <= end {
                        map.entry(ymd(d.year(), d.month() as i32, d.day() as i32))
                            .or_default()
                            .push((name.clone(), typ.clone()));
                        d += Duration::days(1);
                    }
                }
            }
        }
    }
    let arc = Arc::new(map);
    *st.cal_cache.holiday.lock().unwrap() = Some(arc.clone());
    arc
}

fn parse_ymd(s: &str) -> Option<NaiveDate> {
    let mut it = s.split('-');
    let y: i32 = it.next()?.parse().ok()?;
    let m: u32 = it.next()?.parse().ok()?;
    let d: u32 = it.next()?.parse().ok()?;
    NaiveDate::from_ymd_opt(y, m, d)
}

fn anniversary_map(st: &AppState) -> Arc<AnniversaryMap> {
    if let Some(m) = &*st.cal_cache.ann.lock().unwrap() {
        return m.clone();
    }
    let mut map: AnniversaryMap = HashMap::new();
    if let Ok(text) = std::fs::read_to_string(&st.anniversaries_file) {
        if let Ok(Value::Array(list)) = serde_json::from_str::<Value>(&text) {
            for a in &list {
                let month = a.get("month");
                let day = a.get("day");
                if !js_truthy(month) || !js_truthy(day) {
                    continue;
                }
                let key = format!(
                    "{}-{}",
                    num_str(num_coerce(month)),
                    num_str(num_coerce(day))
                );
                let name = a
                    .get("name")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.is_empty())
                    .unwrap_or("纪念日")
                    .to_string();
                map.entry(key).or_default().push(name);
            }
        }
    }
    let arc = Arc::new(map);
    *st.cal_cache.ann.lock().unwrap() = Some(arc.clone());
    arc
}

// ---- lunar helpers -------------------------------------------------------

/// Lunar birthday -> solar date in the given lunar year; `None` when that year
/// has no such month (e.g. a leap month). `lunar_month` is the plain month
/// number (1..12), `is_leap` selects the leap month.
pub fn lunar_to_solar(
    lunar_year: i32,
    lunar_month: i32,
    lunar_day: i32,
    is_leap: bool,
) -> Option<(i32, i32, i32)> {
    if !(lunar::MIN_YEAR..=lunar::MAX_YEAR).contains(&lunar_year) {
        return None;
    }
    let leap = lunar::leap_month(lunar_year);
    let m = if is_leap {
        if leap != lunar_month {
            return None;
        }
        lunar_month + 1
    } else if leap != 0 && lunar_month > leap {
        lunar_month + 1
    } else {
        lunar_month
    };
    let s = lunar::to_solar(lunar_year, m, lunar_day)?;
    if s.0 == 0 {
        return None;
    }
    Some(s)
}

/// Today's lunar month/day with the leap month flagged separately.
pub fn lunar_today(now: NaiveDate) -> Option<(i32, i32, bool)> {
    let r = lunar::to_lunar(now.year(), now.month() as i32, now.day() as i32)?;
    let leap_month_of_year = lunar::leap_month(r.year);
    let mut is_leap = false;
    let mut lunar_month = r.month;
    if leap_month_of_year > 0 && lunar_month > leap_month_of_year {
        lunar_month -= 1;
        if lunar_month == leap_month_of_year {
            is_leap = true;
        }
    }
    Some((lunar_month, r.day, is_leap))
}

// ---- birthdays -----------------------------------------------------------

/// Birthdays of the given month -> 'YYYY-MM-DD' -> [(name, lunar)].
fn birthday_map(birthdays: &Value, year: i32, month: i32) -> HashMap<String, Vec<(String, bool)>> {
    let mut map: HashMap<String, Vec<(String, bool)>> = HashMap::new();
    let add = |map: &mut HashMap<String, Vec<(String, bool)>>, key: String, name: &str, lunar: bool| {
        let list = map.entry(key).or_default();
        if !list.iter().any(|(n, l)| n == name && *l == lunar) {
            list.push((name.to_string(), lunar));
        }
    };
    let arr = match birthdays.as_array() {
        Some(a) => a,
        None => return map,
    };
    for b in arr {
        let Some(name) = b.get("name").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) else {
            continue;
        };
        let pref = b
            .get("pref")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or("both");
        if (pref == "solar" || pref == "both")
            && num_coerce(b.get("solarMonth")) == month as f64
            && js_truthy(b.get("solarDay"))
        {
            let day = num_coerce(b.get("solarDay")) as i32;
            add(&mut map, ymd(year, month, day), name, false);
        }
        if pref == "lunar" || pref == "both" {
            let lm = num_coerce(b.get("lunarMonth"));
            let ld = num_coerce(b.get("lunarDay"));
            if lm.is_finite() && ld.is_finite() {
                let is_leap = js_truthy(b.get("isLeapMonth"));
                for ly in [year - 1, year, year + 1] {
                    if let Some(s) = lunar_to_solar(ly, lm as i32, ld as i32, is_leap) {
                        if s.0 == year && s.1 == month {
                            add(&mut map, ymd(s.0, s.1, s.2), name, true);
                        }
                    }
                }
            }
        }
    }
    map
}

// ---- month grid ----------------------------------------------------------

fn norm_month(year: i32, month: i32) -> (i32, i32) {
    let mut y = year;
    let mut m = month;
    while m < 1 {
        m += 12;
        y -= 1;
    }
    while m > 12 {
        m -= 12;
        y += 1;
    }
    (y, m)
}

fn weekday_of(year: i32, month: i32, day: i32) -> i32 {
    let (Ok(m), Ok(d)) = (u32::try_from(month), u32::try_from(day)) else {
        return 0;
    };
    NaiveDate::from_ymd_opt(year, m, d)
        .map(|d| d.weekday().num_days_from_sunday() as i32)
        .unwrap_or(0)
}

#[allow(clippy::too_many_arguments)]
fn day_info(
    bmap: &HashMap<String, Vec<(String, bool)>>,
    ann: &AnniversaryMap,
    holidays: &HolidayMap,
    year: i32,
    month: i32,
    d: i32,
    out: bool,
) -> Value {
    let key = ymd(year, month, d);
    let mut items: Vec<Value> = Vec::new();
    if let Some(hs) = holidays.get(&key) {
        for (name, typ) in hs {
            if typ == "workingday" {
                items.push(json!({ "kind": "workday", "name": format!("{name}（班）") }));
            } else {
                items.push(json!({ "kind": "holiday", "name": name }));
            }
        }
    }
    if let Some(bs) = bmap.get(&key) {
        for (name, lunar) in bs {
            let suffix = if *lunar { "（农历）" } else { "" };
            items.push(json!({
                "kind": "birthday",
                "name": format!("{name}{suffix}"),
                "lunar": lunar
            }));
        }
    }
    if let Some(names) = ann.get(&format!("{month}-{d}")) {
        for name in names {
            items.push(json!({ "kind": "anniversary", "name": name }));
        }
    }
    let lunar_str = match lunar::to_lunar(year, month, d) {
        Some(l) => format!("{}{}", l.month_name, l.day_name),
        None => String::new(),
    };
    json!({
        "d": d,
        "wd": weekday_of(year, month, d),
        "lunar": lunar_str,
        "items": items,
        "out": out
    })
}

/// The whole month, always 42 cells (7 columns x 6 rows).
pub fn month_data(st: &AppState, birthdays: &Value, year: i32, month: i32) -> Value {
    let dim = lunar::solar_month_days(year, month);
    let first_weekday = weekday_of(year, month, 1);
    let (py, pm) = norm_month(year, month - 1);
    let (ny, nm) = norm_month(year, month + 1);
    let prev_dim = lunar::solar_month_days(py, pm);

    let ann = anniversary_map(st);
    let holidays = holiday_map(st);

    let mut bmap: HashMap<String, Vec<(String, bool)>> = HashMap::new();
    for (y, m) in [(py, pm), (year, month), (ny, nm)] {
        for (k, v) in birthday_map(birthdays, y, m) {
            let list = bmap.entry(k).or_default();
            for item in v {
                if !list.contains(&item) {
                    list.push(item);
                }
            }
        }
    }

    let mut cells: Vec<Value> = Vec::with_capacity(42);
    for i in (0..first_weekday).rev() {
        cells.push(day_info(&bmap, &ann, &holidays, py, pm, prev_dim - i, true));
    }
    for d in 1..=dim {
        cells.push(day_info(&bmap, &ann, &holidays, year, month, d, false));
    }
    let mut nd = 1;
    while cells.len() < 42 {
        cells.push(day_info(&bmap, &ann, &holidays, ny, nm, nd, true));
        nd += 1;
    }

    json!({
        "year": year,
        "month": month,
        "weekHeader": ["日", "一", "二", "三", "四", "五", "六"],
        "cells": cells
    })
}
