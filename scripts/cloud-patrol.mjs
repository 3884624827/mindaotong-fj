import fs from 'node:fs';
import path from 'node:path';
import { SEED_SOURCES } from '../src/data/seedSources.ts';
import {
  decodeHtmlBuffer,
  detectAntiBotChallenge,
  extractAnnouncementLinks,
  FUJIAN_GEO_OR_SCHOOL_REGEX,
} from '../server/parsers.mjs';
import {
  DEFAULT_PATROL_KEYWORDS,
  inspectSingleSource,
  isSafeExternalHttpUrl,
  runWithConcurrency,
} from '../server/patrol.mjs';

const FEED_FILTER_VERSION = 6;
const CITY_NAMES = ['福州', '厦门', '泉州', '漳州', '莆田', '三明', '南平', '龙岩', '宁德'];

const COUNSELOR_PATROL_IDS = [
  'src-gaoxiaojob',
  'src-fjsrs-sy',
  'src-fjsrs-zpgs',
  'src-fjksbm',
  'src-fj99-sy',
  'src-hxrc',
  'src-xmu',
  'src-fzu',
  'src-hqu',
  'src-tjufz',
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
  'src-cuc-fjnu',
  'src-cyxy-jmu',
  'src-ygu',
  'src-fzfu',
  'src-fzgsxy',
  'src-xit',
  'src-yeu',
];

const DIRECT_COUNSELOR_TITLE_REGEX = /辅导员|学生工作|学工部|学工处|书院导师/;
const COLLEGE_ORG_REGEX = /大学|学院|高职|高等专科|省属事业单位公开招聘/;
const NON_COUNSELOR_ONLY_TITLE_REGEX =
  /副院长|院长|系主任|学系主任|学科带头人|学术带头人|博士后|科研助理|实验员|实验技术|图书|档案|财务|会计|审计|校医|医护|后勤|基建|保卫|宿管|银龄|附属.*医院|第一医院|第二医院|附属中学|附中|附小|幼儿园|继续教育学院|国际教育学院.*教师|自然科学类|(?:英语|法学|会计|数学|物理|体育|音乐|美术|计算机|公共卫生|华文学院).*教师|工程技术系列|委托型项目制|专任教师招聘|具有博士学位教师|博士高层次人才|高层次人才拟聘|拟聘.*公示|拟录用|体检.*名单|面试报到|面试事宜|笔试有关事宜|附件：|\.pdf$|资格复审|2025年|中学|小学|国资委|卫健|气象局|城建|集团|公司|人才招聘网['"]?$/i;

const OUT_OF_FUJIAN_PROVINCE_REGEX =
  /广东|广州|深圳|佛山|东莞|珠海|惠州|湛江|肇庆|浙江|杭州|宁波|温州|嘉兴|绍兴|江苏|南京|苏州|无锡|常州|上海|北京|天津(?!大学福州)|重庆|四川|成都|绵阳|湖北|武汉|湖南|长沙|河南|郑州|山东|济南|青岛|烟台|陕西|西安|安徽|合肥|江西|南昌|赣州|广西|南宁|桂林|海南|海口|三亚|云南|昆明|贵州|贵阳|辽宁|大连|沈阳|吉林|长春|黑龙江|哈尔滨|河北|石家庄|山西|太原|内蒙古|新疆|甘肃|兰州|宁夏|青海/;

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

function extractSchoolPrefix(title) {
  const m = title.match(/([\u4e00-\u9fa5]{2,14}(?:大学|学院))/);
  return m ? m[1] : '';
}

function inferCity(title, fallbackCity) {
  for (const c of CITY_NAMES) {
    if (title.includes(c)) return c;
  }
  if (/长乐|闽侯|福清|鼓楼|仓山|马尾|阳光学院|福耀|江夏|商学院|至诚|协和|墨尔本/.test(title)) return '福州';
  if (/集美|思明|翔安|嘉庚|华厦/.test(title)) return '厦门';
  if (/晋江|石狮|南安|仰恩|华侨大学|华光/.test(title)) return '泉州';
  if (/武夷/.test(title)) return '南平';
  return fallbackCity === '省属统招' ? '省直/全省' : fallbackCity;
}

function normalizeDateToken(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function extractDeadlineFromBody(bodyText) {
  const regex =
    /(?:截止(?:时间|日期)?|报名时间|报名截至|截至|前将(?:报名|应聘))[^。；\n]{0,38}?(202[6-9])\s*[年./-]\s*(1[0-2]|0?[1-9])\s*[月./-]\s*([12]\d|3[01]|0?[1-9])(?!\d)\s*日?/;
  const m = bodyText.match(regex);
  if (!m) return undefined;
  return normalizeDateToken(m[1], m[2], m[3]);
}

async function inspectCandidatePage(cand) {
  const { lk } = cand;
  if (!isSafeExternalHttpUrl(lk.url)) {
    return { hasCounselorInBody: false, childCounselorLinks: [] };
  }
  try {
    const res = await fetch(lk.url, {
      method: 'GET',
      signal: AbortSignal.timeout(9500),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
    });
    if (!res.ok) {
      return { hasCounselorInBody: false, childCounselorLinks: [] };
    }
    const html = decodeHtmlBuffer(
      await res.arrayBuffer(),
      res.headers.get('content-type') || '',
    );
    if (detectAntiBotChallenge(res.status, html)) {
      return { hasCounselorInBody: false, childCounselorLinks: [] };
    }

    // 1. Check if this is a school microsite / portal page listing dedicated child counselor announcements
    const parentSchool = extractSchoolPrefix(lk.title);
    const subExtracted = extractAnnouncementLinks(
      html,
      lk.url,
      ['辅导员', '学生工作', '学工', '书院导师'],
      { maxLinks: 12 },
    );
    const childCounselorLinks = subExtracted.links
      .filter((sub) => {
        if (!DIRECT_COUNSELOR_TITLE_REGEX.test(sub.title)) return false;
        if (NON_COUNSELOR_ONLY_TITLE_REGEX.test(sub.title)) return false;
        if (OUT_OF_FUJIAN_PROVINCE_REGEX.test(sub.title)) return false;
        if (FUJIAN_GEO_OR_SCHOOL_REGEX.test(sub.title)) return true;
        if (parentSchool && sub.title.includes(parentSchool)) return true;
        // On a Fujian university's own HR site (not gaoxiaojob shared sidebar), allow relative titles
        const isAggregatorHost = /gaoxiaojob\.com/i.test(lk.url);
        return !isAggregatorHost;
      })
      .map((sub) => ({
        ...sub,
        title:
          parentSchool && !sub.title.includes(parentSchool)
            ? `${parentSchool} · ${sub.title}`
            : sub.title,
      }));

    // 2. Check non-link article body text (excluding <a> sidebar recommendations)
    const bodyOnly = html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(?:nav|aside|footer)\b[^>]*>[\s\S]*?<\/(?:nav|aside|footer)>/gi, ' ')
      .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');

    const hasCounselorInBody = /辅导员/.test(bodyOnly);
    const deadlineDate = hasCounselorInBody ? extractDeadlineFromBody(bodyOnly) : undefined;
    return { hasCounselorInBody, deadlineDate, childCounselorLinks };
  } catch {
    return { hasCounselorInBody: false, childCounselorLinks: [] };
  }
}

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
      // ignore
    }
  }
  return [];
}

