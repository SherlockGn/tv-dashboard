import { defineConfig } from 'vite';
import vue2 from '@vitejs/plugin-vue2';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));

// 产物输出到仓库根目录的 dist/，tools/serve.js 从那里发页面
export default defineConfig({
    plugins: [vue2()],
    build: {
        // 电视 WebView 是 Chrome 66
        target: 'chrome66',
        outDir: path.resolve(root, '../dist'),
        emptyOutDir: true,
        rollupOptions: {
            input: path.resolve(root, 'dash.html')
        }
    }
});
