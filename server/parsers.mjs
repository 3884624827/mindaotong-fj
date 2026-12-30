const DEFAULT_KEYWORDS = [
  '辅导员',
  '公开招聘',
  '招聘',
  '人才',
  '公告',
  '方案',
  '简章',
  '启事',
  '考试录用',
  '公务员',
  '事业单位',
  '工作人员',
];

export const FUJIAN_GEO_OR_SCHOOL_REGEX =
  /福建|福州|厦门|泉州|漳州|莆田|三明|南平|龙岩|宁德|平潭|长乐|晋江|石狮|福清|南安|仙游|武夷|集美|仰恩|华侨大学|闽江|闽南|闽西|闽北|闽东|福耀|阳光学院|嘉庚|至诚|协和|金山学院|诚毅|鼓楼|思明|湖里|海沧|翔安|同安|丰泽|鲤城|芗城|龙文|荔城|城厢|涵江|梅列|三元|延平|建阳|新罗|蕉城/;

const GENERIC_MENU_TITLE_REGEX =
  /^(查看更多|更多.*|返回首页|网站首页|设为首页|联系我们|关于我们|版权所有|登录|注册|个人中心|忘记密码|岗位查询|成绩查询|准考证打印|下载中心|政策法规|办事指南|常见问题|事业单位公开招聘|.*考试报名平台|.*招聘报名平台|福建省公务员考试录用网|福建考试报名网.*|中国海峡人才市场.*|.*招聘汇总|.*招聘专栏|.*招聘专区|.*招聘频道|.*招聘网|.*人才网|.*高校辅导员招聘|.*辅导员招聘信息|.*教师招聘信息)$/i;

const NON_RECRUITMENT_NOISE_REGEX =
  /采购|招标|中标|成交|磋商|询价|比选|废标|流标|拍卖|赛事|大赛|比赛|竞赛|运动会|班会|签订.*聘用合同|(?:^|[^\d])20(?:1\d|2[0-4])(?:年|[-./]\d{1,2})/i;

const RECRUITMENT_INTENT_REGEX =
  /招聘|招考|招录|选聘|选拔|遴选|引进|诚聘|考试录用|公开考核|考录|拟聘|报名/;