async function main() {
  const { outPath, prevPath } = parseArgs(process.argv);
  const idSet = new Set(COUNSELOR_PATROL_IDS);
  const targets = SEED_SOURCES.filter((s) => idSet.has(s.id));

  console.log(
    `[CloudPatrol-CounselorOnly] Inspecting ${targets.length} Fujian counselor hubs & university HR sites...`,
  );
  const nowIso = new Date().toISOString();
  const prevItems = loadPreviousItems(prevPath, outPath);
  const prevByUrl = new Map(prevItems.map((item) => [item.url, item]));

  const results = await runWithConcurrency(targets, 5, (src) =>
    inspectSingleSource(src, DEFAULT_PATROL_KEYWORDS),
  );

  const candidates = [];
  const seenCandidateUrls = new Set();
  const hubStatuses = [];
  let reachableCount = 0;

  for (const res of results) {
    const srcMeta = targets.find((s) => s.id === res.sourceId);
    if (res.status === 'ok' || res.status === 'empty') {
      reachableCount++;
    }

    const acceptedFromHub = [];
    for (const lk of res.links || []) {
      const directCounselor = DIRECT_COUNSELOR_TITLE_REGEX.test(lk.title);
      if (!directCounselor) {
        if (!COLLEGE_ORG_REGEX.test(lk.title)) continue;
        if (NON_COUNSELOR_ONLY_TITLE_REGEX.test(lk.title)) continue;
      }
      acceptedFromHub.push({ lk, directCounselor });
      if (!seenCandidateUrls.has(lk.url)) {
        seenCandidateUrls.add(lk.url);
        candidates.push({ res, lk, directCounselor });
      }
    }

    hubStatuses.push({
      sourceId: res.sourceId,
      sourceName: res.sourceName,
      examTrack: '高校辅导员',
      url: srcMeta?.url || '',
      status: res.status,
      foundCount: 0,
      message: res.message,
    });
  }

  const todayIso = nowIso.slice(0, 10);
  const toVerify = candidates.slice(0, 28);
  console.log(`[CloudPatrol-CounselorOnly] Deep-checking ${toVerify.length} candidate university pages...`);

  const discovered = [];
  await runWithConcurrency(toVerify, 4, async (cand) => {
    const { res, lk, directCounselor } = cand;
    const check = await inspectCandidatePage(cand);

    // Add any dedicated child counselor links found inside a school's microsite / HR page
    for (const child of check.childCounselorLinks) {
      let childDeadline;
      const detailCheck = await inspectCandidatePage({ lk: child });
      if (detailCheck.deadlineDate) childDeadline = detailCheck.deadlineDate;
      if (childDeadline && childDeadline < todayIso) {
        console.log(`    [SKIP expired ${childDeadline}] ${child.title}`);
        continue;
      }
      if (/^已下线\s*/.test(child.title) && !childDeadline) {
        console.log(`    [SKIP offline] ${child.title}`);
        continue;
      }
      const cleanedChildTitle = child.title.replace(/^已下线\s*/, '').trim();
      console.log(
        `    [KEEP child-counselor] ${cleanedChildTitle}${childDeadline ? ` (deadline: ${childDeadline})` : ''}`,
      );
      discovered.push({
        sourceId: res.sourceId,
        sourceName: res.sourceName,
        city: inferCity(cleanedChildTitle, res.city),
        title: cleanedChildTitle,
        url: child.url,
        publishedDate: child.publishedDate || lk.publishedDate,
        deadlineDate: childDeadline,
        roleTag: '辅导员专项公告',
        matchedKeywords: child.matchedKeywords || ['辅导员'],
      });
    }

    // Add the candidate itself if its title directly names 辅导员 OR its article body verified 辅导员
    if (directCounselor || (check.hasCounselorInBody && check.childCounselorLinks.length === 0)) {
      console.log(
        `    [KEEP counselor] ${lk.title}${check.deadlineDate ? ` (deadline: ${check.deadlineDate})` : ''}`,
      );
      discovered.push({
        sourceId: res.sourceId,
        sourceName: res.sourceName,
        city: inferCity(lk.title, res.city),
        title: lk.title,
        url: lk.url,
        publishedDate: lk.publishedDate,
        deadlineDate: check.deadlineDate,
        roleTag: directCounselor ? '辅导员专项公告' : '核实含辅导员岗',
        matchedKeywords: lk.matchedKeywords || [],
      });
    } else if (check.childCounselorLinks.length === 0) {
      console.log(`    [SKIP non-counselor] ${lk.title}`);
    }
  });

  const verifiedItems = [];
  const finalUrlSet = new Set();
  for (const d of discovered) {
    if (finalUrlSet.has(d.url)) continue;
    finalUrlSet.add(d.url);
    const prev = prevByUrl.get(d.url);
    verifiedItems.push({
      id: prev?.id || `cf-${Buffer.from(d.url).toString('base64url').slice(0, 18)}`,
      sourceId: d.sourceId,
      sourceName: d.sourceName,
      examTrack: '高校辅导员',
      city: d.city,
      title: d.title,
      url: d.url,
      publishedDate: d.publishedDate || prev?.publishedDate,
      deadlineDate: d.deadlineDate || prev?.deadlineDate,
      roleTag: d.roleTag,
      discoveredAt: prev?.discoveredAt || nowIso,
      matchedKeywords: d.matchedKeywords,
    });
  }

  for (const oldItem of prevItems) {
    if (!finalUrlSet.has(oldItem.url) && verifiedItems.length < 50) {
      finalUrlSet.add(oldItem.url);
      verifiedItems.push(oldItem);
    }
  }

  const verifiedCountBySource = new Map();
  for (const item of verifiedItems) {
    verifiedCountBySource.set(item.sourceId, (verifiedCountBySource.get(item.sourceId) || 0) + 1);
  }
  for (const hub of hubStatuses) {
    if (hub.status === 'ok') {
      hub.foundCount = verifiedCountBySource.get(hub.sourceId) || 0;
    }
  }

  verifiedItems.sort((a, b) => {
    const aDirect = a.roleTag === '辅导员专项公告' ? 1 : 0;
    const bDirect = b.roleTag === '辅导员专项公告' ? 1 : 0;
    if (aDirect !== bDirect) return bDirect - aDirect;
    const a2027 = /2027/.test(a.title) ? 1 : 0;
    const b2027 = /2027/.test(b.title) ? 1 : 0;
    if (a2027 !== b2027) return b2027 - a2027;
    const dateA = a.deadlineDate || (a.publishedDate?.length === 10 ? a.publishedDate : '');
    const dateB = b.deadlineDate || (b.publishedDate?.length === 10 ? b.publishedDate : '');
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return (b.discoveredAt || '').localeCompare(a.discoveredAt || '');
  });

  const payload = {
    filterVersion: FEED_FILTER_VERSION,
    updatedAt: nowIso,
    checkedCount: targets.length,
    reachableCount,
    totalItems: Math.min(verifiedItems.length, 50),
    items: verifiedItems.slice(0, 50),
    hubStatuses,
  };

  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `[CloudPatrol-CounselorOnly] Wrote ${payload.items.length} verified Fujian counselor items (${reachableCount}/${targets.length} reachable) to ${absOut}`,
  );
}

main().catch((err) => {
  console.error('[CloudPatrol-CounselorOnly] Fatal error:', err);
  process.exit(1);
});
