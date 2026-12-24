/**
 * 监控 GitHub Actions 运行，并把失败 job 的日志尾部打出来。
 *
 *   node tools/ci-watch.js            等待最新一次运行结束
 *   node tools/ci-watch.js <run-id>   等待指定运行
 *
 * 认证：优先用环境变量 GITHUB_TOKEN；没有的话从 git credential 里取
 * （Windows 上是 Git Credential Manager 存的，不会打印出来）。
 */
const { execFileSync, spawnSync } = require('child_process');

const REPO = process.env.GITHUB_REPO || 'SherlockGn/tv-dashboard';
const API = `https://api.github.com/repos/${REPO}`;

function tokenFromGitCredential() {
    try {
        const out = execFileSync('git', ['credential', 'fill'], {
            input: 'protocol=https\nhost=github.com\n\n',
            encoding: 'utf8',
            stdio: ['pipe', 'pipe', 'ignore']
        });
        const line = out.split('\n').find((l) => l.startsWith('password='));
        return line ? line.slice('password='.length).trim() : null;
    } catch (e) {
        return null;
    }
}

const TOKEN = process.env.GITHUB_TOKEN || tokenFromGitCredential();

async function api(path, accept) {
    const headers = { 'User-Agent': 'tv-dashboard-ci-watch', Accept: accept || 'application/vnd.github+json' };
    if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
    const res = await fetch(`${API}${path}`, { headers });
    if (!res.ok) throw new Error(`${path} -> HTTP ${res.status} ${await res.text()}`);
    return res;
}

async function json(path) {
    return (await api(path)).json();
}

async function jobLogs(jobId) {
    const res = await api(`/actions/jobs/${jobId}/logs`, 'application/vnd.github+json');
    return res.text();
}

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function main() {
    let runId = process.argv[2];
    if (!runId) {
        const list = await json('/actions/runs?per_page=5');
        if (!list.workflow_runs.length) {
            console.log('还没有任何运行记录');
            return;
        }
        for (const r of list.workflow_runs) {
            console.log(`${r.id}  ${r.name}  ${r.status}/${r.conclusion}  ${r.head_branch}  ${r.created_at}`);
        }
        runId = list.workflow_runs[0].id;
        console.log(`\n→ 跟踪 run ${runId}\n`);
    }

    let lastJobs = '';
    for (;;) {
        const run = (await json(`/actions/runs/${runId}`)).run || (await json(`/actions/runs/${runId}`));
        const jobs = (await json(`/actions/runs/${runId}/jobs`)).jobs || [];

        const snapshot = jobs.map((j) => `${j.name}:${j.status}:${j.conclusion}`).join('|');
        if (snapshot !== lastJobs) {
            lastJobs = snapshot;
            for (const job of jobs) {
                const mark = job.status === 'completed' ? (job.conclusion === 'success' ? '✓' : '✗') : '…';
                console.log(`  ${mark} ${job.name}  ${job.status}/${job.conclusion}`);
            }
        }

        if (run.status === 'completed') {
            console.log(`\n结果: ${run.conclusion}   ${run.html_url}`);
            if (run.conclusion !== 'success') {
                for (const job of jobs.filter((j) => j.conclusion !== 'success')) {
                    console.log(`\n===== ${job.name} (${job.conclusion}) =====`);
                    try {
                        const logs = await jobLogs(job.id);
                        const lines = logs.split('\n');
                        console.log(lines.slice(-250).join('\n'));
                    } catch (e) {
                        console.log(`（日志拉取失败：${e.message}）`);
                    }
                }
            }
            process.exit(run.conclusion === 'success' ? 0 : 1);
        }
        await sleep(15);
    }
}

main().catch((e) => {
    const msg = String((e.cause && e.cause.code) || e.message || '');
    // 本机有 fake-ip 代理会 MITM 证书，Node 自带 TLS 链不认，交给系统证书库
    if (!process.env.CI_WATCH_NO_RESPAWN && /UNABLE_TO_VERIFY_LEAF_SIGNATURE|fetch failed/i.test(msg)) {
        console.error('（用系统证书库重试：--use-system-ca）');
        const r = spawnSync(process.execPath, ['--use-system-ca', __filename, ...process.argv.slice(2)], {
            stdio: 'inherit',
            env: { ...process.env, CI_WATCH_NO_RESPAWN: '1' }
        });
        process.exit(r.status === null ? 1 : r.status);
    }
    console.error('错误:', e.message);
    process.exit(2);
});
