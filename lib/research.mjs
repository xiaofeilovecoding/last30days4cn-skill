import { createHash } from 'node:crypto';
import { dateString, dayNumber, publicationDay, slices, windowFor } from './dates.mjs';
import { plain, platformOf, platforms, readPublic, safeUrl, sourceDefinitions, SourceError } from './sources.mjs';
import { bindHostResponses, defaultPlatformNames, hostRequest, platformBudgets, platformNames, platformSlots,
  readHostResponse, socialIdentity, taskId } from './social.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const cnPlatforms = platformNames;
const aliases = new Map([...Object.entries(platforms).map(([key, [, label]]) => [label, key]),
  ['B站', 'bilibili'], ['b站', 'bilibili'], ['B 站', 'bilibili'], ['公众号', 'wechat']]);

export const variants = {
  global: { zone: 'UTC', label: 'lastanytime', sources: ['hacker-news', 'crossref', 'brave-web'] },
  china: { zone: 'Asia/Shanghai', label: 'last30days4cn-skill',
    sources: defaultPlatformNames },
};

function int(value, label, min, max) {
  const n = Number(value);
  if (!/^[0-9]+$/.test(String(value)) || !Number.isSafeInteger(n) || n < min || n > max) {
    throw new Error(label + ' must be an integer from ' + min + ' to ' + max);
  }
  return n;
}

export function secretValues(env) {
  return [env.BRAVE_SEARCH_API_KEY, env.DOUYIN_ACCESS_TOKEN, env.DOUYIN_DEVICE_ID].filter(Boolean);
}

function redact(value, secrets) {
  if (typeof value !== 'string') return value;
  return secrets.reduce((text, secret) => text.replaceAll(secret, '[redacted]'), value);
}

export function setup(options, variantName, env = process.env, now = new Date()) {
  const variant = variants[variantName];
  const topic = plain(options.topic, 300);
  if (!topic) throw new Error('A research topic is required');
  const lang = options.lang ?? (variantName === 'china' || /\p{Script=Han}/u.test(topic) ? 'zh' : 'en');
  if (!['en', 'zh'].includes(lang) || (variantName === 'china' && lang !== 'zh')) {
    throw new Error(variantName === 'china' ? '仅支持中文报告 (--lang zh)' : 'Supported report languages: en, zh');
  }
  const zone = options.zone ?? variant.zone;
  const secrets = secretValues(env);
  const queries = [...new Set([topic, ...(options.query ?? []).map(value => plain(value, 300))].filter(Boolean))];
  if (lang === 'zh' && queries.length === 1) {
    const suffixes = variantName === 'china' ? ['实测 亲测', '使用体验 评测'] : ['最新进展', '研究 评测'];
    queries.push(...suffixes.map(suffix => plain(topic + ' ' + suffix, 320)));
  }
  if (queries.length > 6 || queries.some(value => value !== redact(value, secrets))) {
    throw new Error('Supply at most six queries and keep credentials in environment variables');
  }
  const requestedSources = [...new Set((options.source ?? variant.sources).map(value => aliases.get(value) ?? value))];
  const sources = requestedSources.length === 1 && requestedSources[0] === 'none' ? [] : requestedSources;
  if (sources.some(source => (!Object.hasOwn(sourceDefinitions, source) && !cnPlatforms.includes(source)) || source === 'public-link')) {
    throw new Error('Unknown source. Use ' + [...cnPlatforms, 'crossref', 'brave-web', 'douyin-official', 'none'].join(', '));
  }
  const links = [...new Set((options.url ?? []).map(value => {
    if (value !== redact(value, secrets) || !safeUrl(value)) throw new Error('Use a public HTTPS URL without credentials');
    return safeUrl(value).href;
  }))];
  if (links.length > 30) throw new Error('Supply at most 30 direct URLs');
  const window = windowFor(options, zone, now);
  const shardDays = int(options.shardDays ?? 30, 'shard-days', 1, 3_652_059);
  const budget = int(options.budget ?? (variantName === 'china' ? 24 : 18), 'budget', 1, 1000);
  const jobs = int(options.jobs ?? 4, 'jobs', 1, 16);
  const timeout = int(options.timeout ?? 8000, 'timeout-ms', 1, 120000);
  const limit = int(options.limit ?? 35, 'limit', 1, 1000);
  return { variant: variantName, topic, lang, zone, window, queries, sources, links,
    shardDays, budget, jobs, timeout, limit };
}

