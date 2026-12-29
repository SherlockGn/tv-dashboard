//! Shared HTTP helpers: responses, percent-encoding, query strings, MIME types,
//! JS-like number/truthiness coercion, and Range file streaming.

use std::path::Path;
use std::time::Duration;

use axum::body::Body;
use axum::http::{header, HeaderMap};
use axum::response::Response;
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio_util::io::ReaderStream;

// ---- responses -----------------------------------------------------------

/// Same headers as the JS `sendJson`: JSON UTF-8, never cached.
pub fn json_response(status: u16, value: &Value) -> Response {
    let body = serde_json::to_vec(value).unwrap_or_else(|_| b"null".to_vec());
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json; charset=utf-8")
        .header(header::CACHE_CONTROL, "no-store, must-revalidate")
        .body(Body::from(body))
        .unwrap()
}

pub fn json_error(status: u16, msg: &str) -> Response {
    json_response(status, &json!({ "error": msg }))
}

pub fn text_response(status: u16, body: &str) -> Response {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .body(Body::from(body.to_string()))
        .unwrap()
}

/// Empty response body (used where the JS server just destroys the socket).
pub fn empty_response(status: u16) -> Response {
    Response::builder()
        .status(status)
        .body(Body::empty())
        .unwrap()
}

// ---- encoding ------------------------------------------------------------

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

