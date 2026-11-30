import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const cases = [
  ['xiaohongshu', '千禧年是在我离开家的那天结束的 中式梦核', '2025-07-01', '2025-07-31', 2],
  ['douyin', 'DeepSeek 微信智能机器人 Python 编程', '2025-03-01', '2025-03-31', 1],
  ['weibo', '微博智搜接入 DeepSeek 灰度测试', '2025-02-01', '2025-02-28', 1],
  ['bilibili', 'Python 3.14 发布 新特性', '2025-10-01', '2025-10-31', 1],
  ['zhihu', 'Deepseek 稀疏注意力 DSA 落地 生产模型', '2026-09-01', '2026-09-30', 1],
  ['wechat', 'DeepSeek 官方信息发布及服务渠道', '2025-02-01', '2025-02-28', 2],
  ['v2ex', 'Python 3.14 发布 2025 V2EX', '2025-10-01', '2025-10-31', 1],
  ['juejin', 'DeepSeek V3.2 发布 2025 掘金', '2025-12-01', '2025-12-31', 1],
];
const root = fileURLToPath(new URL('../', import.meta.url));
const [mode, target] = process.argv.slice(2);
const load = path => JSON.parse(readFileSync(path, 'utf8'));
const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', 'utf8');

function run(args) {
  const env = { ...process.env };
  for (const key of ['BRAVE_SEARCH_API_KEY', 'DOUYIN_ACCESS_TOKEN', 'DOUYIN_DEVICE_ID',
    'LAST30DAYS4CN_HOST_SEARCH_COMMAND', 'LAST30DAYS4CN_HOST_SEARCH_ARGS']) delete env[key];
  const child = spawnSync(process.execPath, ['bin/research.mjs', ...args, '--format', 'json'],
    { cwd: root, encoding: 'utf8', timeout: 15000, env });
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

function runCases(directory, replay) {
  mkdirSync(directory, { recursive: true });
  for (const [platform, topic, from, to, budget] of cases) {
    const path = suffix => join(directory, platform + '.' + suffix + '.json');
    const shared = ['--topic', topic, '--source', platform, '--from', from, '--to', to,
      '--as-of', '2026-11-30', '--shard-days', '40', '--budget', String(budget), '--state', path('state')];
    if (mode === 'plan' || replay) {
      const initial = run([...shared, '--host-plan', path('plan')]);
      assert.equal(initial.coverage.platforms[platform].pendingQueries, budget);
      if (!replay) continue;
      const pending = load(path('plan')).tasks;
      assert.deepEqual(pending.map(task => task.searchQuery), replay[platform].searches);
      write(path('responses'), replay[platform].responses);
    }
    const report = run([...shared, '--resume', '--host-results', path('responses')]);
    const coverage = report.coverage.platforms[platform];
    assert.equal(coverage.pendingQueries, 0);
    assert.equal(report.coverage.imported, 0);
    assert.ok(report.evidence.every(item => item.platform === platform));
    if (replay) {
      assert.equal(coverage.status, replay[platform].status);
      assert.deepEqual(report.evidence.filter(item => item.status === 'in_window').map(item => item.publishedDay),
        replay[platform].publishedDays);
    }
    write(path('report'), report);
    console.log(platform, coverage.status, coverage.attemptedQueries, coverage.datedInWindow,
      report.evidence.map(item => item.url).join(' '));
  }
}

if (mode === 'replay') {
  const directory = mkdtempSync(join(tmpdir(), 'cn-research-replay-'));
  try {
    runCases(directory, load(join(root, 'examples', 'platform-observations.json')).platforms);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
} else if (['plan', 'accept'].includes(mode) && target) {
  runCases(resolve(target));
} else {
  throw new Error('用法 node examples/smoke-live.mjs plan|accept <目录> 或 node examples/smoke-live.mjs replay');
}