function laneList(config, env, definitions) {
  const lanes = [];
  for (const source of config.sources) {
    if (source === 'brave-web' && config.variant === 'china') {
      lanes.push(...defaultPlatformNames.map(platform => ({ source, name: 'brave:' + platform, platform })));
    }
    lanes.push({ source, name: source });
  }
  return lanes.map(lane => {
    const definition = definitions[lane.source];
    return { ...lane, scope: definition.scope, once: definition.once ?? false,
      available: definition.enabled ? definition.enabled(env) : true };
  });
}

function* plan(config, lanes, mayQuery) {
  for (const url of config.links) {
    const host = new URL(url).hostname;
    yield { source: 'public-link', lane: 'links:' + host, group: 'link:' + host, url, cost: 2, from: null, to: null };
  }
  const active = lanes.filter(lane => lane.available);
  if (!active.length) return;
  let first = true;
  for (const shard of slices(config.window, config.shardDays)) {
    if (!active.some(lane => (!lane.once || first) && mayQuery(lane.source))) return;
    for (const query of config.queries) {
      for (const lane of active) {
        if ((lane.once && !first) || !mayQuery(lane.source)) continue;
        const range = lane.once ? config.window : shard;
        yield { source: lane.source, lane: lane.name, group: lane.source, platform: lane.platform,
          query, from: range.from, to: range.to, cost: 1 };
      }
    }
    if (active.every(lane => lane.once)) break;
    first = false;
  }
}

function clean(row, task, terms) {
  const url = safeUrl(row.url);
  const title = plain(redact(plain(row.title, 250), terms), 250);
  if (!url || url.href !== redact(url.href, terms) || !title) return null;
  url.searchParams.sort();
  const related = safeUrl(row.relatedUrl);
  related?.searchParams.sort();
  const publicationUrl = safeUrl(row.publicationUrl)?.href;
  const basisUrl = safeUrl(row.basisUrl)?.href;
  return { url: url.href, title, platform: platformOf(url), excerpt: plain(redact(plain(row.excerpt), terms)),
    published: redact(plain(row.published, 45), terms) || null, indexed: redact(plain(row.indexed, 45), terms) || null,
    crawled: redact(plain(row.crawled, 45), terms) || null, providerAge: redact(plain(row.providerAge, 45), terms) || null,
    dateSource: redact(plain(row.dateSource, 65), terms) || null,
    ...(row.publicationText ? { publicationText: plain(redact(row.publicationText, terms), 100) } : {}),
    ...(publicationUrl && publicationUrl === redact(publicationUrl, terms) ? { publicationUrl } : {}),
    ...(row.verification && task.source === 'host-web' ? { verification: row.verification } : {}),
    ...(basisUrl && basisUrl === redact(basisUrl, terms) && task.source === 'host-web'
      ? { basis: plain(redact(row.basis, terms), 200), basisUrl } : {}),
    relatedUrl: related && related.href === redact(related.href, terms) ? related.href : null,
    source: task.source, lane: task.lane, query: task.query ?? null };
}

export function normalizeImport(records, env = process.env) {
  if (!Array.isArray(records) || records.length > 1000) throw new Error('Expect an array of up to 1000 public evidence records');
  return records.map(row => {
    if (!row || !['authorized', 'public-index'].includes(row.source) || !row.basis ||
        (row.source === 'authorized' && row.public !== true)) {
      throw new Error('Each import needs a source, public provenance (basis), and public:true for authorized data');
    }
    const item = clean({ ...row, published: row.source === 'authorized' ? row.published : null,
      dateSource: row.source === 'authorized' ? 'authorized.supplied' : null },
    { source: row.source, lane: row.source }, secretValues(env));
    if (!item) throw new Error('Import item needs a title and a public HTTPS URL without credentials');
    const basis = plain(redact(plain(row.basis, 200), secretValues(env)), 200);
    const basisUrl = safeUrl(row.basisUrl)?.href ?? null;
    if (!basis || (row.basisUrl && (!basisUrl || basisUrl !== redact(basisUrl, secretValues(env))))) {
      throw new Error('Use a public provenance description and an optional public HTTPS provenance URL');
    }
    return { ...item, basis, basisUrl };
  });
}

