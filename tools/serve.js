/**
 * 本地仪表盘服务器：把 web/ 目录用 HTTP 暴露出去。
 *
 * 电视上的 APK 会去 http://<你的局域网IP>:<端口>/dash.html 加载仪表盘，
 * 所以改完 web/ 里的文件，只要电视刷新一下就是新的，
 * 不需要重新编译 APK。
 *
 *   node tools/serve.js         默认 0.0.0.0:8000
 *   node tools/serve.js 9000    换端口
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..', 'web');
const PORT = Number(process.argv[2]) || 8000;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath === '/' || urlPath === '/index.html') {
        urlPath = '/dash.html';
    }

    const file = path.join(ROOT, path.normalize(urlPath).replace(/^[/\\]+/, ''));
    if (!file.startsWith(ROOT)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 forbidden');
        return;
    }

    fs.readFile(file, (err, data) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 ' + urlPath);
            return;
        }
        res.writeHead(200, {
            'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
            // 不缓存：改完文件刷新就能看到
            'Cache-Control': 'no-store, must-revalidate'
        });
        res.end(data);
    });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log('仪表盘服务器已启动，根目录：' + ROOT);
    console.log('  本机     http://127.0.0.1:' + PORT + '/dash.html');
    for (const list of Object.values(os.networkInterfaces())) {
        for (const ni of list || []) {
            if (ni.family === 'IPv4' && !ni.internal) {
                console.log('  局域网   http://' + ni.address + ':' + PORT + '/dash.html   ← 电视用这个');
            }
        }
    }
    console.log('\n改完 assets 里的文件，电视上按【菜单键】重新加载即可生效。');
});
