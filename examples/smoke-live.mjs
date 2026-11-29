import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const original = 'https://www.gov.cn/zhengce/content/202508/content_7037861.htm';
const note = 'https://www.xiaohongshu.com/explore/686e83e3000000002201ee27';
const video = 'https://www.douyin.com/video/7710368528460729650';

function run(args) {
  const child = spawnSync(process.execPath, ['bin/research.mjs', ...args,
    '--source', 'none', '--timeout-ms', '12000', '--format', 'json'],
  { cwd: root, encoding: 'utf8', timeout: 30000 });
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

const report = run(['--prompt', '查询2025年8月26日的人工智能政策', '--url', original]);
console.log(report.coverage.tasks.map(task => [task.url, task.status, task.resultCount].join(' ')).join('\n'));
assert.equal(report.lang, 'zh');
assert.equal(report.timezone, 'Asia/Shanghai');
assert.ok(report.evidence.some(row => row.url === original && row.publishedDay === '2025-08-26' && row.status === 'in_window'));

const directory = mkdtempSync(join(tmpdir(), 'cn-research-public-'));
try {
  const index = join(directory, 'public-index.json');
  writeFileSync(index, JSON.stringify([{
    source: 'public-index', url: note, title: '千禧年是在我离开家的那天结束的',
    basis: '《Reassembling and Reimagining a Lost Future》公开论文参考文献',
    basisUrl: 'https://jps.library.utoronto.ca/index.php/materialmerge/article/download/47454/34947',
  }]), 'utf8');
  const social = run(['--topic', '中文平台公开来源访问验证', '--all-time', '--url', note, '--url', video, '--import', index]);
  console.log(social.coverage.tasks.map(task => [task.url, task.status, task.resultCount].join(' ')).join('\n'));
  const xhs = social.evidence.find(row => row.url === note);
  assert.ok(xhs?.observations.some(row => row.source === 'public-index' && row.published === null));
  assert.ok(social.coverage.platforms.xiaohongshu.direct.length);
  assert.ok(social.coverage.platforms.douyin.direct.length);
  console.log('last30days4cn-skill 公开原始来源与索引导入通过，平台访问状态见上');
} finally {
  rmSync(directory, { recursive: true, force: true });
}