export function signature(config) {
  const { budget, jobs, timeout, limit, ...inputs } = config;
  return digest(JSON.stringify(inputs));
}

const taskKey = taskId;
const unattemptedStatuses = new Set(['host_pending', 'host_unavailable', 'rate_limit_not_attempted']);
const retryUnsent = new Set(['host_unavailable', 'rate_limit_not_attempted']);

function failure(error, signal) {
  if (error instanceof SourceError) return { status: error.code, retryAt: error.retryAt };
  if (signal.aborted) return { status: signal.reason?.name === 'TimeoutError' ? 'timeout' : 'aborted' };
  return { status: 'network_error' };
}

async function collectProviders(config, {
  env = process.env, definitions = sourceDefinitions, ledger = {}, save = async () => {},
  fetcher = fetch, publicReader = readPublic, signal: cancel,
} = {}) {
  const lanes = laneList(config, env, definitions);
  const paused = new Set(Object.values(ledger).filter(entry =>
    entry.status === 'rate_limited' && entry.retryAt > Date.now()).map(entry => entry.task.group));
  const blocked = new Set();
  const retryable = new Set(['timeout', 'aborted', 'network_error', 'rate_limited', 'invalid_response',
    'provider_error', 'access_denied', 'http_500', 'http_502', 'http_503', 'http_504']);
  const prior = new Set(Object.keys(ledger));
  const retries = [];
  const iterator = plan(config, lanes, group => !paused.has(group) && !blocked.has(group));
  const deferred = [];
  let exhausted = false;
  let spent = 0;
  let calls = 0;
  let budgetStopped = false;
  let saves = Promise.resolve();
  const secrets = secretValues(env);
  const blockedTask = task => blocked.has(task.group) || paused.has(task.group);

  function nextBatch() {
    const batch = [];
    const groups = new Set();
    const add = task => {
      if (blockedTask(task)) return true;
      if (groups.has(task.group) || batch.length === config.jobs) return false;
      if (spent + task.cost > config.budget) {
        budgetStopped = true;
        return true;
      }
      batch.push(task);
      groups.add(task.group);
      spent += task.cost;
      return true;
    };
    for (let i = 0; i < deferred.length;) {
      if (add(deferred[i])) deferred.splice(i, 1);
      else i++;
    }
    // Once a group is represented, the next job for that group waits for its
    // response so a rate limit can stop further requests to the provider.
    const lookahead = config.jobs * 5 + config.sources.length * 7;
    for (let n = 0; n < lookahead && batch.length < config.jobs && deferred.length < lookahead; n++) {
      const item = iterator.next();
      if (item.done) {
        exhausted = true;
        break;
      }
      const key = taskKey(item.value);
      if (prior.has(key)) {
        if (retryable.has(ledger[key].status)) retries.push(item.value);
      } else if (!add(item.value)) {
        deferred.push(item.value);
      }
    }
    if (exhausted && !deferred.length && !batch.length) {
      for (let i = 0; i < retries.length;) {
        if (add(retries[i])) retries.splice(i, 1);
        else i++;
      }
    }
    return batch;
  }

  while ((!exhausted || deferred.length || retries.length) && !cancel?.aborted && spent < config.budget) {
    const batch = nextBatch();
    await Promise.all(batch.map(async task => {
      const timeout = AbortSignal.timeout(config.timeout);
      const signal = cancel ? AbortSignal.any([cancel, timeout]) : timeout;
      const key = taskKey(task);
      const context = { env, signal, lang: config.lang, publicReader, fetcher };
      calls++;
      try {
        const response = await definitions[task.source].run(task, context);
        const rows = response.rows.map(row => clean(row, task, secrets)).filter(Boolean);
        const queryTerms = terms(task.query ?? '');
        ledger[key] = { task, status: 'ok', capped: Boolean(response.capped),
          rows: task.source === 'crossref' && queryTerms.size
            ? rows.filter(row => common(terms(row.title), queryTerms)) : rows };
      } catch (error) {
        const result = failure(error, signal);
        if (['rate_limited', 'access_denied'].includes(result.status)) blocked.add(task.group);
        ledger[key] = { task, ...result, rows: [] };
      }
      saves = saves.then(() => save(ledger));
      await saves;
    }));
  }
  if (spent >= config.budget && !budgetStopped) {
    budgetStopped = [...deferred, ...retries].some(task => !blockedTask(task));
    for (const task of iterator) {
      if (!blockedTask(task) && (!prior.has(taskKey(task)) || retryable.has(ledger[taskKey(task)]?.status))) {
        budgetStopped = true;
        break;
      }
    }
  }
  return { lanes, ledger, spent, calls, budgetStopped,
    paused: [...new Set([...paused, ...blocked])].sort() };
}

