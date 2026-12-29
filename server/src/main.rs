//! TV Dashboard server.
//!
//! Serves the static web page (baked into the exe at compile time, see
//! `build.rs`) plus all dashboard APIs:
//! weather, birthdays/anniversaries, calendar, photos/videos/music (all served
//! through share-my-file), gomoku AI and per-app saves. All paths are relative
//! to the repository root (the directory containing `web-src/`, `saves/`, ...).
//!
//! All runtime files live next to the exe (saves/, anniversaries.json,
//! holidays.json, rapfi/). Configuration lives in `config.json` there too:
//!   port, birthday_api, smf_base, photo/video/music { root, label },
//!   weather { city, lat, lon }, rapfi_dir

mod assets {
    //! The static web page baked into the exe at compile time (see build.rs)
    include!(concat!(env!("OUT_DIR"), "/assets_gen.rs"));

    /// Look up a file by its path relative to the site root, e.g. "dash.html"
    pub fn get(path: &str) -> Option<&'static [u8]> {
        ASSETS.iter().find(|(p, _)| *p == path).map(|(_, d)| *d)
    }
}

mod calendar;
mod gomoku;
mod lunar;
mod lunar_info;
mod media;
mod saves;
mod util;
mod weather;

use std::net::SocketAddr;
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Request, State};
use axum::response::Response;
use axum::Router;
use chrono::{Datelike, Local, NaiveDate};
use serde_json::{json, Map, Value};

use util::{
    bytes_response, http_get_json, js_number, js_truthy, json_error, json_response, mime_or_octet,
    num_coerce, parse_query, percent_decode, qget, text_response,
};

pub struct AppState {
    pub saves: PathBuf,
    pub anniversaries_file: PathBuf,
    pub holidays_file: PathBuf,
    pub birthday_api: String,
    pub smf_base: String,
    pub smf_photo_root: String,
    pub smf_video_root: String,
    pub smf_music_root: String,
    pub photo_label: String,
    pub video_label: String,
    pub music_label: String,
    pub weather: weather::WeatherConfig,
    pub http: reqwest::Client,
    pub weather_cache: weather::WeatherCache,
    pub cal_cache: calendar::CalendarCache,
    pub gomoku: Arc<tokio::sync::Mutex<gomoku::Engine>>,
}

/// Directory the exe lives in: every relative runtime path hangs off this.
fn exe_dir() -> PathBuf {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            return dir.to_path_buf();
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

/// Read `<exe dir>/config.json`. Missing file or bad JSON -> `{}`.
fn load_config() -> Value {
    let path = exe_dir().join("config.json");
    match std::fs::read_to_string(&path) {
        Ok(text) => match serde_json::from_str::<Value>(&text) {
            Ok(v) => v,
            Err(e) => {
                eprintln!("config.json 解析失败（{}）：{e}", path.display());
                json!({})
            }
        },
        Err(_) => json!({}),
    }
}

fn cfg_str(cfg: &Value, key: &str, default: &str) -> String {
    cfg.get(key)
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| default.to_string())
}

fn cfg_scalar(cfg: &Value, key: &str) -> Option<String> {
    match cfg.get(key)? {
        Value::Number(n) => Some(n.to_string()),
        Value::String(s) if !s.is_empty() => Some(s.clone()),
        _ => None,
    }
}

/// Display name for a media source: the configured label, or the root folder's name.
fn label_or_folder(cfg: &Value, key: &str, root: &str) -> String {
    let label = cfg_str(cfg, key, "");
    if !label.is_empty() {
        return label;
    }
    root.trim_end_matches(['/', '\\'])
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(root)
        .to_string()
}

fn make_state(root: &Path) -> AppState {
    let cfg = load_config();
    let http = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .build()
        .expect("build http client");

    let photo = cfg.get("photo").cloned().unwrap_or_else(|| json!({}));
    let video = cfg.get("video").cloned().unwrap_or_else(|| json!({}));
    let music = cfg.get("music").cloned().unwrap_or_else(|| json!({}));
    let smf_photo_root = cfg_str(&photo, "root", "G:/喵喵相册");
    let smf_video_root = cfg_str(&video, "root", "G:/Sing Along");
    let smf_music_root = cfg_str(&music, "root", "G:/u/music-udisk");

    let rapfi_dir = {
        let dir = cfg_str(&cfg, "rapfi_dir", "");
        if dir.is_empty() {
            root.join("rapfi")
        } else {
            root.join(dir)
        }
    };

    let wcfg = cfg.get("weather").cloned().unwrap_or_else(|| json!({}));
    let weather = weather::WeatherConfig {
        city: cfg_str(&wcfg, "city", "江宁区"),
        lat: cfg_scalar(&wcfg, "lat").unwrap_or_else(|| "31.95".to_string()),
        lon: cfg_scalar(&wcfg, "lon").unwrap_or_else(|| "118.84".to_string()),
    };

    AppState {
        saves: root.join("saves"),
        anniversaries_file: root.join("anniversaries.json"),
        holidays_file: root.join("holidays.json"),
        birthday_api: cfg_str(&cfg, "birthday_api", "http://127.0.0.1:8080"),
        smf_base: cfg_str(&cfg, "smf_base", "http://share-my-file.com:9007"),
        photo_label: label_or_folder(&photo, "label", &smf_photo_root),
        video_label: label_or_folder(&video, "label", &smf_video_root),
        music_label: label_or_folder(&music, "label", &smf_music_root),
        smf_photo_root,
        smf_video_root,
        smf_music_root,
        weather,
        http,
        weather_cache: weather::WeatherCache::new(),
        cal_cache: calendar::CalendarCache::new(),
        gomoku: Arc::new(tokio::sync::Mutex::new(gomoku::Engine::new(rapfi_dir))),
    }
}


