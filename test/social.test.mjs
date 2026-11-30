import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { markDown } from '../lib/cli.mjs';
import { collect, reportFor, setup } from '../lib/research.mjs';
import { defaultPlatformNames, hostRequest, platformNames } from '../lib/social.mjs';

const now = new Date('2024-03-01T02:30:00Z');
const config = (options = {}) => setup({ topic: '国产相机', asOf: '2024-03-01', ...options }, 'china', {}, now);
const origins = {
  xiaohongshu: 'https://www.xiaohongshu.com/explore/686e83e3000000002201ee27',
  douyin: 'https://www.douyin.com/video/12345678901234',
  weibo: 'https://weibo.com/2/detail/1234567890123',
  bilibili: 'https://www.bilibili.com/video/BV1vtxYzYE8f/',
  zhihu: 'https://zhuanlan.zhihu.com/p/12345',
  wechat: 'https://mp.weixin.qq.com/s/fixture',
  v2ex: 'https://www.v2ex.com/t/12345',
  juejin: 'https://juejin.cn/post/12345',
};
const root = fileURLToPath(new URL('../', import.meta.url));
const fixtureHost = request => ({ id: request.id, status: 'ok', results: [{
  url: origins[request.platform], title: '合成样例 国产相机评测', crawled: '2024-03-02T00:00:00Z',
  ...(request.mode === 'find_public_original_links' ? { basisUrl: 'https://example.org/fixture-index' } : {}),
  publication: { url: origins[request.platform], text: '发布于 2024-02-29 19:00', value: '2024-02-29' },
}] });

test('keyless default searches all six as peers and distributes expansion budget evenly', async () => {
  const options = config();
  const calls = [];
  const result = await collect(options, { env: {}, hostSearch: async request => {
    calls.push(request);
    return fixtureHost(request);
  } });
  assert.deepEqual(calls.slice(0, 6).map(item => item.platform), defaultPlatformNames);
  assert.ok(calls.slice(0, 6).every(item => item.query === '国产相机' && item.searchQuery.includes('site:')));
  assert.equal(calls.length, 18);
  assert.equal(result.calls, calls.length);
  assert.ok(Object.values(result.allocations).every(budget => budget === 4));
  const report = reportFor(options, result);
  assert.equal(report.evidence.length, 6);
  for (const data of Object.values(report.coverage.platforms).filter(platform => platform.selected)) {
    assert.equal(data.status, 'results');
    assert.equal(data.attemptedQueries, 3);
    assert.equal(data.uniqueEvidence, 1);
    assert.equal(data.datedInWindow, 1);
    assert.deepEqual(data.sampled, [{ from: '2024-02-01', to: '2024-03-01' }]);
  }
});

test('each platform can independently search and its peers remain unselected', async () => {
  for (const platform of platformNames) {
    const options = config({ source: [platform === 'weibo' ? '微博' : platform], budget: '1' });
    const requests = [];
    const result = await collect(options, { env: {}, hostSearch: async request => {
      requests.push(request);
      return fixtureHost(request);
    } });
    assert.deepEqual(requests.map(request => request.platform), [platform]);
    const report = reportFor(options, result);
    assert.deepEqual(report.evidence.map(item => item.url), [origins[platform]]);
    assert.equal(report.coverage.platforms[platform].status, 'results');
    assert.ok(Object.entries(report.coverage.platforms).every(([name, data]) => name === platform || data.status === 'not_selected'));
  }
});

test('budget differences are at most one, and every platform receives a first-slot query', async () => {
  const options = config({ budget: '7', days: '100', shardDays: '30' });
  const attempts = [];
  const result = await collect(options, { env: {}, hostSearch: async request => {
    attempts.push(request);
    return { id: request.id, status: 'ok', results: [] };
  } });
  assert.equal(attempts.length, 7);
  assert.deepEqual(attempts.slice(0, 6).map(request => request.platform), defaultPlatformNames);
  assert.deepEqual(Object.values(result.allocations), [2, 1, 1, 1, 1, 1]);
  const report = reportFor(options, result);
  assert.equal(report.coverage.platforms.weibo.zeroResultQueries, 1);
  assert.deepEqual(report.coverage.platforms.weibo.uncovered, [{ from: '2023-11-23', to: '2024-01-31' }]);
});

