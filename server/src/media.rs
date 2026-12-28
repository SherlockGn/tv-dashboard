//! Photo and video browsing backends: pure reverse proxies to share-my-file.
//!
//!   GET /api/pb/list|thumb|full?dir=&file=   photos on SMF G:/喵喵相册
//!   GET /api/vb/list|thumb|full?dir=&file=   videos on SMF G:/Sing Along
//!
//! Nothing is cached or written to disk locally; Range headers pass through so
//! the TV can seek in videos.

use std::cmp::Ordering;
use std::time::Duration;

use axum::body::Body;
use axum::http::{header, HeaderMap};
use axum::response::Response;
use pinyin::ToPinyin;
use serde_json::{json, Value};

use crate::util::{
    encode_uri_component, ext_lower, http_get_json, js_truthy, json_error, json_response, qget,
    text_response,
};
use crate::AppState;

const PHOTO_LABEL: &str = "喵喵相册";
const PHOTO_ROOT: &str = "G:/喵喵相册";
const VIDEO_LABEL: &str = "Sing Along";
const MUSIC_LABEL: &str = "音乐";
const THUMB_SIZE: u32 = 320;
const LIST_TIMEOUT: Duration = Duration::from_secs(20);

const IMG_EXT: [&str; 6] = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"];
const VIDEO_EXT: [&str; 6] = [".mp4", ".webm", ".mkv", ".mov", ".m4v", ".avi"];
const AUDIO_EXT: [&str; 8] = [
    ".mp3", ".m4a", ".aac", ".flac", ".wav", ".ogg", ".opus", ".wma",
];

// ---- path validation -----------------------------------------------------

/// Relative directory: plain names separated by '/'; no "..", no absolute
/// paths, no backslashes, no Windows-reserved characters.
pub fn safe_rel(dir: &str) -> Option<String> {
    let d = dir.trim_start_matches('/');
    if d.is_empty() {
        return Some(String::new());
    }
    for p in d.split('/') {
        if p.is_empty()
            || p == "."
            || p == ".."
            || p.contains('\\')
            || p.chars().any(|c| matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*'))
        {
            return None;
        }
    }
    Some(d.to_string())
}

/// Single file name with an allowed extension.
pub fn safe_name(name: &str, exts: &[&str]) -> bool {
    if name.is_empty() || name.contains('/') || name.contains('\\') {
        return false;
    }
    if name == "." || name == ".." {
        return false;
    }
    exts.contains(&ext_lower(name).as_str())
}

fn is_img(name: &str) -> bool {
    IMG_EXT.contains(&ext_lower(name).as_str())
}

fn is_video(name: &str) -> bool {
    VIDEO_EXT.contains(&ext_lower(name).as_str())
}

// ---- share-my-file paths -------------------------------------------------

fn smf_encode(p: &str) -> String {
    p.split('/')
        .map(encode_uri_component)
        .collect::<Vec<_>>()
        .join("/")
}

fn smf_abs(root: &str, rel: &str, name: &str) -> String {
    let mut p = root.to_string();
    if !rel.is_empty() {
        p.push('/');
        p.push_str(rel);
    }
    if !name.is_empty() {
        p.push('/');
        p.push_str(name);
    }
    p
}

fn photo_mime(name: &str) -> &'static str {
    match ext_lower(name).as_str() {
        ".png" => "image/png",
        ".webp" => "image/webp",
        ".gif" => "image/gif",
        ".bmp" => "image/bmp",
        _ => "image/jpeg",
    }
}

fn video_mime(name: &str) -> &'static str {
    match ext_lower(name).as_str() {
        ".webm" => "video/webm",
        ".mkv" => "video/x-matroska",
        ".mov" => "video/quicktime",
        _ => "video/mp4",
    }
}

fn audio_mime(name: &str) -> &'static str {
    match ext_lower(name).as_str() {
        ".m4a" => "audio/mp4",
        ".aac" => "audio/aac",
        ".flac" => "audio/flac",
        ".wav" => "audio/wav",
        ".ogg" => "audio/ogg",
        ".opus" => "audio/opus",
        ".wma" => "audio/x-ms-wma",
        _ => "audio/mpeg",
    }
}