// ---- birthdays / anniversaries -------------------------------------------

fn parse_mock_date(s: &str) -> Option<NaiveDate> {
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return None;
    }
    if !b
        .iter()
        .enumerate()
        .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
    {
        return None;
    }
    let y: i32 = s[0..4].parse().ok()?;
    let m: u32 = s[5..7].parse().ok()?;
    let d: u32 = s[8..10].parse().ok()?;
    NaiveDate::from_ymd_opt(y, m, d)
}

/// Today's anniversaries from anniversaries.json (read fresh on every call).
fn today_anniversaries(st: &AppState, now: NaiveDate) -> Vec<Value> {
    let mut out = Vec::new();
    let Ok(text) = std::fs::read_to_string(&st.anniversaries_file) else {
        return out;
    };
    let Ok(Value::Array(list)) = serde_json::from_str::<Value>(&text) else {
        return out;
    };
    let m = now.month() as i32 as f64;
    let d = now.day() as i32 as f64;
    for a in &list {
        if num_coerce(a.get("month")) == m && num_coerce(a.get("day")) == d {
            let mut o = Map::new();
            if let Some(n) = a.get("name") {
                if !n.is_null() {
                    o.insert("name".into(), n.clone());
                }
            }
            o.insert("kind".into(), json!("anniversary"));
            out.push(Value::Object(o));
        }
    }
    out
}

fn birthday_item(item: &Value) -> Value {
    let mut o = Map::new();
    if let Some(n) = item.get("name") {
        if !n.is_null() {
            o.insert("name".into(), n.clone());
        }
    }
    o.insert("kind".into(), json!("birthday"));
    Value::Object(o)
}

async fn today_birthdays(st: &AppState, mock: Option<String>) -> Vec<Value> {
    let now = mock
        .as_deref()
        .and_then(parse_mock_date)
        .unwrap_or_else(|| Local::now().date_naive());
    let mut out = today_anniversaries(st, now);

    let url = format!("{}/api/birthdays", st.birthday_api);
    let list = match http_get_json(&st.http, &url, Duration::from_secs(3), None).await {
        Ok(v) => v,
        Err(e) => {
            eprintln!("生日数据获取失败：{e}");
            return out;
        }
    };
    let Some(arr) = list.as_array() else {
        return out;
    };

    let sm = now.month() as i32 as f64;
    let sd = now.day() as i32 as f64;
    let lunar = calendar::lunar_today(now);

    for item in arr {
        let pref = item
            .get("pref")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or("both");
        let solar_hit = (pref == "solar" || pref == "both")
            && item.get("solarMonth").and_then(|v| v.as_f64()) == Some(sm)
            && item.get("solarDay").and_then(|v| v.as_f64()) == Some(sd);
        if solar_hit {
            out.push(birthday_item(item));
            continue;
        }
        if pref == "lunar" || pref == "both" {
            if let Some((lm, ld, is_leap)) = lunar {
                let hit = item.get("lunarMonth").and_then(|v| v.as_f64()) == Some(lm as f64)
                    && item.get("lunarDay").and_then(|v| v.as_f64()) == Some(ld as f64)
                    && js_truthy(item.get("isLeapMonth")) == is_leap;
                if hit {
                    out.push(birthday_item(item));
                }
            }
        }
    }
    out
}

// ---- static path helpers -------------------------------------------------

fn has_root_component(s: &str) -> bool {
    Path::new(s)
        .components()
        .any(|c| matches!(c, Component::Prefix(_) | Component::RootDir))
}

/// POSIX-style normalize of an absolute URL path, clamped at the root
/// (mirrors `path.normalize(urlPath)` on an absolute path).
fn normalize_static(url_path: &str) -> String {
    let mut stack: Vec<&str> = Vec::new();
    for seg in url_path.split(['/', '\\']) {
        match seg {
            "" | "." => {}
            ".." => {
                stack.pop();
            }
            s => stack.push(s),
        }
    }
    stack.join("/")
}

