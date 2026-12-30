const DEFAULT_KEYWORDS = ['辅导员', '公开招聘', '招聘', '人才', '公告', '方案', '公示', '工作人员'];

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractAnnouncementLinks(html, baseUrl, keywords = DEFAULT_KEYWORDS) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? decodeEntities(titleMatch[1].replace(/<[^>]+>/g, '')) : '';

  const links = [];
  const seen = new Set();
  const anchorRegex = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const rawHref = (match[1] || match[2] || match[3] || '').trim();
    const rawText = match[4] || '';
    if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) {
      continue;
    }

    let resolvedUrl;
    try {
      resolvedUrl = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }

    const cleanText = decodeEntities(rawText.replace(/<[^>]+>/g, ' '));
    if (cleanText.length < 4) continue;

    const matchedKeywords = keywords.filter((kw) => cleanText.includes(kw));
    if (matchedKeywords.length === 0) continue;

    const key = `${resolvedUrl}::${cleanText}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const priority = cleanText.includes('辅导员') ? 2 : 1;
    links.push({
      title: cleanText,
      url: resolvedUrl,
      matchedKeywords,
      priority,
    });
  }

  links.sort((a, b) => b.priority - a.priority || b.matchedKeywords.length - a.matchedKeywords.length);

  return {
    pageTitle,
    links: links.slice(0, 30),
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
