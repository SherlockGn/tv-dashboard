//! TV Dashboard server.
//!
//! Serves the static web page (baked into the exe at compile time, see
//! `build.rs`) plus all dashboard APIs:
//! weather, birthdays/anniversaries, calendar, photos, videos, gomoku AI and
//! per-app saves. All paths are relative to the repository root (the directory
//! containing `web-src/`, `dist/`, `photos/`, `saves/`, ...).
//!
//!   tvdash-server          listen on 0.0.0.0:8000
//!   tvdash-server 9000     listen on another port
//!
//! Environment:
//!   BIRTHDAY_API     birthday service base URL (default http://127.0.0.1:8080)
//!   SMF_BASE         share-my-file base URL (default http://share-my-file.com:9007)
//!   SMF_VIDEO_ROOT   video root on SMF (default G:/Sing Along)
//!   SMF_MUSIC_ROOT   music root on SMF (default G:/u/music-udisk)
//!   RAPFI_DIR        Rapfi engine directory (default <repo>/rapfi)
//!   RAPFI_EXE        explicit Rapfi executable path
//!   TVDASH_ROOT      repository root (default: auto-detected from exe/cwd)
//!   TVDASH_DIST      serve the static web page from this directory instead of
//!                    the copy baked into the exe (development: rebuild the web
//!                    and it takes effect on the TV without rebuilding the exe)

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
use md5::{Digest, Md5};
use serde_json::{json, Map, Value};

use util::{
    encode_uri_component, ext_lower, http_get_json, js_number, js_truthy, json_error, json_response,
    bytes_response, mime_or_octet, num_coerce, parse_query, percent_decode, qget,
    read_file_response, send_file_range, text_response,
};

pub struct AppState {
    pub dist_override: Option<PathBuf>,
    pub photos: PathBuf,
    pub videos: PathBuf,
    pub saves: PathBuf,
    pub anniversaries_file: PathBuf,
    pub holidays_file: PathBuf,
    pub birthday_api: String,
    pub smf_base: String,
    pub smf_video_root: String,
    pub smf_music_root: String,
    pub http: reqwest::Client,
    pub weather_cache: weather::WeatherCache,
    pub cal_cache: calendar::CalendarCache,
    pub gomoku: Arc<tokio::sync::Mutex<gomoku::Engine>>,
}

fn make_state(root: &Path) -> AppState {
    let env_or = |key: &str, default: &str| {
        std::env::var(key)
            .ok()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| default.to_string())
    };
    let http = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .build()
        .expect("build http client");

    let rapfi_dir = PathBuf::from(env_or("RAPFI_DIR", &root.join("rapfi").to_string_lossy()));
    let rapfi_exe = std::env::var("RAPFI_EXE")
        .ok()
        .filter(|s| !s.is_empty())
        .map(PathBuf::from);

    AppState {
        dist_override: std::env::var("TVDASH_DIST")
            .ok()
            .filter(|s| !s.is_empty())
            .map(PathBuf::from),
        photos: root.join("photos"),
        videos: root.join("videos"),
        saves: root.join("saves"),
        anniversaries_file: root.join("anniversaries.json"),
        holidays_file: root.join("holidays.json"),
        birthday_api: env_or("BIRTHDAY_API", "http://127.0.0.1:8080"),
        smf_base: env_or("SMF_BASE", "http://share-my-file.com:9007"),
        smf_video_root: env_or("SMF_VIDEO_ROOT", "G:/Sing Along"),
        smf_music_root: env_or("SMF_MUSIC_ROOT", "G:/u/music-udisk"),
        http,
        weather_cache: weather::WeatherCache::new(),
        cal_cache: calendar::CalendarCache::new(),
        gomoku: Arc::new(tokio::sync::Mutex::new(gomoku::Engine::new(
            rapfi_dir, rapfi_exe,
        ))),
    }
}

fn find_root() -> PathBuf {
    if let Ok(r) = std::env::var("TVDASH_ROOT") {
        if !r.is_empty() {
            return PathBuf::from(r);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        let mut cur: Option<&Path> = exe.parent();
        while let Some(dir) = cur {
            if dir.join("web-src").is_dir() || dir.join("package.json").is_file() && dir.join("app").is_dir() {
                return dir.to_path_buf();
            }
            cur = dir.parent();
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

// ---- photo list ----------------------------------------------------------

const PHOTO_EXT: [&str; 4] = [".jpg", ".jpeg", ".png", ".webp"];
const VIDEO_EXT: [&str; 2] = [".webm", ".mp4"];

fn list_photos(st: &AppState) -> Value {
    let mut names: Vec<String> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&st.photos) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if PHOTO_EXT.contains(&ext_lower(&name).as_str()) {
                names.push(name);
            }
        }
    }
    names.sort();
    Value::Array(
        names
            .into_iter()
            .map(|n| json!({ "name": n, "url": format!("/photos/{}", encode_uri_component(&n)) }))
            .collect(),
    )
}

// ---- video list ----------------------------------------------------------

fn video_guid(rel: &str) -> String {
    let rel = rel.replace('\\', "/");
    let mut hasher = Md5::new();
    hasher.update(rel.as_bytes());
    let digest = hasher.finalize();
    let h: String = digest.iter().map(|b| format!("{b:02x}")).collect();
    let ch = |i: usize| h.as_bytes()[i] as char;
    let variant = format!("{:x}", (ch(16).to_digit(16).unwrap_or(0) & 3) | 8);
    format!(
        "{}-{}-5{}-{}{}-{}",
        &h[0..8],
        &h[8..12],
        &h[13..16],
        variant,
        &h[17..20],
        &h[20..32]
    )
}

fn list_videos(st: &AppState) -> Value {
    let mut dirs: Vec<String> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&st.videos) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            if e.path().is_dir() {
                dirs.push(name);
            }
        }
    }
    dirs.sort();

    let mut out: Vec<Value> = Vec::new();
    for dir in dirs {
        let mut names: Vec<String> = Vec::new();
        if let Ok(rd) = std::fs::read_dir(st.videos.join(&dir)) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if VIDEO_EXT.contains(&ext_lower(&name).as_str()) {
                    names.push(name);
                }
            }
        }
        names.sort();
        let files: Vec<Value> = names
            .into_iter()
            .map(|n| {
                let rel = format!("{dir}/{n}");
                let ext = ext_lower(&n);
                json!({
                    "name": n,
                    "path": rel,
                    "url": format!("/videos/{}/{}", encode_uri_component(&dir), encode_uri_component(&n)),
                    "thumb": format!("/vthumbs/{}.jpg", video_guid(&rel)),
                    "playable": ext == ".webm"
                })
            })
            .collect();
        if !files.is_empty() {
            out.push(json!({ "name": dir, "files": files }));
        }
    }
    Value::Array(out)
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

