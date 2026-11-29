import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const child = spawnSync(process.execPath, ['bin/research.mjs', '--prompt', '查询2024年2月29日的国产相机',
  '--source', 'none', '--import', 'examples/public-fixture.json', '--format', 'json'],
{ cwd: root, encoding: 'utf8', timeout: 15000 });
assert.equal(child.status, 0, child.stderr);
const report = JSON.parse(child.stdout);
assert.equal(report.skill, 'last30days4cn-skill');
assert.equal(report.lang, 'zh');
assert.equal(report.timezone, 'Asia/Shanghai');
assert.deepEqual(report.queries, ['国产相机', '国产相机 实测 亲测', '国产相机 使用体验 评测']);
assert.equal(report.coverage.spent, 0);
assert.deepEqual(report.evidence.map(item => item.status), ['in_window', 'unknown']);
console.log('last30days4cn-skill 离线样例通过');
