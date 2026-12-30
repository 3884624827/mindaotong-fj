import {
  decodeHtmlBuffer,
  detectAntiBotChallenge,
  extractAnnouncementLinks,
} from './parsers.mjs';

export const DEFAULT_PATROL_SOURCE_IDS = [
  'src-fjsrs-sy',
  'src-fjsrs-zpgs',
  'src-fjksbm',
  'src-gaoxiaojob',
  'src-fjgwy',
  'src-fj99-sy',
  'src-hxrc',
  'src-fzrsrc',
  'src-fzrsj',
  'src-xmrsj',
  'src-qzrsj',
  'src-xmu',
  'src-hqu',
  'src-fjnu',
  'src-fafu',
  'src-jmu',
  'src-mnnu',
  'src-fjut',
  'src-qztc',
  'src-xmut',
  'src-fjjxu',
  'src-fjbu',
  'src-fdzcxy',
  'src-fzfu',
  'src-yeu',
  'src-xit',
];

export const DEFAULT_PATROL_KEYWORDS = [
  '辅导员',
  '公务员',
  '考试录用',
  '事业单位',
  '公开招聘',
  '公告',
  '简章',
];

export function createDefaultPatrolState(now = Date.now()) {
  const intervalMinutes = 360;
  return {
    config: {
      enabled: true,
      intervalMinutes,
      sourceIds: [...DEFAULT_PATROL_SOURCE_IDS],
      keywords: [...DEFAULT_PATROL_KEYWORDS],
      lastRunAt: null,
      nextRunAt: new Date(now + intervalMinutes * 60_000).toISOString(),
    },
    inbox: [],
    logs: [],
    running: false,
  };
}

export function isSafeExternalHttpUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function inspectSingleSource(source, globalKeywords, fetchImpl = fetch) {
  if (!source?.url || !isSafeExternalHttpUrl(source.url)) {
    return {
      sourceId: source?.id || 'unknown',
      sourceName: source?.name || '未知来源',
      examTrack: source?.examTrack || '高校辅导员',
      city: source?.city || '省直/全省',
      status: 'error',
      links: [],
      message: '网址格式不合法',
    };
  }

  const kwSet = new Set([
    ...(Array.isArray(source.keywords) ? source.keywords : []),
    ...(Array.isArray(globalKeywords) ? globalKeywords : []),
  ]);
  const keywords = [...kwSet];

  try {
    const response = await fetchImpl(source.url, {
      method: 'GET',
      signal: AbortSignal.timeout(12000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    });
    const html = response.arrayBuffer
      ? decodeHtmlBuffer(
          await response.arrayBuffer(),
          response.headers?.get?.('content-type') || '',
        )
      : await response.text();
    if (detectAntiBotChallenge(response.status, html)) {
      return {
        sourceId: source.id,
        sourceName: source.name,
        examTrack: source.examTrack,
        city: source.city,
        status: 'blocked',
        links: [],
        message: `目标站返回限制或校验（HTTP ${response.status}），已跳过`,
      };
    }
    if (!response.ok) {
      return {
        sourceId: source.id,
        sourceName: source.name,
        examTrack: source.examTrack,
        city: source.city,
        status: 'error',
        links: [],
        message: `HTTP 状态码 ${response.status}`,
      };
    }

    const extracted = extractAnnouncementLinks(html, source.url, keywords, {
      mustMatchFujian: Boolean(source.mustMatchFujian),
    });
    return {
      sourceId: source.id,
      sourceName: source.name,
      examTrack: source.examTrack,
      city: source.city,
      status: extracted.links.length > 0 ? 'ok' : 'empty',
      links: extracted.links,
      message:
        extracted.links.length === 0
          ? '静态HTML未检出新链接（可能为JS动态渲染）'
          : undefined,
    };
  } catch (err) {
    const code = err?.cause?.code;
    return {
      sourceId: source.id,
      sourceName: source.name,
      examTrack: source.examTrack,
      city: source.city,
      status: 'error',
      links: [],
      message:
        err?.name === 'TimeoutError'
          ? '连接超时'
          : code
            ? `连接受限 (${code})`
            : '网络或证书受限',
    };
  }
}

export function processPatrolResults({
  store,
  sourceResults,
  trigger = 'manual',
  durationMs = 0,
  nowMs = Date.now(),
}) {
  const nowIso = new Date(nowMs).toISOString();
  const patrol = store.patrol || createDefaultPatrolState(nowMs);
  const existingNoticeUrls = new Set((store.notices || []).map((n) => n.sourceUrl));
  const existingInboxKeys = new Set(
    (patrol.inbox || []).map((item) => `${item.url}::${item.title}`),
  );

  const newInboxItems = [];
  const details = [];
  let blockedCount = 0;
  let errorCount = 0;

  for (const res of sourceResults) {
    if (res.status === 'blocked') blockedCount++;
    if (res.status === 'error') errorCount++;

    let newCountForSource = 0;
    for (const lk of res.links || []) {
      const key = `${lk.url}::${lk.title}`;
      if (existingInboxKeys.has(key) || existingNoticeUrls.has(lk.url)) {
        continue;
      }
      existingInboxKeys.add(key);
      newCountForSource++;
      newInboxItems.push({
        id: `pin-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        sourceId: res.sourceId,
        sourceName: res.sourceName,
        examTrack: res.examTrack,
        city: res.city,
        title: lk.title,
        url: lk.url,
        matchedKeywords: lk.matchedKeywords,
        discoveredAt: nowIso,
        status: 'pending',
      });
    }

    details.push({
      sourceId: res.sourceId,
      sourceName: res.sourceName,
      examTrack: res.examTrack,
      status: res.status,
      foundCount: (res.links || []).length,
      newCount: newCountForSource,
      message: res.message,
    });
  }

  const logEntry = {
    id: `plog-${nowMs}`,
    runAt: nowIso,
    trigger,
    checkedCount: sourceResults.length,
    newFoundCount: newInboxItems.length,
    blockedCount,
    errorCount,
    durationMs,
    details,
  };

  const intervalMs = Math.max(5, Number(patrol.config?.intervalMinutes || 360)) * 60_000;
  const nextPatrol = {
    config: {
      ...patrol.config,
      lastRunAt: nowIso,
      nextRunAt: patrol.config?.enabled ? new Date(nowMs + intervalMs).toISOString() : null,
    },
    inbox: [...newInboxItems, ...(patrol.inbox || [])].slice(0, 120),
    logs: [logEntry, ...(patrol.logs || [])].slice(0, 30),
    running: false,
  };

  return {
    ...store,
    patrol: nextPatrol,
  };
}

export async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}
