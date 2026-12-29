//! Weather + air quality (open-meteo, no API key), cached for 5 minutes.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::{json, Map, Value};

use crate::util::http_get_json;

const WEATHER_URL: &str = "https://api.open-meteo.com/v1/forecast";
const AIR_URL: &str = "https://air-quality-api.open-meteo.com/v1/air-quality";
const TTL: Duration = Duration::from_secs(5 * 60);
pub struct WeatherConfig {
    pub city: String,
    pub lat: String,
    pub lon: String,
}
const UA: &str = "tv-dashboard/1.0";

pub struct WeatherCache(pub Mutex<Option<(Instant, Value)>>);

impl WeatherCache {
    pub fn new() -> Self {
        WeatherCache(Mutex::new(None))
    }
}

fn weather_text(code: Option<&Value>) -> &'static str {
    let c = match code.and_then(|v| v.as_f64()) {
        Some(c) => c as i64,
        None => return "未知",
    };
    match c {
        0 => "晴",
        1 => "主要晴朗",
        2 => "局部多云",
        3 => "阴",
        45 => "雾",
        48 => "雾凇",
        51 => "小毛毛雨",
        53 => "毛毛雨",
        55 => "大毛毛雨",
        56 => "小冻毛毛雨",
        57 => "大冻毛毛雨",
        61 => "小雨",
        63 => "中雨",
        65 => "大雨",
        66 => "小冻雨",
        67 => "大冻雨",
        71 => "小雪",
        73 => "中雪",
        75 => "大雪",
        77 => "米雪",
        80 => "小阵雨",
        81 => "中阵雨",
        82 => "强阵雨",
        85 => "小阵雪",
        86 => "大阵雪",
        95 => "雷阵雨",
        96 => "雷阵雨伴冰雹",
        99 => "强雷雨伴冰雹",
        _ => "未知",
    }
}

fn aqi_info(aqi: Option<&Value>) -> (&'static str, &'static str) {
    let n = match aqi.and_then(|v| v.as_f64()) {
        Some(n) => n,
        None => return ("—", "unknown"),
    };
    if n <= 50.0 {
        ("优", "good")
    } else if n <= 100.0 {
        ("良", "moderate")
    } else if n <= 150.0 {
        ("轻度污染", "light")
    } else if n <= 200.0 {
        ("中度污染", "medium")
    } else if n <= 300.0 {
        ("重度污染", "heavy")
    } else {
        ("严重污染", "severe")
    }
}

pub async fn fetch_weather(client: &reqwest::Client, cfg: &WeatherConfig) -> Result<Value, String> {
    let q = format!("latitude={}&longitude={}&timezone=auto", cfg.lat, cfg.lon);
    let w_url = format!(
        "{WEATHER_URL}?{q}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&forecast_days=1"
    );
    let a_url = format!("{AIR_URL}?{q}&current=pm2_5,european_aqi,us_aqi");
    let (w, a) = tokio::try_join!(
        http_get_json(client, &w_url, Duration::from_secs(10), Some(UA)),
        http_get_json(client, &a_url, Duration::from_secs(10), Some(UA))
    )?;

    let empty = json!({});
    let cur = w.get("current").unwrap_or(&empty);
    let daily = w.get("daily").unwrap_or(&empty);
    let air = a.get("current").unwrap_or(&empty);

    let tmax = daily
        .get("temperature_2m_max")
        .and_then(|v| v.get(0))
        .cloned()
        .unwrap_or(Value::Null);
    let tmin = daily
        .get("temperature_2m_min")
        .and_then(|v| v.get(0))
        .cloned()
        .unwrap_or(Value::Null);

    let aqi: Option<Value> = match air.get("us_aqi") {
        Some(v) if !v.is_null() => Some(v.clone()),
        _ => match air.get("european_aqi") {
            Some(v) if !v.is_null() => Some(v.clone()),
            _ => None,
        },
    };
    let (aqi_text, aqi_level) = aqi_info(aqi.as_ref());
    let code = cur.get("weather_code");

    let mut m = Map::new();
    m.insert("city".into(), json!(cfg.city));
    if let Some(v) = cur.get("temperature_2m") {
        m.insert("temperature".into(), v.clone());
    }
    m.insert("tempMax".into(), tmax);
    m.insert("tempMin".into(), tmin);
    if let Some(v) = cur.get("relative_humidity_2m") {
        m.insert("humidity".into(), v.clone());
    }
    if let Some(v) = cur.get("wind_speed_10m") {
        m.insert("wind".into(), v.clone());
    }
    if let Some(v) = code {
        m.insert("code".into(), v.clone());
    }
    m.insert("weather".into(), json!(weather_text(code)));
    m.insert("aqi".into(), aqi.unwrap_or(Value::Null));
    m.insert("aqiText".into(), json!(aqi_text));
    m.insert("aqiLevel".into(), json!(aqi_level));
    if let Some(v) = air.get("pm2_5") {
        m.insert("pm25".into(), v.clone());
    }
    if let Some(v) = cur.get("time") {
        m.insert("updated".into(), v.clone());
    }
    Ok(Value::Object(m))
}

pub async fn get_weather(client: &reqwest::Client, cache: &WeatherCache, cfg: &WeatherConfig) -> Result<Value, String> {
    {
        let guard = cache.0.lock().unwrap();
        if let Some((at, data)) = &*guard {
            if at.elapsed() < TTL {
                return Ok(data.clone());
            }
        }
    }
    let data = fetch_weather(client, cfg).await?;
    *cache.0.lock().unwrap() = Some((Instant::now(), data.clone()));
    Ok(data)
}