const CATEGORY_INDEX_URL_REGEX =
  /\/(?:zhaopin|list|category|tag|topic|city|province)\/[a-z0-9_-]+\/?(?:[a-z0-9_-]+\/?)?$/i;

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function decodeHtmlBuffer(arrayBuffer, contentTypeHeader = '') {
  const bytes = new Uint8Array(arrayBuffer);
  const headAscii = new TextDecoder('latin1').decode(bytes.subarray(0, 2048));
  const combinedHint = `${contentTypeHeader} ${headAscii}`;
  const isGbk = /charset\s*=\s*["']?(?:gbk|gb2312|gb18030)/i.test(combinedHint);
  try {
    return new TextDecoder(isGbk ? 'gb18030' : 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

function extractNearbyDate(snippet) {
  const fullMatch = snippet.match(
    /(202[5-9])\s*[-./年]\s*(1[0-2]|0?[1-9])\s*[-./月]\s*([12]\d|3[01]|0?[1-9])(?!\d)\s*日?/,
  );
  if (fullMatch) {
    const [, y, m, d] = fullMatch;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const shortMatch = snippet.match(
    /(?:^|[^\d])(1[0-2]|0?[1-9])\s*[-./月]\s*([12]\d|3[01]|0?[1-9])(?:\s*日|(?=[^\d]|$))/,
  );
  if (shortMatch) {
    const [, m, d] = shortMatch;
    return `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return undefined;
}

function cleanAnnouncementTitle(rawTitle) {
  return rawTitle
    .replace(/["']>\s*$/g, '')
    .replace(/^(?:\[?\s*202[5-9][-./年]\d{1,2}[-./月]\d{1,2}日?\s*\]?|\(?\d{2}-\d{2}\)?)\s*/, '')
    .replace(/\s*(?:\[?\s*202[5-9][-./年]\d{1,2}[-./月]\d{1,2}日?\s*\]?|\(?\d{2}-\d{2}\)?)\s*$/, '')
    .replace(/^(?:置顶|最新|推荐|【置顶】|\[置顶\])\s*/, '')
    .trim();
}

export function extractAnnouncementLinks(html, baseUrl, keywords = DEFAULT_KEYWORDS, options = {}) {
  const { mustMatchFujian = false, maxLinks = 30 } = options;
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? decodeEntities(titleMatch[1].replace(/<[^>]+>/g, '')) : '';

  const links = [];
  const seenUrls = new Set();
  const anchorRegex = /<a\b([^>]*)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>([\s\S]*?)<\/a>/gi;

  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const attrsBefore = match[1] || '';
    const rawHref = (match[2] || match[3] || match[4] || '').trim();
    const attrsAfter = match[5] || '';
    const rawInner = match[6] || '';
    if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) {
      continue;
    }

    let resolvedObj;
    try {
      resolvedObj = new URL(rawHref, baseUrl);
    } catch {
      continue;
    }
    if (resolvedObj.protocol !== 'http:' && resolvedObj.protocol !== 'https:') continue;
    if (CATEGORY_INDEX_URL_REGEX.test(resolvedObj.pathname)) continue;

    const resolvedUrl = resolvedObj.toString();
    if (seenUrls.has(resolvedUrl)) continue;

    // Prefer title="..." attribute when inner text is truncated with ellipsis
    const attrCombo = `${attrsBefore} ${attrsAfter}`;
    const titleAttrMatch = attrCombo.match(/\btitle\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const titleAttr = titleAttrMatch ? decodeEntities(titleAttrMatch[1] || titleAttrMatch[2] || '') : '';
    const innerText = decodeEntities(rawInner.replace(/<[^>]+>/g, ' '));
    const candidateText =
      titleAttr.length > innerText.length && titleAttr.length <= 120 ? titleAttr : innerText;

    const cleanText = cleanAnnouncementTitle(candidateText);
    if (cleanText.length < 8 || cleanText.length > 140) continue;
    if (GENERIC_MENU_TITLE_REGEX.test(cleanText)) continue;
    if (NON_RECRUITMENT_NOISE_REGEX.test(cleanText)) continue;
    if (!RECRUITMENT_INTENT_REGEX.test(cleanText)) continue;

    if (mustMatchFujian && !FUJIAN_GEO_OR_SCHOOL_REGEX.test(cleanText)) {
      continue;
    }

    const matchedKeywords = keywords.filter((kw) => cleanText.includes(kw));
    if (matchedKeywords.length === 0) continue;

    seenUrls.add(resolvedUrl);

    const afterAnchorRaw = html.slice(
      match.index + match[0].length,
      Math.min(html.length, match.index + match[0].length + 160),
    );
    const sameRowRaw = afterAnchorRaw.split(/<a\b|<\/li>|<\/tr>|<\/p>/i)[0] || '';
    const snippet = decodeEntities(sameRowRaw.replace(/<[^>]+>/g, ' '));
    const publishedDate = extractNearbyDate(candidateText) || extractNearbyDate(snippet);

    let priority = 1;
    if (cleanText.includes('辅导员')) priority += 3;
    if (FUJIAN_GEO_OR_SCHOOL_REGEX.test(cleanText)) priority += 2;
    if (publishedDate && publishedDate.startsWith('202')) priority += 1;

    links.push({
      title: cleanText,
      url: resolvedUrl,
      matchedKeywords,
      publishedDate,
      priority,
    });
  }

  links.sort((a, b) => b.priority - a.priority || b.matchedKeywords.length - a.matchedKeywords.length);

  return {
    pageTitle,
    links: links.slice(0, maxLinks),
  };
}

export function detectAntiBotChallenge(status, html) {
  if (status === 403 || status === 429) return true;
  const lower = (html || '').slice(0, 12000).toLowerCase();
  return (
    lower.includes('cf-browser-verification') ||
    lower.includes('verify you are human') ||
    lower.includes('g-recaptcha') ||
    lower.includes('h-captcha') ||
    lower.includes('turnstile')
  );
}