function socialChannels(platform) {
  return [...(platform === 'douyin' ? ['douyin-official'] : []), 'brave-web', 'host-web'];
}

function socialLanes(selected, options, ledger) {
  const { env = process.env, definitions = sourceDefinitions, hostPlan, hostSearch } = options;
  return selected.flatMap(platform => socialChannels(platform).map(source => ({
    source, name: platform + ':' + source, platform,
    scope: source === 'host-web' ? 'host_search' : definitions[source].scope,
    available: source === 'host-web'
      ? Boolean(hostPlan || hostSearch || Object.values(ledger).some(entry => entry.task.platform === platform &&
        entry.task.source === 'host-web' && entry.status !== 'host_unavailable'))
      : definitions[source].enabled(env),
  })));
}

function socialTask(slot, source) {
  return { ...slot, source, lane: slot.platform + ':' + source, group: source, cost: 1 };
}

async function collectPlatforms(config, selected, budget, options) {
  const { env = process.env, definitions = sourceDefinitions, ledger, save = async () => {},
    fetcher = fetch, hostSearch, signal: cancel } = options;
  const lanes = socialLanes(selected, options, ledger);
  const allocations = platformBudgets(selected, budget);
  const reserved = Object.fromEntries(selected.map(platform => [platform, 0]));
  const blocked = new Set(Object.values(ledger).filter(entry =>
    entry.status === 'rate_limited' && entry.retryAt > Date.now()).map(entry => entry.task.group));
  const secrets = secretValues(env);
  const waiting = [];
  const running = new Set();
  let writes = Promise.resolve();
  let calls = 0;
  let budgetStopped = false;

  function persist(task, result) {
    const rows = result.rows.flatMap(row => {
      const url = safeUrl(row.url);
      if (!url || !socialIdentity(url, task.platform)) return [];
      const item = clean(row, task, secrets);
      return item ? [item] : [];
    });
    ledger[taskKey(task)] = { task, ...result, rows };
    writes = writes.then(() => save(ledger));
    return writes;
  }

  function startWaiting() {
    for (let i = 0; i < waiting.length && running.size < config.jobs;) {
      const work = waiting[i];
      if (running.has(work.task.group)) {
        i++;
        continue;
      }
      waiting.splice(i, 1);
      running.add(work.task.group);
      work.execute().then(work.resolve, work.reject).finally(() => {
        running.delete(work.task.group);
        startWaiting();
      });
    }
  }

  const queue = (task, execute) => new Promise((resolve, reject) => {
    waiting.push({ task, execute, resolve, reject });
    startWaiting();
  });

  const pending = Object.values(ledger).filter(entry => entry.status === 'host_pending');
  if (options.hostResponses !== undefined || pending.length) {
    if (options.hostResponses !== undefined) {
      const responses = bindHostResponses(ledger, options.hostResponses);
      for (const [id, result] of responses) {
        if (result.status === 'rate_limited' && result.retryAt) blocked.add('host-web');
        await persist(ledger[id].task, result);
        calls += Number(!unattemptedStatuses.has(result.status));
      }
    }
    return { lanes: socialLanes(selected, options, ledger), ledger, allocations, reserved, spent: 0, calls,
      budgetStopped, paused: [...blocked].sort(), held: true };
  }

  async function run(task, platform) {
    return queue(task, async () => {
      if (cancel?.aborted || blocked.has(task.group)) return null;
      reserved[platform]++;
      if (task.source === 'host-web' && !hostSearch) {
        await persist(task, { status: 'host_pending', rows: [] });
        return ledger[taskKey(task)];
      }
      calls++;
      const timeout = AbortSignal.timeout(config.timeout);
      const signal = cancel ? AbortSignal.any([cancel, timeout]) : timeout;
      let result;
      try {
        if (task.source === 'host-web') {
          const raw = await hostSearch(hostRequest(task), signal);
          try {
            result = readHostResponse(raw, task);
          } catch {
            throw new SourceError('invalid_response');
          }
        } else {
          const response = await definitions[task.source].run(task, { env, signal, lang: config.lang, fetcher });
          result = { status: 'ok', rows: response.rows, capped: Boolean(response.capped) };
        }
      } catch (error) {
        result = { ...failure(error, signal), rows: [] };
      }
      if (result.status === 'rate_limited' ||
          (result.status === 'access_denied' && task.source !== 'host-web')) blocked.add(task.group);
      if (result.status === 'rate_limited' && !result.retryAt) result.retryAt = Date.now() + 60_000;
      await persist(task, result);
      return ledger[taskKey(task)];
    });
  }

  const completed = await Promise.allSettled(selected.map(async platform => {
    const sources = lanes.filter(lane => lane.platform === platform && lane.available &&
      (lane.source !== 'host-web' || options.hostPlan || hostSearch)).map(lane => lane.source);
    if (!sources.length) return;
    for (const slot of platformSlots(config, platform)) {
      if (cancel?.aborted || sources.every(source => blocked.has(source))) break;
      const slotSources = slot.referenceTopic && (options.hostPlan || hostSearch) ? ['host-web'] : sources;
      const tasks = slotSources.map(source => socialTask(slot, source));
      const dated = entry => entry?.rows.some(row => publicationDay(row.published, config.zone));
      if (tasks.some(task => dated(ledger[taskKey(task)]))) continue;
      for (const task of tasks) {
        const prior = ledger[taskKey(task)];
        if ((prior && !retryUnsent.has(prior.status)) || blocked.has(task.group)) continue;
        if (reserved[platform] >= allocations[platform]) {
          budgetStopped = true;
          return;
        }
        const result = await run(task, platform);
        if (result && (task.source === 'host-web' || dated(result))) break;
      }
    }
  }));
  const error = completed.find(result => result.status === 'rejected');
  if (error) throw error.reason;

  return { lanes, ledger, allocations, reserved, calls, budgetStopped,
    spent: Object.values(reserved).reduce((total, value) => total + value, 0), paused: [...blocked].sort() };
}