test('official and public index fall back to the host on limits, empty or undated results', async () => {
  const env = { BRAVE_SEARCH_API_KEY: 'fixture-index-value', DOUYIN_ACCESS_TOKEN: 'fixture-official-value',
    DOUYIN_DEVICE_ID: '3141592653589793238' };
  const options = config({ budget: '6', source: ['douyin', 'weibo'] });
  const result = await collect(options, { env,
    fetcher: async url => {
      if (url.hostname === 'open.douyin.com') return new Response('limit', {
        status: 429, headers: { 'Retry-After': '120' },
      });
      const weibo = url.searchParams.get('q').includes('site:weibo.com');
      const results = weibo ? [{ url: 'https://m.weibo.cn/detail/1234567890123?utm_source=demo',
        title: '国产相机评测 微博移动版', page_age: '2024-02-28' }] : [];
      return Response.json({ web: { results } });
    },
    hostSearch: async request => fixtureHost(request),
  });
  const report = reportFor(options, result);
  const dy = report.coverage.platforms.douyin;
  const wb = report.coverage.platforms.weibo;
  assert.deepEqual(dy.failures, ['rate_limited']);
  assert.equal(dy.zeroResultQueries, 1);
  assert.equal(dy.host.successfulQueries, 1);
  assert.equal(wb.host.successfulQueries, 1);
  assert.equal(wb.uniqueEvidence, 1);
  const merged = report.evidence.find(item => item.platform === 'weibo');
  assert.deepEqual(merged.observations.map(item => item.source), ['host-web', 'brave-web']);
  assert.equal(merged.publishedDay, '2024-02-29');
  assert.match(markDown(report), /已限流|被限流/);
});

test('search success with zero qualified posts differs from blocking, pending and unconfigured', async () => {
  const options = config({ budget: '3', source: ['weibo', 'wechat', 'xiaohongshu'] });
  const result = await collect(options, { env: {}, hostSearch: async request => {
    if (request.platform === 'weibo') return { id: request.id, status: 'robots_excluded' };
    if (request.platform === 'xiaohongshu') return { id: request.id, status: 'host_unavailable' };
    return { id: request.id, status: 'ok', results: [{ url: 'https://www.example.org/a', title: '合成站外结果' }] };
  } });
  const report = reportFor(options, result);
  assert.equal(report.coverage.platforms.weibo.status, 'failed');
  assert.equal(report.coverage.platforms.wechat.status, 'zero_results');
  assert.equal(report.coverage.platforms.xiaohongshu.status, 'unconfigured');
  assert.equal(report.coverage.tasks.find(task => task.platform === 'wechat').rejectedCount, 1);
  const pending = reportFor(options, await collect(options, { env: {}, hostPlan: true }));
  assert.equal(pending.coverage.platforms.weibo.status, 'host_pending');
  assert.equal(pending.coverage.platforms.weibo.attemptedQueries, 0);
  assert.deepEqual(pending.coverage.platforms.weibo.sampled, []);
  assert.equal(pending.coverage.platforms.douyin.status, 'not_selected');
});

test('host replies require a matching task and only original publication fields date the evidence', async () => {
  const options = config({ budget: '1', source: ['xiaohongshu'], from: '2024-02-29', to: '2024-02-29' });
  const initial = await collect(options, { env: {}, hostPlan: true });
  const entry = Object.values(initial.ledger)[0];
  const { id } = hostRequest(entry.task);
  const origin = origins.xiaohongshu;
  const alias = origin.replace('/explore/', '/discovery/item/');
  const raw = { id, status: 'ok', results: [
    { url: origin, title: '合成样例一', indexed: '2024-02-29',
      publication: { url: origin, text: '编辑于 2024-02-29 19:00', value: '2024-02-29' } },
    { url: alias, title: '合成样例一 的同条原文',
      publication: { url: origin, text: '发布于 2024年2月29日19:00', value: '2024-02-29' } },
    { url: origin.replace('2201ee27', '2201ee28'), title: '合成样例二',
      publication: { url: origin, text: '发布于 2024-02-29 19:00', value: '2024-02-29' } },
  ] };
  await assert.rejects(collect(options, { env: {}, ledger: initial.ledger, hostResponses: [{ ...raw, id: 'wrong' }] }), /task ID/);
  const completed = await collect(options, { env: {}, ledger: initial.ledger, hostResponses: [raw] });
  const report = reportFor(options, completed);
  assert.equal(report.evidence.length, 2);
  assert.equal(report.evidence[0].status, 'in_window');
  assert.equal(report.evidence[0].observations.length, 2);
  assert.equal(report.evidence[0].observations.filter(item => item.published).length, 1);
  assert.equal(report.evidence[1].status, 'unknown');
  await assert.rejects(collect(options, { env: {}, ledger: initial.ledger, hostResponses: [raw] }), /task ID/);
  await assert.rejects(collect(config({ source: ['none'] }), { env: {}, hostResponses: [raw] }), /task ID/);
});