/// Strict percent-decoding; `None` on malformed escapes or invalid UTF-8
/// (same as `decodeURIComponent` throwing).
pub fn percent_decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return None;
            }
            let hi = hex_val(bytes[i + 1])?;
            let lo = hex_val(bytes[i + 2])?;
            out.push(hi * 16 + lo);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn percent_decode_lossy(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push(hi * 16 + lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Application/x-www-form-urlencoded value decoding (`URLSearchParams`):
/// `+` is a space, malformed escapes are tolerated.
fn decode_form(s: &str) -> String {
    percent_decode_lossy(&s.replace('+', " "))
}

pub fn parse_query(raw: Option<&str>) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for part in raw.unwrap_or("").split('&') {
        if part.is_empty() {
            continue;
        }
        let (k, v) = match part.split_once('=') {
            Some((k, v)) => (k, v),
            None => (part, ""),
        };
        out.push((decode_form(k), decode_form(v)));
    }
    out
}

/// First value for a key, like `URLSearchParams.get`.
pub fn qget(q: &[(String, String)], key: &str) -> Option<String> {
    q.iter().find(|(k, _)| k == key).map(|(_, v)| v.clone())
}

/// JavaScript `encodeURIComponent`.
pub fn encode_uri_component(s: &str) -> String {
    let mut out = String::new();
    for &b in s.as_bytes() {
        let c = b as char;
        if c.is_ascii_alphanumeric()
            || matches!(
                b,
                b'-' | b'_' | b'.' | b'!' | b'~' | b'*' | b'\'' | b'(' | b')'
            )
        {
            out.push(c);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

// ---- JS coercion ---------------------------------------------------------

/// JavaScript `Number(str)` (undefined / unparsable -> NaN).
pub fn js_number(s: Option<&str>) -> f64 {
    match s {
        None => 0.0,
        Some(t) => {
            let t = t.trim();
            if t.is_empty() {
                0.0
            } else {
                t.parse::<f64>().unwrap_or(f64::NAN)
            }
        }
    }
}

/// JavaScript `Number(value)` for a JSON value.
pub fn num_coerce(v: Option<&Value>) -> f64 {
    match v {
        None => f64::NAN,
        Some(Value::Null) => 0.0,
        Some(Value::Bool(b)) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        Some(Value::Number(n)) => n.as_f64().unwrap_or(f64::NAN),
        Some(Value::String(s)) => js_number(Some(s)),
        Some(_) => f64::NAN,
    }
}

/// JavaScript truthiness.
pub fn js_truthy(v: Option<&Value>) -> bool {
    match v {
        None | Some(Value::Null) => false,
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map(|f| f != 0.0 && !f.is_nan()).unwrap_or(false),
        Some(Value::String(s)) => !s.is_empty(),
        Some(_) => true,
    }
}

pub fn is_integer(v: &Value) -> bool {
    match v {
        Value::Number(n) => {
            if n.is_i64() || n.is_u64() {
                true
            } else {
                n.as_f64().map(|f| f.fract() == 0.0 && f.is_finite()).unwrap_or(false)
            }
        }
        _ => false,
    }
}

/// JavaScript number to string for integer-ish numbers (`4` -> "4").
pub fn num_str(f: f64) -> String {
    if f.fract() == 0.0 && f.abs() < 1e15 {
        format!("{}", f as i64)
    } else {
        format!("{}", f)
    }
}

// ---- MIME / extensions ---------------------------------------------------

/// Node `path.extname(name).toLowerCase()`.
pub fn ext_lower(name: &str) -> String {
    let base = name.rsplit(['/', '\\']).next().unwrap_or(name);
    match base.rfind('.') {
        Some(i) if i > 0 => base[i..].to_ascii_lowercase(),
        _ => String::new(),
    }
}

fn mime_for_ext(ext: &str) -> Option<&'static str> {
    match ext {
        ".html" => Some("text/html; charset=utf-8"),
        ".css" => Some("text/css; charset=utf-8"),
        ".js" => Some("text/javascript; charset=utf-8"),
        ".json" => Some("application/json; charset=utf-8"),
        ".png" => Some("image/png"),
        ".jpg" | ".jpeg" => Some("image/jpeg"),
        ".webp" => Some("image/webp"),
        ".svg" => Some("image/svg+xml"),
        ".ico" => Some("image/x-icon"),
        ".webm" => Some("video/webm"),
        ".mp4" => Some("video/mp4"),
        _ => None,
    }
}

pub fn mime_of(name: &str) -> Option<&'static str> {
    mime_for_ext(&ext_lower(name))
}

pub fn mime_or_octet(name: &str) -> &'static str {
    mime_of(name).unwrap_or("application/octet-stream")
}

// ---- remote JSON ---------------------------------------------------------

/// GET a URL and parse it as JSON. Error strings mirror the JS ones.
pub async fn http_get_json(
    client: &reqwest::Client,
    url: &str,
    timeout: Duration,
    user_agent: Option<&str>,
) -> Result<Value, String> {
    let mut rb = client.get(url).timeout(timeout);
    if let Some(ua) = user_agent {
        rb = rb.header(header::USER_AGENT, ua);
    }
    let res = rb.send().await.map_err(|e| {
        if e.is_timeout() {
            format!("请求超时：{url}")
        } else {
            e.to_string()
        }
    })?;
    let status = res.status().as_u16();
    if status != 200 {
        return Err(format!("HTTP {status} {url}"));
    }
    let text = res.text().await.map_err(|e| {
        if e.is_timeout() {
            format!("请求超时：{url}")
        } else {
            e.to_string()
        }
    })?;
    serde_json::from_str(&text).map_err(|_| format!("返回的不是 JSON：{url}"))
}

// ---- Range file streaming ------------------------------------------------

fn parse_range(r: &str, size: i64) -> Option<(i64, i64)> {
    let pos = r.find("bytes=")?;
    let rest = &r[pos + 6..];
    let (left, right_part) = rest.split_once('-')?;
    if !left.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let right_digits: String = right_part
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    let left_num: Option<i64> = if left.is_empty() {
        None
    } else {
        Some(left.parse::<i64>().unwrap_or(i64::MAX))
    };
    let right_num: Option<i64> = if right_digits.is_empty() {
        None
    } else {
        Some(right_digits.parse::<i64>().unwrap_or(i64::MAX))
    };
    let mut start = if left.is_empty() {
        size.saturating_sub(right_num.unwrap_or(0))
    } else {
        left_num.unwrap_or(0)
    };
    let mut end = if right_num.is_none() || left.is_empty() {
        size - 1
    } else {
        right_num.unwrap()
    };
    if end >= size {
        end = size - 1;
    }
    if start < 0 {
        start = 0;
    }
    Some((start, end))
}

/// Send a file with Range support (same quirks as the JS `sendFileRange`).
pub async fn send_file_range(headers: &HeaderMap, file: &Path, mime: &str) -> Response {
    let meta = match tokio::fs::metadata(file).await {
        Ok(m) if m.is_file() => m,
        _ => return text_response(404, "404"),
    };
    let size = meta.len() as i64;

    if let Some(range) = headers.get(header::RANGE).and_then(|v| v.to_str().ok()) {
        if let Some((start, end)) = parse_range(range, size) {
            if start > end {
                return Response::builder()
                    .status(416)
                    .header(header::CONTENT_RANGE, format!("bytes */{size}"))
                    .body(Body::empty())
                    .unwrap();
            }
            let len = (end - start + 1) as u64;
            let mut f = match tokio::fs::File::open(file).await {
                Ok(f) => f,
                Err(_) => return text_response(404, "404"),
            };
            if f.seek(std::io::SeekFrom::Start(start as u64)).await.is_err() {
                return text_response(404, "404");
            }
            let stream = ReaderStream::new(f.take(len));
            return Response::builder()
                .status(206)
                .header(header::CONTENT_TYPE, mime)
                .header(header::ACCEPT_RANGES, "bytes")
                .header(header::CACHE_CONTROL, "no-store, must-revalidate")
                .header(
                    header::CONTENT_RANGE,
                    format!("bytes {start}-{end}/{size}"),
                )
                .header(header::CONTENT_LENGTH, len.to_string())
                .body(Body::from_stream(stream))
                .unwrap();
        }
    }

    let f = match tokio::fs::File::open(file).await {
        Ok(f) => f,
        Err(_) => return text_response(404, "404"),
    };
    let stream = ReaderStream::new(f);
    Response::builder()
        .status(200)
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CACHE_CONTROL, "no-store, must-revalidate")
        .header(header::CONTENT_LENGTH, size.to_string())
        .body(Body::from_stream(stream))
        .unwrap()
}

/// Read a whole file into memory and send it (404 with custom text on error).
pub async fn read_file_response(file: &Path, mime: &str, notfound: &str) -> Response {
    match tokio::fs::read(file).await {
        Ok(data) => Response::builder()
            .status(200)
            .header(header::CONTENT_TYPE, mime)
            .header(header::CACHE_CONTROL, "no-store, must-revalidate")
            .body(Body::from(data))
            .unwrap(),
        Err(_) => text_response(404, notfound),
    }
}

/// 直接从内存里发一段内容（打包进 exe 的静态网页用）
pub fn bytes_response(data: &[u8], mime: &str) -> Response {
    Response::builder()
        .status(200)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CACHE_CONTROL, "no-store, must-revalidate")
        .body(Body::from(data.to_vec()))
        .unwrap()
}