// ---- sorting (approximates localeCompare('zh-Hans-CN') via pinyin) -------

fn zh_key(s: &str) -> (String, String) {
    let mut pinyin = String::new();
    for ch in s.chars() {
        match ch.to_pinyin() {
            Some(p) => pinyin.push_str(p.plain()),
            None => pinyin.push(ch.to_ascii_lowercase()),
        }
    }
    (pinyin, s.to_lowercase())
}

fn zh_cmp(a: &str, b: &str) -> Ordering {
    zh_key(a).cmp(&zh_key(b)).then_with(|| a.cmp(b))
}

// ---- SMF listing ---------------------------------------------------------

async fn list_smf(
    st: &AppState,
    root: &str,
    rel: &str,
    exts: &[&str],
) -> Option<(Vec<Value>, Vec<Value>)> {
    let url = format!("{}/api/files/{}", st.smf_base, smf_encode(&smf_abs(root, rel, "")));
    let data = http_get_json(&st.http, &url, LIST_TIMEOUT, None).await.ok()?;
    let entries = data.get("entries").and_then(|v| v.as_array()).cloned().unwrap_or_default();

    let mut dirs: Vec<String> = Vec::new();
    let mut files: Vec<(String, Value)> = Vec::new();
    for e in &entries {
        let n = match e.get("name").and_then(|v| v.as_str()) {
            Some(s) if !s.is_empty() => s.to_string(),
            _ => continue,
        };
        if e.get("is_dir") == Some(&Value::Bool(true)) {
            dirs.push(n);
        } else if exts.contains(&ext_lower(&n).as_str()) {
            let size = match e.get("size") {
                Some(v) if js_truthy(Some(v)) => v.clone(),
                _ => json!(0),
            };
            files.push((n, size));
        }
    }
    dirs.sort_by(|a, b| zh_cmp(a, b));
    files.sort_by(|a, b| zh_cmp(&a.0, &b.0));

    let dirs = dirs.into_iter().map(|n| json!({ "name": n })).collect();
    let files = files
        .into_iter()
        .map(|(n, size)| json!({ "name": n, "size": size }))
        .collect();
    Some((dirs, files))
}

// ---- remote Range passthrough --------------------------------------------

async fn send_remote_range(
    st: &AppState,
    headers: &HeaderMap,
    url: &str,
    fallback_type: &str,
    log_prefix: &str,
) -> Response {
    let mut rb = st.http.get(url);
    if let Some(range) = headers.get(header::RANGE).and_then(|v| v.to_str().ok()) {
        rb = rb.header(header::RANGE, range);
    }
    let up = match rb.send().await {
        Ok(r) => r,
        Err(e) => {
            eprintln!("{log_prefix}{e}");
            return text_response(502, "502");
        }
    };
    let status = up.status().as_u16();
    if status != 200 && status != 206 {
        return text_response(502, "502");
    }

    let mut b = Response::builder()
        .status(status)
        .header(
            header::CONTENT_TYPE,
            up.headers()
                .get(header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or(fallback_type),
        )
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CACHE_CONTROL, "private, max-age=86400");
    if let Some(cl) = up.headers().get(header::CONTENT_LENGTH).and_then(|v| v.to_str().ok()) {
        b = b.header(header::CONTENT_LENGTH, cl);
    }
    if let Some(cr) = up.headers().get(header::CONTENT_RANGE).and_then(|v| v.to_str().ok()) {
        b = b.header(header::CONTENT_RANGE, cr);
    }
    b.body(Body::from_stream(up.bytes_stream())).unwrap()
}

// ---- handlers ------------------------------------------------------------