fn valid_thumb_name(name: &str) -> bool {
    let b = name.as_bytes();
    b.len() == 40
        && name.ends_with(".jpg")
        && b[..36]
            .iter()
            .all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(c) || *c == b'-')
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
        return match weather::get_weather(&st.http, &st.weather_cache).await {
            Ok(data) => json_response(200, &data),
            Err(e) => {
                eprintln!("天气数据获取失败：{e}");
                json_error(502, &e)
            }
        };
    }

    if url_path == "/api/photos" {
        return json_response(200, &list_photos(&st));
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

    if url_path == "/api/videos" {
        return json_response(200, &list_videos(&st));
    }

    if let Some(rest) = url_path.strip_prefix("/vthumbs/") {
        let name = rest.rsplit(['/', '\\']).next().unwrap_or("");
        if !valid_thumb_name(name) {
            return text_response(404, "404 not found");
        }
        let file = st.videos.join(".thumb").join(name);
        if !file.exists() {
            return text_response(404, "404 not found");
        }
        return send_file_range(&headers, &file, "image/jpeg").await;
    }

    if let Some(rest) = url_path.strip_prefix("/videos/") {
        let rel = match percent_decode(rest) {
            Some(r) => r,
            None => return text_response(400, "400 bad request"),
        };
        if rel.contains("..") || rel.contains('\0') {
            return text_response(403, "403 forbidden");
        }
        let clean = rel.trim_start_matches(['/', '\\']);
        if has_root_component(clean) {
            return text_response(403, "403 forbidden");
        }
        let file = st.videos.join(clean);
        if !file.starts_with(&st.videos) {
            return text_response(403, "403 forbidden");
        }
        let mime = mime_or_octet(&file.to_string_lossy());
        return send_file_range(&headers, &file, mime).await;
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

    if let Some(rest) = url_path.strip_prefix("/photos/") {
        let name = match percent_decode(rest) {
            Some(n) => n,
            None => return text_response(400, "400 bad request"),
        };
        if name.contains("..") || name.contains('\0') {
            return text_response(403, "403 forbidden");
        }
        let clean = name.trim_start_matches(['/', '\\']);
        if has_root_component(clean) {
            return text_response(403, "403 forbidden");
        }
        let file = st.photos.join(clean);
        if !file.starts_with(&st.photos) {
            return text_response(403, "403 forbidden");
        }
        let mime = mime_or_octet(&file.to_string_lossy());
        return read_file_response(&file, mime, &format!("404 {name}")).await;
    }

    // Static web page: the copy baked into the exe, or the directory named by
    // TVDASH_DIST when it is set (development: rebuild the web and it takes
    // effect without rebuilding the exe).
    let rel = normalize_static(&url_path);
    if has_root_component(&rel) {
        return text_response(403, "403 forbidden");
    }
    if let Some(dir) = st.dist_override.as_deref() {
        let file = dir.join(&rel);
        if file.starts_with(dir) {
            let mime = mime_or_octet(&file.to_string_lossy());
            return read_file_response(&file, mime, &format!("404 {url_path}")).await;
        }
    }
    if let Some(data) = assets::get(&rel) {
        return bytes_response(data, mime_or_octet(&rel));
    }
    text_response(404, &format!("404 {url_path}"))
}

// ---- main ----------------------------------------------------------------

#[tokio::main]
async fn main() {
    let port: u16 = std::env::args()
        .nth(1)
        .and_then(|s| s.trim().parse::<f64>().ok())
        .map(|n| n as u16)
        .filter(|&p| p != 0)
        .unwrap_or(8000);

    let root = find_root();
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

    println!("仪表盘服务器已启动，根目录：{}", root.display());
    if let Some(dir) = st.dist_override.as_deref() {
        println!("  静态网页  用 TVDASH_DIST 指定的目录：{}", dir.display());
    } else {
        println!("  静态网页  用打包进 exe 的那份（{} 个文件）", assets::ASSETS.len());
    }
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
    println!("\n改完 web-src/ 里的文件，跑 npm run build 后电视上按【菜单键】重新加载即可生效。");
    println!("  （开发时也可以设 TVDASH_DIST=<仓库>/dist，让它读磁盘上的那份，不用重编 exe）");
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
