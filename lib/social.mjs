import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { publicationDay, slices } from './dates.mjs';
import { plain, platformOf, platforms, safeUrl, SourceError } from './sources.mjs';

export const platformNames = Object.keys(platforms);
export const defaultPlatformNames = ['xiaohongshu', 'douyin', 'weibo', 'bilibili', 'zhihu', 'wechat'];

const routes = {
  xiaohongshu: /^\/(?:explore|discovery\/item)\/([a-f0-9]{24})\/?$/i,
  douyin: /^\/(video|note)\/(\d+)\/?$/,
  weibo: /^\/(?:2\/)?(?:detail|status)\/(\d+)\/?$|^\/(\d+)\/([a-zA-Z0-9]+)\/?$/,
  bilibili: /^\/(video\/(BV[a-zA-Z0-9]+|av\d+)|opus\/\d+|read\/cv\d+)\/?$/,
  zhihu: /^\/(p\/\d+|question\/\d+(?:\/answer\/\d+)?)\/?$/,
  wechat: /^\/s(?:\/([\w-]+))?\/?$/,
  v2ex: /^\/t\/(\d+)\/?$/,
  juejin: /^\/post\/(\d+)\/?$/,
};

const sites = {
  xiaohongshu: ['www.xiaohongshu.com/explore', 'www.xiaohongshu.com/discovery/item'],
  douyin: ['www.douyin.com/video', 'www.douyin.com/note'],
  weibo: ['weibo.com', 'm.weibo.cn'],
  bilibili: ['bilibili.com'],
  zhihu: ['zhuanlan.zhihu.com/p', 'www.zhihu.com/question'],
  wechat: ['mp.weixin.qq.com/s'],
  v2ex: ['v2ex.com/t'],
  juejin: ['juejin.cn/post'],
};

export function socialIdentity(url, expected = platformOf(url)) {
  const platform = platformOf(url);
  if (!platform || platform !== expected) return null;
  if (platform === 'weibo' && /^\/ttarticle\/(?:p|x\/m)\/show\/?$/.test(url.pathname)) {
    const id = url.searchParams.get('id');
    return /^\d+$/.test(id ?? '') ? platform + ':article:' + id : null;
  }
  const match = routes[platform].exec(url.pathname);
  if (!match) return null;
  if (platform === 'xiaohongshu') return platform + ':' + match[1].toLowerCase();
  if (platform === 'wechat' && !match[1]) {
    const pieces = ['__biz', 'mid', 'idx'].map(key => url.searchParams.get(key));
    return pieces.every(Boolean) ? platform + ':' + JSON.stringify(pieces) : null;
  }
  return platform + ':' + match.slice(1).filter(Boolean).join('/');
}

export function platformBudgets(sources, budget) {
  const base = Math.floor(budget / sources.length);
  const remainder = budget % sources.length;
  return Object.fromEntries(sources.map((platform, index) => [platform, base + Number(index < remainder)]));
}

export function* platformSlots(config, platform) {
  for (const { from, to } of slices(config.window, config.shardDays)) {
    for (const [index, query] of config.queries.entries()) {
      const site = sites[platform][index % sites[platform].length];
      const links = ['xiaohongshu', 'wechat'].includes(platform) && index === 1;
      yield { platform, query, from, to, site, ...(links ? { referenceTopic: config.topic } : {}) };
    }
  }
}

export const taskId = task => createHash('sha256').update(JSON.stringify(task)).digest('hex');
export const hostStatuses = new Set(['ok', 'access_denied', 'rate_limited', 'timeout', 'network_error',
  'provider_error', 'host_unavailable', 'robots_excluded', 'login_required', 'captcha_required', 'rate_limit_not_attempted']);
const verificationStatuses = new Set(['not_checked', 'no_publication_date', 'robots_excluded', 'access_denied',
  'login_required', 'captcha_required', 'network_error']);

export function hostRequest(task) {
  const linkPath = task.platform === 'wechat' ? 'mp.weixin.qq.com/s/' : 'xiaohongshu.com/explore/';
  return {
    id: taskId(task), platform: task.platform, label: platforms[task.platform][1],
    query: task.query, mode: task.referenceTopic ? 'find_public_original_links' : 'platform_index',
    searchQuery: task.referenceTopic ? task.referenceTopic + ' "' + linkPath + '"' : task.query + ' site:' + task.site,
    domains: task.referenceTopic ? [] : task.platform === 'weibo' ? ['weibo.com', 'weibo.cn'] : [platforms[task.platform][0]],
    from: task.from, to: task.to, limit: 12,
  };
}