// ---- router --------------------------------------------------------------

async fn handle(State(st): State<Arc<AppState>>, req: Request) -> Response {
    let method = req.method().clone();
    let headers = req.headers().clone();
    let uri = req.uri().clone();
    let raw_query = uri.query().map(|s| s.to_string());
    let mut url_path = match percent_decode(uri.path()) {
        Some(p) => p,
        None => return text_response(400, "400 bad request"),
    };
    if url_path == "/" || url_path == "/index.html" {
        url_path = "/dash.html".to_string();
    }
    let q = parse_query(raw_query.as_deref());

    // weather / air quality (fetched + cached server side)
    if url_path == "/api/weather" {
        return match weather::get_weather(&st.http, &st.weather_cache, &st.weather).await {
            Ok(data) => json_response(200, &data),
            Err(e) => {
                eprintln!("天气数据获取失败：{e}");
                json_error(502, &e)
            }
        };
    }

    if let Some(action) = url_path.strip_prefix("/api/pb/") {
        return media::handle_photos(&st, &headers, action, &q).await;
    }

    if let Some(action) = url_path.strip_prefix("/api/vb/") {
        return media::handle_videos(&st, &headers, action, &q).await;
    }

    if let Some(action) = url_path.strip_prefix("/api/mb/") {
        return media::handle_music(&st, &headers, action, &q).await;
    }

    if url_path == "/api/calendar" {
        let now = Local::now();
        let year = {
            let n = js_number(qget(&q, "year").as_deref());
            if n == 0.0 || n.is_nan() {
                now.year()
            } else {
                n as i32
            }
        };
        let mut month = {
            let n = js_number(qget(&q, "month").as_deref());
            if n == 0.0 || n.is_nan() {
                now.month() as i32
            } else {
                n as i32
            }
        };
        if month < 1 {
            month = 12;
        }
        if month > 12 {
            month = 1;
        }
        let url = format!("{}/api/birthdays", st.birthday_api);
        let birthdays = http_get_json(&st.http, &url, Duration::from_secs(3), None)
            .await
            .unwrap_or_else(|_| json!([]));
        return json_response(200, &calendar::month_data(&st, &birthdays, year, month));
    }

    if url_path == "/api/gomoku/move" {
        return gomoku::handle(&st, &method, req.into_body()).await;
    }

    if let Some(name) = url_path.strip_prefix("/api/save/") {
        let name = name.to_string();
        return saves::handle(&st, &method, &name, req.into_body()).await;
    }

    if url_path == "/api/birthdays" {
        let data = today_birthdays(&st, qget(&q, "mock")).await;
        return json_response(200, &Value::Array(data));
    }

    // Static web page: the copy baked into the exe.
    let rel = normalize_static(&url_path);
    if has_root_component(&rel) {
        return text_response(403, "403 forbidden");
    }
    if let Some(data) = assets::get(&rel) {
        return bytes_response(data, mime_or_octet(&rel));
    }
    text_response(404, &format!("404 {url_path}"))
}

// ---- main ----------------------------------------------------------------

#[tokio::main]
async fn main() {
    let port: u16 = match load_config().get("port") {
        Some(Value::Number(n)) => n.as_u64().unwrap_or(0) as u16,
        Some(Value::String(s)) => s.trim().parse::<u16>().unwrap_or(0),
        _ => 0,
    };
    let port = if port == 0 { 8000 } else { port };

    let root = exe_dir();
    let st = Arc::new(make_state(&root));

    // Warm up the Rapfi engine right away (weight loading takes ~1s) so the
    // first move does not pay for it. Missing engine does not break anything.
    {
        let engine = st.gomoku.clone();
        tokio::spawn(async move {
            let mut e = engine.lock().await;
            let _ = e.ensure_child();
        });
    }

    let app = Router::new().fallback(handle).with_state(st.clone());

    let listener = match tokio::net::TcpListener::bind(("0.0.0.0", port)).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("监听 0.0.0.0:{port} 失败：{e}");
            std::process::exit(1);
        }
    };

    println!("仪表盘服务器已启动，目录：{}", root.display());
    println!("  静态网页  用打包进 exe 的那份（{} 个文件）", assets::ASSETS.len());
    println!("  本机     http://127.0.0.1:{port}/dash.html");
    if let Ok(ifaces) = if_addrs::get_if_addrs() {
        for ni in ifaces {
            if let std::net::IpAddr::V4(v4) = ni.ip() {
                if !v4.is_loopback() {
                    println!("  局域网   http://{v4}:{port}/dash.html   ← 电视用这个");
                }
            }
        }
    }
    println!("\n改完 web-src/ 里的文件，跑 npm run build 后重新编译服务端即可生效。");
    println!("天气接口：http://<上面的地址>/api/weather");

    if let Err(e) = axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    {
        eprintln!("服务器退出：{e}");
        std::process::exit(1);
    }
}
