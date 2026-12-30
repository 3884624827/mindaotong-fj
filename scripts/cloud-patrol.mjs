import fs from 'node:fs';
import path from 'node:path';
import { SEED_SOURCES } from '../src/data/seedSources.ts';
import {
  DEFAULT_PATROL_KEYWORDS,
  DEFAULT_PATROL_SOURCE_IDS,
  inspectSingleSource,
  runWithConcurrency,
} from '../server/patrol.mjs';

const CITY_NAMES = ['福州', '厦门', '泉州', '漳州', '莆田', '三明', '南平', '龙岩', '宁德'];

function parseArgs(argv) {
  let outPath = 'public/live-feed.json';
  let prevPath = '';
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      outPath = argv[++i];
    } else if (argv[i] === '--prev' && argv[i + 1]) {
      prevPath = argv[++i];
    }
  }
  return { outPath, prevPath };
}

function inferTrack(title, fallbackTrack) {
  if (/辅导员|学生工作|思政/.test(title)) {
    return '高校辅导员';
  }
  if (/公务员|选调生|参公|考试录用公务员/.test(title)) {
    return '福建省考';
  }
  if (/(?:大学|学院|高职|职业技术)/.test(title) && !/医院|附属中学|中学|小学|公司/.test(title)) {
    return '高校辅导员';
  }
  if (/事业单位|编外|卫健|教育局|人社|医院|中学|教师|国资委|集团|公司/.test(title)) {
    return '福建事业编';
  }
  return fallbackTrack;
}

function inferCity(title, fallbackCity) {
  for (const c of CITY_NAMES) {
    if (title.includes(c)) return c;
  }
  if (/长乐|闽侯|福清|鼓楼|台江|仓山|晋安|马尾/.test(title)) return '福州';
  if (/集美|思明|湖里|海沧|同安|翔安/.test(title)) return '厦门';
  if (/晋江|石狮|南安|丰泽|鲤城|仰恩/.test(title)) return '泉州';
  if (/武夷/.test(title)) return '南平';
  return fallbackCity === '省属统招' ? '省直/全省' : fallbackCity;
}

const FEED_FILTER_VERSION = 3;

function loadPreviousItems(prevPath, outPath) {
  for (const candidate of [prevPath, outPath]) {
    if (!candidate || !fs.existsSync(candidate)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (
        parsed?.filterVersion === FEED_FILTER_VERSION &&
        Array.isArray(parsed?.items) &&
        parsed.items.length > 0
      ) {
        return parsed.items;
      }
    } catch {
      // ignore invalid previous feed
    }
  }
  return [];
}

async function main() {
  const { outPath, prevPath } = parseArgs(process.argv);
  const targetIds = new Set([
    ...SEED_SOURCES.filter((s) => s.isCoreHub).map((s) => s.id),
    ...DEFAULT_PATROL_SOURCE_IDS,
  ]);
  const targets = SEED_SOURCES.filter((s) => targetIds.has(s.id));

  console.log(`[CloudPatrol] Inspecting ${targets.length} core Fujian hubs & HR portals...`);
  const nowIso = new Date().toISOString();
  const prevItems = loadPreviousItems(prevPath, outPath);
  const prevByUrl = new Map(prevItems.map((item) => [item.url, item]));

  const results = await runWithConcurrency(targets, 5, (src) =>
    inspectSingleSource(src, DEFAULT_PATROL_KEYWORDS),
  );

  const freshItems = [];
  const seenUrls = new Set();
  const hubStatuses = [];
  let reachableCount = 0;

  for (const res of results) {
    const srcMeta = targets.find((s) => s.id === res.sourceId);
    if (res.status === 'ok' || res.status === 'empty') {
      reachableCount++;
    }
    hubStatuses.push({
      sourceId: res.sourceId,
      sourceName: res.sourceName,
      examTrack: res.examTrack,
      url: srcMeta?.url || '',
      status: res.status,
      foundCount: (res.links || []).length,
      message: res.message,
    });

    console.log(
      `  - [${res.status.toUpperCase()}] ${res.sourceName}: ${(res.links || []).length} links${
        res.message ? ` (${res.message})` : ''
      }`,
    );

    for (const lk of res.links || []) {
      if (seenUrls.has(lk.url)) continue;
      seenUrls.add(lk.url);
      const prev = prevByUrl.get(lk.url);
      freshItems.push({
        id: prev?.id || `cf-${Buffer.from(lk.url).toString('base64url').slice(0, 18)}`,
        sourceId: res.sourceId,
        sourceName: res.sourceName,
        examTrack: inferTrack(lk.title, res.examTrack),
        city: inferCity(lk.title, res.city),
        title: lk.title,
        url: lk.url,
        publishedDate: lk.publishedDate || prev?.publishedDate,
        discoveredAt: prev?.discoveredAt || nowIso,
        matchedKeywords: lk.matchedKeywords || [],
      });
    }
  }

  // Merge recently seen items from previous runs if a portal was temporarily unreachable
  for (const oldItem of prevItems) {
    if (!seenUrls.has(oldItem.url) && freshItems.length < 80) {
      seenUrls.add(oldItem.url);
      freshItems.push(oldItem);
    }
  }

  function itemScore(item) {
    let s = 0;
    const isPublicity = /拟聘|公示|资格复审|成绩/.test(item.title);
    if (!isPublicity) s += 100;
    if (/辅导员/.test(item.title)) s += 40;
    if (/2027/.test(item.title)) s += 25;
    if (item.examTrack === '高校辅导员' && !isPublicity) s += 15;
    return s;
  }

  freshItems.sort((a, b) => {
    const scoreDiff = itemScore(b) - itemScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    const dateA = a.publishedDate && a.publishedDate.length === 10 ? a.publishedDate : '';
    const dateB = b.publishedDate && b.publishedDate.length === 10 ? b.publishedDate : '';
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return (b.discoveredAt || '').localeCompare(a.discoveredAt || '');
  });

  const payload = {
    filterVersion: FEED_FILTER_VERSION,
    updatedAt: nowIso,
    checkedCount: targets.length,
    reachableCount,
    totalItems: Math.min(freshItems.length, 80),
    items: freshItems.slice(0, 80),
    hubStatuses,
  };

  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `[CloudPatrol] Wrote ${payload.items.length} deduplicated Fujian items (${reachableCount}/${targets.length} reachable) to ${absOut}`,
  );
}

main().catch((err) => {
  console.error('[CloudPatrol] Fatal error:', err);
  process.exit(1);
});