function originalPublication(row, url) {
  const date = row.publication;
  const original = safeUrl(date?.url);
  if (!original || socialIdentity(original) !== socialIdentity(url) || !date.text || !date.value) return {};
  const text = plain(date.text, 100);
  // The caller supplies the visible publication label/date on that content page.
  // A date in the article body, an edit date, or an index freshness label is insufficient.
  if (/修改|编辑于|更新|索引|抓取|crawled|updated|modified/i.test(text)) return {};
  const long = text.match(/^(?:(?:发布(?:时间|于|日期)?|发表于|发表时间|首发于|Published(?: on)?)[:：\s]*)?(\d{4})[-年/.](\d{1,2})[-月/.](\d{1,2})(?:日)?(?=[T\s]|$|\d{1,2}:)/i);
  const short = platformOf(url) === 'weibo' ? /^(\d{2})-(\d{2})-(\d{2}) \d{2}:\d{2} 发布于/.exec(text) : null;
  const named = platformOf(url) === 'v2ex'
    ? /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/.exec(text) : null;
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const match = long ?? (short && [short[0], '20' + short[1], short[2], short[3]]) ??
    (named && [named[0], named[3], String(months.indexOf(named[1]) + 1), named[2]]);
  if (!match) return {};
  const day = match[1] + '-' + match[2].padStart(2, '0') + '-' + match[3].padStart(2, '0');
  if (!publicationDay(date.value, 'UTC') || date.value.slice(0, 10) !== day) return {};
  return { published: date.value, dateSource: 'host.original_publication',
    publicationText: text, publicationUrl: original.href };
}

export function readHostResponse(raw, task) {
  if (!raw || raw.id !== taskId(task) || !hostStatuses.has(raw.status) ||
      (raw.status === 'ok' && (!Array.isArray(raw.results) || raw.results.length > 12)) ||
      (raw.status !== 'ok' && raw.results !== undefined)) {
    throw new Error('Host response must match a planned task ID and its documented schema');
  }
  if (raw.status !== 'ok') {
    const retryAt = raw.status === 'rate_limited' ? Date.parse(raw.retryAfter ?? '') : null;
    return { status: raw.status, retryAt: raw.status === 'rate_limited'
      ? (Number.isFinite(retryAt) ? retryAt : Date.now() + 60_000) : null, rows: [] };
  }
  const rows = raw.results.flatMap(row => {
    const url = safeUrl(row?.url);
    if (!url || !socialIdentity(url, task.platform) || typeof row.title !== 'string' || !row.title.trim()) return [];
    const publication = originalPublication(row, url);
    const verification = publication.published ? 'publication_confirmed' :
      verificationStatuses.has(row.verification) ? row.verification : 'not_checked';
    const basisUrl = task.referenceTopic ? safeUrl(row.basisUrl)?.href : undefined;
    if (task.referenceTopic && !basisUrl) return [];
    return [{ url: url.href, title: row.title, excerpt: row.excerpt, indexed: row.indexed,
      crawled: row.crawled, providerAge: row.providerAge, ...publication, verification,
      ...(basisUrl ? { basis: '公开索引找到的原链接出处', basisUrl } : {}) }];
  });
  return { status: 'ok', rows, capped: raw.capped === true,
    receivedCount: raw.results.length, rejectedCount: raw.results.length - rows.length };
}

export function bindHostResponses(ledger, raw) {
  if (!Array.isArray(raw)) throw new Error('Host responses must be a JSON array');
  const responses = new Map();
  for (const item of raw) {
    const id = item?.id;
    const entry = typeof id === 'string' && Object.hasOwn(ledger, id) ? ledger[id] : undefined;
    if (!entry || entry.status !== 'host_pending' || responses.has(id)) {
      throw new Error('Unknown, completed or repeated host task ID');
    }
    responses.set(id, readHostResponse(item, entry.task));
  }
  return responses;
}

// An explicitly configured local executable can expose the host's public search
// to a headless CLI. It receives one JSON request on stdin, with no shell.
export function commandHost(executable, args = []) {
  return (request, signal) => new Promise((resolve, reject) => {
    const env = { ...process.env };
    for (const key of ['BRAVE_SEARCH_API_KEY', 'DOUYIN_ACCESS_TOKEN', 'DOUYIN_DEVICE_ID']) delete env[key];
    const child = spawn(executable, args, { stdio: ['pipe', 'pipe', 'ignore'], shell: false,
      windowsHide: true, signal, env });
    const chunks = [];
    let size = 0;
    child.stdin.on('error', () => {});
    child.on('error', error => reject(error.code === 'ENOENT' ? new SourceError('host_unavailable') : error));
    child.stdout.on('data', data => {
      size += data.length;
      if (size > 500_000) {
        child.kill();
        reject(new SourceError('response_too_large'));
      } else chunks.push(data);
    });
    child.on('close', code => {
      if (code !== 0) {
        reject(new SourceError('provider_error'));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new SourceError('invalid_response'));
      }
    });
    child.stdin.end(JSON.stringify(request) + '\n');
  });
}