pub async fn handle_photos(
    st: &AppState,
    headers: &HeaderMap,
    action: &str,
    q: &[(String, String)],
) -> Response {
    let rel = match safe_rel(&qget(q, "dir").unwrap_or_default()) {
        Some(r) => r,
        None => return text_response(403, "403 forbidden"),
    };

    if action == "list" {
        return match list_smf(st, PHOTO_ROOT, &rel, &IMG_EXT).await {
            Some((dirs, files)) => json_response(
                200,
                &json!({ "label": PHOTO_LABEL, "dir": rel, "dirs": dirs, "files": files }),
            ),
            None => json_error(502, "list failed"),
        };
    }

    let name = qget(q, "file").unwrap_or_default();
    if !safe_name(&name, &IMG_EXT) {
        return text_response(403, "403 forbidden");
    }

    match action {
        "thumb" => {
            let url = format!(
                "{}/api/thumb/{}?size={THUMB_SIZE}",
                st.smf_base,
                smf_encode(&smf_abs(PHOTO_ROOT, &rel, &name))
            );
            send_remote_range(st, headers, &url, "image/png", "取图失败：").await
        }
        "full" => {
            let url = format!(
                "{}/api/content/{}",
                st.smf_base,
                smf_encode(&smf_abs(PHOTO_ROOT, &rel, &name))
            );
            send_remote_range(st, headers, &url, photo_mime(&name), "取图失败：").await
        }
        _ => text_response(404, "404"),
    }
}

pub async fn handle_videos(
    st: &AppState,
    headers: &HeaderMap,
    action: &str,
    q: &[(String, String)],
) -> Response {
    let rel = match safe_rel(&qget(q, "dir").unwrap_or_default()) {
        Some(r) => r,
        None => return text_response(403, "403 forbidden"),
    };
    let root = st.smf_video_root.clone();

    if action == "list" {
        return match list_smf(st, &root, &rel, &VIDEO_EXT).await {
            Some((dirs, files)) => json_response(
                200,
                &json!({ "label": VIDEO_LABEL, "dir": rel, "dirs": dirs, "files": files }),
            ),
            None => json_error(502, "list failed"),
        };
    }

    let name = qget(q, "file").unwrap_or_default();
    if !safe_name(&name, &VIDEO_EXT) {
        return text_response(403, "403 forbidden");
    }

    match action {
        "thumb" => {
            let url = format!(
                "{}/api/thumb/{}?size={THUMB_SIZE}",
                st.smf_base,
                smf_encode(&smf_abs(&root, &rel, &name))
            );
            send_remote_range(st, headers, &url, "image/png", "取视频失败：").await
        }
        "full" => {
            let url = format!(
                "{}/api/content/{}",
                st.smf_base,
                smf_encode(&smf_abs(&root, &rel, &name))
            );
            send_remote_range(st, headers, &url, video_mime(&name), "取视频失败：").await
        }
        _ => text_response(404, "404"),
    }
}

/// 音乐：列表 + 音频流。
///
/// 音乐没有缩略图也没有专辑封面（share-my-file 的 /api/thumb 对音频是 404，
/// 这些 mp3 里也没有 ID3 的 APIC 封面帧），所以前端只用文字和一个音符图标。
pub async fn handle_music(
    st: &AppState,
    headers: &HeaderMap,
    action: &str,
    q: &[(String, String)],
) -> Response {
    let rel = match safe_rel(&qget(q, "dir").unwrap_or_default()) {
        Some(r) => r,
        None => return text_response(403, "403 forbidden"),
    };
    let root = st.smf_music_root.clone();

    if action == "list" {
        return match list_smf(st, &root, &rel, &AUDIO_EXT).await {
            Some((dirs, files)) => json_response(
                200,
                &json!({ "label": MUSIC_LABEL, "dir": rel, "dirs": dirs, "files": files }),
            ),
            None => json_error(502, "list failed"),
        };
    }

    let name = qget(q, "file").unwrap_or_default();
    if !safe_name(&name, &AUDIO_EXT) {
        return text_response(403, "403 forbidden");
    }

    match action {
        "full" => {
            let url = format!(
                "{}/api/content/{}",
                st.smf_base,
                smf_encode(&smf_abs(&root, &rel, &name))
            );
            send_remote_range(st, headers, &url, audio_mime(&name), "取音频失败：").await
        }
        _ => text_response(404, "404"),
    }
}
