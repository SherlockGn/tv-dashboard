// 编译期把静态网页打包进 exe。
//
// 做法：把 dist/ 下的文件复制到 OUT_DIR/assets/，再生成一张 include_bytes! 的表，
// main.rs 用 include! 把它编进程序。运行时直接从内存里发出去，
// 所以 exe 拷到哪都能单独跑，不用再带一个 dist/ 目录。
//
// 没加任何第三方依赖，cargo build 不需要联网。

use std::env;
use std::fs;
use std::path::{Path, PathBuf};

fn main() {
    let manifest =
        PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    // dist/ 在仓库根下（server/ 的上一层），由 web-src 里的 npm run build 生成
    let dist = manifest
        .parent()
        .map(|p| p.join("dist"))
        .unwrap_or_else(|| manifest.join("dist"));
    let out = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR"));
    let assets = out.join("assets");

    let _ = fs::remove_dir_all(&assets);
    fs::create_dir_all(&assets).expect("创建 OUT_DIR/assets 失败");

    let mut files: Vec<(String, PathBuf)> = Vec::new();
    if dist.is_dir() {
        collect(&dist, &dist, &assets, &mut files);
    } else {
        println!(
            "cargo:warning=没找到 {}，这次没有打包静态网页（先在 web-src 里跑 npm run build）",
            dist.display()
        );
    }
    files.sort();

    let mut code = String::from("pub static ASSETS: &[(&str, &[u8])] = &[\n");
    for (rel, src) in &files {
        // dist 里的文件改了要重新编译
        println!("cargo:rerun-if-changed={}", src.display());
        code.push_str(&format!(
            "    ({:?}, include_bytes!(concat!(env!(\"OUT_DIR\"), \"/assets/{}\"))),\n",
            rel, rel
        ));
    }
    code.push_str("];\n");
    fs::write(out.join("assets_gen.rs"), code).expect("写 assets_gen.rs 失败");

    println!("cargo:rerun-if-changed={}", dist.display());
    println!("已打包 {} 个静态网页文件进 exe", files.len());
}

/// 递归收集 dist 下的文件，边收集边复制到 OUT_DIR/assets
fn collect(root: &Path, dir: &Path, out_dir: &Path, files: &mut Vec<(String, PathBuf)>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for entry in rd.flatten() {
        let path = entry.path();
        let Ok(ft) = entry.file_type() else { continue };
        if ft.is_dir() {
            collect(root, &path, out_dir, files);
        } else if ft.is_file() {
            let Ok(rel) = path.strip_prefix(root) else { continue };
            let rel_s = rel.to_string_lossy().replace('\\', "/");
            let target = out_dir.join(&rel_s);
            if let Some(parent) = target.parent() {
                let _ = fs::create_dir_all(parent);
            }
            if fs::copy(&path, &target).is_ok() {
                files.push((rel_s, path));
            }
        }
    }
}