export async function collect(config, options = {}) {
  const ledger = options.ledger ?? {};
  const selected = config.sources.filter(source => cnPlatforms.includes(source));
  if (!selected.length) {
    if (options.hostResponses !== undefined) bindHostResponses({}, options.hostResponses);
    return collectProviders(config, { ...options, ledger });
  }
  const supplements = config.sources.filter(source => !cnPlatforms.includes(source));
  // Explicit links and auxiliary sources receive their own allocation after
  // reserving the first discovery request for each selected platform.
  const extraBudget = Math.min(config.links.length * 2 + supplements.length, Math.max(0, config.budget - selected.length));
  const social = await collectPlatforms(config, selected, config.budget - extraBudget, { ...options, ledger });
  if (social.held || !extraBudget) {
    if (!social.held && (config.links.length || supplements.length)) social.budgetStopped = true;
    return social;
  }
  const extra = await collectProviders({ ...config, sources: supplements, budget: extraBudget }, { ...options, ledger });
  return { ...social, lanes: [...social.lanes, ...extra.lanes], calls: social.calls + extra.calls,
    spent: social.spent + extra.spent, budgetStopped: social.budgetStopped || extra.budgetStopped,
    paused: [...new Set([...social.paused, ...extra.paused])].sort() };
}

function spans(entries, window, completion) {
  if (!window.from) return { searched: entries.length > 0, exhausted: false };
  const start = dayNumber(window.from);
  const end = dayNumber(window.to);
  const sorted = entries.map(entry => [dayNumber(entry.task.from), dayNumber(entry.task.to)])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const ranges = [];
  for (const current of sorted) {
    const previous = ranges.at(-1);
    if (previous && previous[1] + 1 >= current[0]) previous[1] = Math.max(previous[1], current[1]);
    else ranges.push(current);
  }
  const gaps = [];
  let left = start;
  for (const [first, last] of ranges) {
    if (first > left) gaps.push([left, first - 1]);
    left = last + 1;
  }
  if (left <= end) gaps.push([left, end]);
  const render = items => items.map(([from, to]) => ({ from: dateString(from), to: dateString(to) }));
  return { sampled: render(ranges), uncovered: render(gaps), scope: completion };
}

