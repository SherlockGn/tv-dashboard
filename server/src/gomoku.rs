//! Gomoku AI: stateless wrapper around the Rapfi engine (Piskvork/Gomocup protocol).
//!
//! The server keeps no game state: the frontend sends the full move list every
//! time and the engine is fed the whole board with BOARD ... DONE.
//!
//!   POST /api/gomoku/move
//!     { moves: [[x,y], ...], color: 'black'|'white', ms?: think ms }
//!   -> { move: [x,y], ms: elapsed }  or  { error: '...' }

use std::collections::HashSet;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::{Duration, Instant};

use axum::body::Body;
use axum::http::{Method, StatusCode};
use axum::response::Response;
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};

use crate::util::{empty_response, is_integer, json_error, json_response, num_coerce};
use crate::AppState;

pub const SIZE: i32 = 15;
const MAX_BODY: usize = 65536;
const EXES: [&str; 2] = [
    "pbrain-rapfi-windows-avx2.exe",
    "pbrain-rapfi-windows-sse.exe",
];

struct Proc {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
    buf: Vec<u8>,
}

pub struct Engine {
    dir: PathBuf,
    exe_override: Option<PathBuf>,
    proc: Option<Proc>,
}

impl Engine {
    pub fn new(dir: PathBuf, exe_override: Option<PathBuf>) -> Self {
        Engine {
            dir,
            exe_override,
            proc: None,
        }
    }

    fn find_exe(&self) -> Option<PathBuf> {
        if let Some(e) = &self.exe_override {
            return Some(e.clone());
        }
        for name in EXES {
            let p = self.dir.join(name);
            if p.exists() {
                return Some(p);
            }
        }
        None
    }

    pub fn ensure_child(&mut self) -> Result<(), String> {
        if self.proc.is_some() {
            return Ok(());
        }
        let exe = self
            .find_exe()
            .ok_or_else(|| format!("找不到 Rapfi 引擎：{}", self.dir.display()))?;
        let mut cmd = Command::new(&exe);
        cmd.current_dir(&self.dir)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true);
        #[cfg(windows)]
        {
            cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }
        let mut child = cmd.spawn().map_err(|e| e.to_string())?;
        let stdin = child.stdin.take().ok_or("no stdin")?;
        let stdout = child.stdout.take().ok_or("no stdout")?;
        self.proc = Some(Proc {
            child,
            stdin,
            stdout: BufReader::new(stdout),
            buf: Vec::new(),
        });
        Ok(())
    }

    fn kill(&mut self) {
        if let Some(mut p) = self.proc.take() {
            let _ = p.child.start_kill();
        }
    }

    fn dead_err(&mut self) -> String {
        let code = match &mut self.proc {
            Some(p) => match p.child.try_wait() {
                Ok(Some(st)) => st
                    .code()
                    .map(|c| c.to_string())
                    .unwrap_or_else(|| "null".to_string()),
                _ => "null".to_string(),
            },
            None => "null".to_string(),
        };
        self.kill();
        format!("引擎退出 {code}")
    }

    async fn send(&mut self, line: &str) {
        if let Some(p) = self.proc.as_mut() {
            let data = format!("{line}\n");
            let _ = p.stdin.write_all(data.as_bytes()).await;
            let _ = p.stdin.flush().await;
        }
    }

    async fn expect(
        &mut self,
        test: impl Fn(&str) -> bool,
        timeout_ms: u64,
    ) -> Result<String, String> {
        let deadline = tokio::time::Instant::now() + Duration::from_millis(timeout_ms);
        loop {
            if let Some(p) = self.proc.as_mut() {
                while let Some(pos) = p.buf.iter().position(|&b| b == b'\n') {
                    let raw: Vec<u8> = p.buf.drain(..=pos).collect();
                    let line = String::from_utf8_lossy(&raw[..raw.len() - 1]).to_string();
                    let line = line.trim_end_matches('\r').trim().to_string();
                    if line.is_empty() {
                        continue;
                    }
                    if line.starts_with("ERROR") {
                        return Err(line.chars().take(120).collect());
                    }
                    if test(&line) {
                        return Ok(line);
                    }
                }
            } else {
                return Err("引擎已退出".to_string());
            }

            let mut tmp = [0u8; 4096];
            let res = {
                let p = self.proc.as_mut().unwrap();
                tokio::time::timeout_at(deadline, p.stdout.read(&mut tmp)).await
            };
            let n = match res {
                Err(_) => {
                    self.kill();
                    return Err("引擎超时".to_string());
                }
                Ok(Ok(0)) => return Err(self.dead_err()),
                Ok(Ok(n)) => n,
                Ok(Err(_)) => return Err(self.dead_err()),
            };
            if let Some(p) = self.proc.as_mut() {
                p.buf.extend_from_slice(&tmp[..n]);
            }
        }
    }

    pub async fn ask(
        &mut self,
        moves: &[(i32, i32)],
        color: &str,
        ms: u64,
    ) -> Result<(i32, i32), String> {
        self.ensure_child()?;

        // 1. reset board: START 15 -> OK
        self.send(&format!("START {SIZE}")).await;
        self.expect(|l| l == "OK", 15000).await?;

        // 2. rules / time (no reply)
        self.send("INFO RULE 0").await; // freestyle, no forbidden moves
        self.send(&format!("INFO TIMEOUT_TURN {ms}")).await;
        self.send("INFO THREAD_NUM 1").await;

        // 3. place all stones: 1 = self, 2 = opponent
        if moves.is_empty() {
            self.send("BEGIN").await;
        } else {
            self.send("BOARD").await;
            for (i, m) in moves.iter().enumerate() {
                let side = if i % 2 == 0 { "black" } else { "white" };
                let v = if side == color { 1 } else { 2 };
                self.send(&format!("{},{},{}", m.0, m.1, v)).await;
            }
            self.send("DONE").await;
        }

        let line = self.expect(is_coord_line, ms + 8000).await?;
        let (a, b) = line.split_once(',').ok_or("引擎返回格式错误")?;
        let x = a.trim().parse::<i32>().map_err(|e| e.to_string())?;
        let y = b.trim().parse::<i32>().map_err(|e| e.to_string())?;
        Ok((x, y))
    }
}