test('a host quota response pauses that channel without claiming the other planned queries ran', async () => {
  const options = config({ source: ['weibo', 'wechat'], budget: '2' });
  const initial = await collect(options, { env: {}, hostPlan: true });
  const entries = Object.values(initial.ledger);
  const raw = entries.map(entry => ({ id: hostRequest(entry.task).id, status: entry.task.platform === 'weibo'
    ? 'rate_limited' : 'rate_limit_not_attempted' }));
  const complete = await collect(options, { env: {}, ledger: initial.ledger, hostResponses: raw });
  const report = reportFor(options, complete);
  assert.equal(report.coverage.platforms.weibo.attemptedQueries, 1);
  assert.equal(report.coverage.platforms.wechat.attemptedQueries, 0);
  assert.equal(report.coverage.platforms.wechat.status, 'not_run');
  assert.equal(report.coverage.totalReserved, 2);
  const resumed = await collect(options, { env: {}, ledger: complete.ledger, hostPlan: true });
  assert.equal(resumed.spent, 0);
  assert.deepEqual(resumed.paused, ['host-web']);
});

test('CLI stages and consumes the native host task response without an import', () => {
  const folder = mkdtempSync(join(tmpdir(), 'cn-host-cli-'));
  const state = join(folder, 'state.json');
  const plan = join(folder, 'plan.json');
  const responses = join(folder, 'responses.json');
  const run = (...extra) => spawnSync(process.execPath, ['bin/research.mjs', '--topic', '国产相机',
    '--as-of', '2024-03-01', '--source', 'B站', '--budget', '1', '--state', state, '--format', 'json', ...extra],
  { cwd: root, encoding: 'utf8', timeout: 15_000 });
  try {
    const discovery = run('--host-plan', plan);
    assert.equal(discovery.status, 0, discovery.stderr);
    assert.equal(JSON.parse(discovery.stdout).coverage.platforms.bilibili.status, 'host_pending');
    const saved = JSON.parse(readFileSync(plan, 'utf8'));
    assert.equal(saved.tasks.length, 1);
    assert.equal(saved.tasks[0].platform, 'bilibili');
    assert.equal(run('--resume', '--host-plan', plan).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(plan, 'utf8')), saved);
    writeFileSync(responses, JSON.stringify([fixtureHost(saved.tasks[0])]));
    const finalized = run('--resume', '--host-results', responses);
    assert.equal(finalized.status, 0, finalized.stderr);
    const report = JSON.parse(finalized.stdout);
    assert.equal(report.coverage.imported, 0);
    assert.equal(report.coverage.platforms.bilibili.status, 'results');
    assert.equal(report.evidence[0].observations[0].source, 'host-web');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('CLI calls a configured host executable over stdin without sending unrelated API keys', () => {
  const folder = mkdtempSync(join(tmpdir(), 'cn-host-executable-'));
  const script = join(folder, 'host.mjs');
  try {
    writeFileSync(script, `import { readFileSync } from 'node:fs';
const job = JSON.parse(readFileSync(0, 'utf8'));
if (process.env.BRAVE_SEARCH_API_KEY || process.env.DOUYIN_ACCESS_TOKEN || job.platform !== 'weibo') process.exit(10);
console.log(JSON.stringify({ id: job.id, status: 'ok', results: [{ title: '合成微博样例', url: '${origins.weibo}' }] }));
`);
    const execution = spawnSync(process.execPath, ['bin/research.mjs', '--topic', '国产相机', '--budget', '1',
      '--source', 'weibo', '--format', 'json'],
    { cwd: root, encoding: 'utf8', timeout: 15_000, env: {
      ...process.env, BRAVE_SEARCH_API_KEY: '', DOUYIN_ACCESS_TOKEN: 'fixture-credential',
      LAST30DAYS4CN_HOST_SEARCH_COMMAND: process.execPath, LAST30DAYS4CN_HOST_SEARCH_ARGS: JSON.stringify([script]),
    } });
    assert.equal(execution.status, 0, execution.stderr);
    assert.equal(JSON.parse(execution.stdout).coverage.platforms.weibo.status, 'results');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