function terms(text) {
  const parts = text.normalize('NFKC').toLowerCase().match(/\p{Script=Han}+|[\p{L}\d]+/gu) ?? [];
  return new Set(parts.flatMap(part => {
    if (!/\p{Script=Han}/u.test(part)) return part.length >= 2 ? [part] : [];
    const chars = [...part];
    return chars.length === 1 ? chars : chars.slice(1).map((char, index) => chars[index] + char);
  }));
}

const common = (a, b) => [...a].filter(term => b.has(term)).length;
const normalizedTitle = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const statusOrder = { in_window: 0, dated: 0, unknown: 1, outside: 2, conflicting: 3 };
const rankSource = { 'public-link': 0, 'douyin-official': 1, crossref: 2, 'hacker-news': 2,
  'host-web': 2, authorized: 3, 'brave-web': 4, 'public-index': 5 };

function evidenceRows(items, config, limit) {
  const grouped = new Map();
  for (const item of items) {
    const identity = socialIdentity(new URL(item.url)) ?? item.url;
    if (!grouped.has(identity)) grouped.set(identity, []);
    grouped.get(identity).push(item);
  }
  const queryTerms = terms(config.topic);
  const results = [...grouped].map(([identity, observations]) => {
    const seen = new Map();
    for (const item of observations) seen.set(JSON.stringify(item), item);
    const ordered = [...seen.values()].sort((a, b) => rankSource[a.source] - rankSource[b.source] ||
      cmp(a.title, b.title) || cmp(JSON.stringify(a), JSON.stringify(b)));
    const days = [...new Set(ordered.map(item => publicationDay(item.published, config.zone)).filter(Boolean))].sort();
    const day = days.length === 1 ? days[0] : null;
    const status = days.length > 1 ? 'conflicting' : !day ? 'unknown' : !config.window.from ? 'dated' :
      day >= config.window.from && day <= config.window.to ? 'in_window' : 'outside';
    const title = ordered[0].title;
    const excerpt = ordered.find(item => item.excerpt)?.excerpt ?? '';
    const platform = ordered[0].platform;
    return { id: 'E-' + digest(identity).slice(0, 16), url: ordered[0].url, title, excerpt, platform,
      publishedDay: day, publicationDays: days, status, observations: ordered,
      score: common(terms(title), queryTerms) * 3 + common(terms(excerpt), queryTerms),
      relatedEvidence: [] };
  });
  results.sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || b.score - a.score ||
    cmp(b.publishedDay ?? '', a.publishedDay ?? '') || cmp(a.url, b.url));
  const kept = results.slice(0, limit);
  for (const item of kept) {
    const aTitle = terms(item.title);
    for (const other of kept) {
      if (item === other || item.status === 'outside' || other.status === 'outside') continue;
      const publisher = url => new URL(url).hostname.replace(/^www\./, '');
      if (publisher(item.url) === publisher(other.url) ||
          item.observations.some(row => row.relatedUrl === other.url) ||
          other.observations.some(row => row.relatedUrl === item.url) ||
          normalizedTitle(item.title) === normalizedTitle(other.title)) continue;
      const bTitle = terms(other.title);
      if (common(aTitle, bTitle) >= Math.max(3, Math.ceil(Math.min(aTitle.size, bTitle.size) * 0.6))) {
        item.relatedEvidence.push(other.id);
      }
    }
  }
  return { items: kept, total: results.length, byPlatform: Object.fromEntries(cnPlatforms.map(platform => {
    const own = results.filter(item => item.platform === platform);
    return [platform, { unique: own.length, dated: own.filter(item => ['dated', 'in_window'].includes(item.status)).length }];
  })) };
}

