//! Generic app saves: `saves/<app>.json`.
//! GET returns the whole object ({} when missing); POST shallow-merges
//! top-level fields and writes the file back pretty-printed.

use axum::body::Body;
use axum::http::Method;
use axum::response::Response;
use serde_json::{json, Map, Value};

use crate::util::{empty_response, json_error, json_response, text_response};
use crate::AppState;

const MAX_BODY: usize = 65536;

fn valid_name(name: &str) -> bool {
    let n = name.len();
    if n < 1 || n > 40 {
        return false;
    }
    name.bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

fn read_save(st: &AppState, name: &str) -> Value {
    let path = st.saves.join(format!("{name}.json"));
    match std::fs::read_to_string(path) {
        Ok(text) => match serde_json::from_str::<Value>(&text) {
            Ok(v @ Value::Object(_)) => v,
            _ => json!({}),
        },
        Err(_) => json!({}),
    }
}

fn write_save(st: &AppState, name: &str, obj: &Value) {
    let _ = std::fs::create_dir_all(&st.saves);
    let text = serde_json::to_string_pretty(obj).unwrap_or_else(|_| "{}".to_string());
    let _ = std::fs::write(st.saves.join(format!("{name}.json")), text);
}

pub async fn handle(st: &AppState, method: &Method, name: &str, body: Body) -> Response {
    if !valid_name(name) {
        return json_error(400, "bad name");
    }
    if method == Method::GET {
        return json_response(200, &read_save(st, name));
    }
    if method != Method::POST {
        return text_response(405, "405");
    }

    let bytes = match axum::body::to_bytes(body, MAX_BODY + 1).await {
        Ok(b) => b,
        Err(_) => return empty_response(413),
    };
    if bytes.len() > MAX_BODY {
        return empty_response(413);
    }
    let text = if bytes.is_empty() {
        "{}".to_string()
    } else {
        match std::str::from_utf8(&bytes) {
            Ok(t) => t.to_string(),
            Err(_) => return json_error(400, "bad json"),
        }
    };
    let patch: Value = match serde_json::from_str(&text) {
        Ok(v) => v,
        Err(_) => return json_error(400, "bad json"),
    };
    let patch_obj: &Map<String, Value> = match patch.as_object() {
        Some(o) => o,
        None => return json_error(400, "bad json"),
    };

    let mut merged = read_save(st, name);
    if let Some(obj) = merged.as_object_mut() {
        for (k, v) in patch_obj {
            obj.insert(k.clone(), v.clone());
        }
    }
    write_save(st, name, &merged);
    json_response(200, &merged)
}