fn is_coord_line(line: &str) -> bool {
    let Some((a, b)) = line.split_once(',') else {
        return false;
    };
    let ok = |s: &str| {
        let n = s.len();
        (1..=2).contains(&n) && s.bytes().all(|b| b.is_ascii_digit())
    };
    ok(a) && ok(b)
}

pub async fn handle(st: &AppState, method: &Method, body: Body) -> Response {
    if method != Method::POST {
        return json_error(405, "POST only");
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
        String::from_utf8_lossy(&bytes).to_string()
    };
    let q: Value = match serde_json::from_str(&text) {
        Ok(v) => v,
        Err(_) => return json_error(400, "bad json"),
    };

    let color = q.get("color").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let arr = match q.get("moves").and_then(|v| v.as_array()) {
        Some(a) => a,
        None => return json_error(400, "bad request"),
    };
    if arr.len() > (SIZE * SIZE) as usize || (color != "black" && color != "white") {
        return json_error(400, "bad request");
    }

    let mut moves: Vec<(i32, i32)> = Vec::with_capacity(arr.len());
    let mut seen: HashSet<(i32, i32)> = HashSet::new();
    for m in arr {
        let pair = match m.as_array() {
            Some(a) if a.len() == 2 => a,
            _ => return json_error(400, "bad move"),
        };
        if !is_integer(&pair[0]) || !is_integer(&pair[1]) {
            return json_error(400, "bad move");
        }
        let (x, y) = (pair[0].as_f64().unwrap_or(-1.0), pair[1].as_f64().unwrap_or(-1.0));
        if x < 0.0 || x >= SIZE as f64 || y < 0.0 || y >= SIZE as f64 {
            return json_error(400, "bad move");
        }
        let (x, y) = (x as i32, y as i32);
        if !seen.insert((x, y)) {
            return json_error(400, "duplicate move");
        }
        moves.push((x, y));
    }

    let to_move = if moves.len() % 2 == 0 { "black" } else { "white" };
    if color != to_move {
        return json_error(400, &format!("not {color} turn"));
    }

    let mut ms = num_coerce(q.get("ms"));
    if !(ms > 0.0) {
        ms = 1000.0;
    }
    let ms = ms.round().clamp(200.0, 5000.0) as u64;

    let t0 = Instant::now();
    let engine = st.gomoku.clone();
    let res = tokio::spawn(async move {
        let mut e = engine.lock().await;
        e.ask(&moves, &color, ms).await
    })
    .await;

    match res {
        Ok(Ok((x, y))) => json_response(
            200,
            &json!({ "move": [x, y], "ms": t0.elapsed().as_millis() as u64 }),
        ),
        Ok(Err(e)) => json_error(500, &e),
        Err(e) => json_error(StatusCode::INTERNAL_SERVER_ERROR.as_u16(), &e.to_string()),
    }
}