function platformReport(platform, config, collection, entries, laneCoverage, evidence) {
  const selected = config.sources.includes(platform);
  const lanes = laneCoverage.filter(lane => lane.platform === platform);
  const search = entries.filter(entry => entry.task.platform === platform);
  const successful = search.filter(entry => entry.status === 'ok');
  const zero = successful.filter(entry => !entry.rows.length).length;
  const pending = search.filter(entry => entry.status === 'host_pending').length;
  const failures = [...new Set(search.filter(entry => !['ok', 'host_pending'].includes(entry.status))
    .map(entry => entry.status))].sort();
  const attempted = search.filter(entry => !unattemptedStatuses.has(entry.status)).length;
  const budget = collection.allocations?.[platform] ?? 0;
  const status = !selected ? 'not_selected' : successful.some(entry => entry.rows.length) ? 'results' :
    pending ? 'host_pending' : successful.length ? 'zero_results' :
      attempted ? 'failed' : failures.includes('rate_limit_not_attempted') ? 'not_run' :
        failures.includes('host_unavailable') || lanes.every(lane => !lane.available) ? 'unconfigured' :
        budget === 0 ? 'budget_exhausted' : 'not_run';
  return {
    status, selected, budget, reservedThisRun: collection.reserved?.[platform] ?? 0, totalReserved: search.length,
    attemptedQueries: attempted,
    successfulQueries: successful.length, zeroResultQueries: zero, pendingQueries: pending, failures,
    ...spans(successful.filter(entry => entry.task.source !== 'douyin-official'), config.window, 'discovery_query'),
    uniqueEvidence: evidence.byPlatform[platform].unique, datedInWindow: evidence.byPlatform[platform].dated,
    datedInWindowInReport: evidence.items.filter(item => item.platform === platform &&
      ['dated', 'in_window'].includes(item.status)).length,
    observationsInReport: evidence.items.filter(item => item.platform === platform).length,
    host: lanes.find(lane => lane.source === 'host-web') ?? null,
    index: lanes.find(lane => lane.source === 'brave-web') ?? null,
    official: lanes.find(lane => lane.source === 'douyin-official') ?? null,
    direct: entries.filter(entry => entry.task.url && platformOf(new URL(entry.task.url)) === platform)
      .map(entry => entry.status),
  };
}

export function reportFor(config, collection, imported = []) {
  const entries = Object.values(collection.ledger).sort((a, b) => cmp(taskKey(a.task), taskKey(b.task)));
  const successful = entries.filter(entry => entry.status === 'ok');
  const laneCoverage = collection.lanes.map(lane => {
    const own = entries.filter(entry => entry.task.lane === lane.name);
    const ok = own.filter(entry => entry.status === 'ok');
    return { lane: lane.name, source: lane.source, scope: lane.scope, available: lane.available,
      ...(lane.platform ? { platform: lane.platform } : {}),
      successfulQueries: ok.length, cappedQueries: ok.filter(entry => entry.capped).length,
      errors: [...new Set(own.filter(entry => !['ok', 'host_pending'].includes(entry.status)).map(entry => entry.status))].sort(),
      ...spans(lane.once ? [] : ok, config.window, lane.scope) };
  });
  const publicationEntries = successful.filter(entry =>
    collection.lanes.some(lane => lane.name === entry.task.lane && lane.scope === 'publication_window'));
  const evidence = evidenceRows([...successful.flatMap(entry => entry.rows), ...imported], config, config.limit);
  const platformCoverage = config.variant === 'china' ? Object.fromEntries(cnPlatforms.map(platform => [
    platform, platformReport(platform, config, collection, entries, laneCoverage, evidence),
  ])) : {};
  return { schema: 1, skill: variants[config.variant].label, topic: config.topic, lang: config.lang,
    timezone: config.zone, window: config.window, queries: config.queries,
    coverage: { publication: spans(publicationEntries, config.window, 'successful_source_queries'),
      lanes: laneCoverage, platforms: platformCoverage, spent: collection.spent, budget: config.budget,
      totalReserved: entries.reduce((sum, entry) => sum + entry.task.cost, 0),
      attemptedThisRun: collection.calls, budgetStopped: collection.budgetStopped, pausedSources: collection.paused,
      tasks: entries.map(({ task, status, rows, capped, retryAt, receivedCount, rejectedCount }) => ({
        ...task, id: taskKey(task), status, resultCount: rows.length, capped: capped ?? false, retryAt: retryAt ?? null,
        ...(receivedCount !== undefined ? { receivedCount, rejectedCount } : {}),
      })),
      unattemptedLinks: config.links.filter(url => !entries.some(entry => entry.task.url === url)),
      imported: imported.length },
    evidence: evidence.items, totalEvidence: evidence.total };
}
