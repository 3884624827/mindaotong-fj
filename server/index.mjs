import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { SEED_NOTICES } from '../src/data/seedNotices.ts';
import { SEED_QUESTIONS } from '../src/data/seedQuestions.ts';
import { SEED_SOURCES } from '../src/data/seedSources.ts';
import {
  decodeHtmlBuffer,
  detectAntiBotChallenge,
  extractAnnouncementLinks,
} from './parsers.mjs';
import {
  createDefaultPatrolState,
  inspectSingleSource,
  isSafeExternalHttpUrl,
  processPatrolResults,
  runWithConcurrency,
} from './patrol.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SCHEMA_VERSION = 7;

const DEFAULT_PROFILE = {
  education: '硕士研究生',
  party: '中共正式党员',
  age: 26,
  hasStudentLeaderExp: true,
  gender: '女',
  preferredCities: ['福州', '厦门'],
};

const DEFAULT_PROGRESS = {
  favoritesNoticeIds: ['fjnu-2027-spring', 'fj-gwy-prov-2027', 'fj-sy-prov-2027'],
  noticeTracks: {
    'fjnu-2027-spring': {
      stage: '意向关注',
      note: '待学院开具主要学生干部经历证明与党员证明',
      updatedAt: '2026-12-30',
    },
  },
  answeredQuestions: {},
  favoriteQuestionIds: [],
  customReminders: [
    {
      id: 'rem-init-1',
      date: '2027-01-04',
      title: '核对党员组织关系及学生干部盖章证明',
      note: '提前联系本科/硕士所在学院党团委盖章扫描备用',
    },
  ],
  mockHistory: [],
  studyDays: [],
};

function createInitialStore() {
  return {
    schemaVersion: SCHEMA_VERSION,
    notices: structuredClone(SEED_NOTICES),
    questions: structuredClone(SEED_QUESTIONS),
    sources: structuredClone(SEED_SOURCES),
    progress: structuredClone(DEFAULT_PROGRESS),
    profile: structuredClone(DEFAULT_PROFILE),
    patrol: createDefaultPatrolState(),
  };
}

function migrateStoreIfNeeded(parsed) {
  let dirty = false;
  const notices = Array.isArray(parsed.notices) ? parsed.notices : structuredClone(SEED_NOTICES);
  const normalizedNotices = notices.map((n) => {
    if (!n.examTrack) {
      dirty = true;
      return { ...n, examTrack: '高校辅导员' };
    }
    return n;
  });

  if ((parsed.schemaVersion || 1) < SCHEMA_VERSION) {
    dirty = true;
    const legacyIds = new Set(['smu-lyu-wyu-ndnu-2027', 'fzfu-2026-channel', 'gulou-wj-2027-b1']);
    const seedById = new Map(SEED_NOTICES.map((n) => [n.id, n]));
    const filteredLegacy = normalizedNotices
      .filter((n) => !legacyIds.has(n.id))
      .map((n) => {
        const seedMatch = seedById.get(n.id);
        if (seedMatch && (seedMatch.isDemo || ['fzfu-2027-jan', 'tjufz-2026-counselor', 'yeu-2026-rolling'].includes(n.id))) {
          return structuredClone(seedMatch);
        }
        return n;
      });
    normalizedNotices.length = 0;
    normalizedNotices.push(...filteredLegacy);
    const existingIds = new Set(normalizedNotices.map((n) => n.id));
    for (const seedNotice of SEED_NOTICES) {
      if (!existingIds.has(seedNotice.id)) {
        normalizedNotices.push(structuredClone(seedNotice));
      }
    }
  }

  const questions = Array.isArray(parsed.questions) ? parsed.questions : structuredClone(SEED_QUESTIONS);
  const seedQuestionMap = new Map(SEED_QUESTIONS.map((q) => [q.id, q]));
  const normalizedQuestions = questions.map((q) => {
    if (!q.examTrack) {
      dirty = true;
      const seedMatch = seedQuestionMap.get(q.id);
      return { ...q, examTrack: seedMatch?.examTrack || '高校辅导员' };
    }
    return q;
  });

  if ((parsed.schemaVersion || 1) < SCHEMA_VERSION) {
    dirty = true;
    const existingQIds = new Set(normalizedQuestions.map((q) => q.id));
    for (const seedQ of SEED_QUESTIONS) {
      if (!existingQIds.has(seedQ.id)) {
        normalizedQuestions.push(structuredClone(seedQ));
      }
    }
  }

  const patrolBase = parsed.patrol
    ? { ...createDefaultPatrolState(), ...parsed.patrol, running: false }
    : createDefaultPatrolState();

  if ((parsed.schemaVersion || 1) < SCHEMA_VERSION && patrolBase.config) {
    dirty = true;
    const mergedIds = Array.from(
      new Set([...(patrolBase.config.sourceIds || []), ...createDefaultPatrolState().config.sourceIds]),
    );
    patrolBase.config = { ...patrolBase.config, sourceIds: mergedIds };
  }

  const patrol = patrolBase;

  const migrated = {
    schemaVersion: SCHEMA_VERSION,
    notices: normalizedNotices,
    questions: normalizedQuestions,
    sources: structuredClone(SEED_SOURCES),
    progress: parsed.progress ? { ...DEFAULT_PROGRESS, ...parsed.progress } : structuredClone(DEFAULT_PROGRESS),
    profile: parsed.profile ? { ...DEFAULT_PROFILE, ...parsed.profile } : structuredClone(DEFAULT_PROFILE),
    patrol,
  };

  if (dirty) writeStore(migrated);
  return migrated;
}

function readStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    writeStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return migrateStoreIfNeeded(parsed);
  } catch {
    const fallback = createInitialStore();
    writeStore(fallback);
    return fallback;
  }
}

function writeStore(store) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

let patrolRunning = false;

async function executePatrolRun(trigger = 'manual') {
  if (patrolRunning) {
    const current = readStore();
    return { ...current.patrol, running: true };
  }
  patrolRunning = true;
  const startedAt = Date.now();
  try {
    const store = readStore();
    const patrolCfg = store.patrol?.config || createDefaultPatrolState().config;
    const selectedIds = new Set(patrolCfg.sourceIds || []);
    const targetSources = (store.sources || SEED_SOURCES).filter((s) => selectedIds.has(s.id));

    const sourceResults = await runWithConcurrency(targetSources, 3, (src) =>
      inspectSingleSource(src, patrolCfg.keywords),
    );

    const latestStore = readStore();
    const updatedStore = processPatrolResults({
      store: latestStore,
      sourceResults,
      trigger,
      durationMs: Date.now() - startedAt,
      nowMs: Date.now(),
    });
    writeStore(updatedStore);
    return { ...updatedStore.patrol, running: false };
  } finally {
    patrolRunning = false;
  }
}

const app = express();
app.use(express.json({ limit: '5mb' }));

app.get('/api/bootstrap', (_req, res) => {
  const store = readStore();
  res.json({
    ...store,
    patrol: { ...store.patrol, running: patrolRunning },
  });
});

app.post('/api/notices', (req, res) => {
  const notice = req.body;
  if (!notice || !notice.id || !notice.school || !notice.title) {
    return res.status(400).json({ error: '缺少必要字段（id、school、title）' });
  }
  const normalized = { examTrack: '高校辅导员', ...notice };
  const store = readStore();
  const idx = store.notices.findIndex((n) => n.id === normalized.id);
  if (idx >= 0) {
    store.notices[idx] = normalized;
  } else {
    store.notices.unshift(normalized);
  }
  writeStore(store);
  return res.json({ ok: true, notice: normalized });
});

app.delete('/api/notices/:id', (req, res) => {
  const store = readStore();
  store.notices = store.notices.filter((n) => n.id !== req.params.id);
  writeStore(store);
  return res.json({ ok: true });
});

app.post('/api/questions/import', (req, res) => {
  const list = Array.isArray(req.body?.questions) ? req.body.questions : [];
  if (list.length === 0) {
    return res.status(400).json({ error: '题目列表不能为空' });
  }
  const store = readStore();
  const existingIds = new Set(store.questions.map((q) => q.id));
  let added = 0;
  for (const q of list) {
    if (!q?.id || !q?.stem || !q?.answer) continue;
    const normalized = { examTrack: '高校辅导员', ...q };
    if (existingIds.has(normalized.id)) {
      const idx = store.questions.findIndex((item) => item.id === normalized.id);
      if (idx >= 0) store.questions[idx] = normalized;
    } else {
      store.questions.push(normalized);
      existingIds.add(normalized.id);
      added++;
    }
  }
  writeStore(store);
  return res.json({ ok: true, added, total: store.questions.length });
});

app.delete('/api/questions/:id', (req, res) => {
  const store = readStore();
  store.questions = store.questions.filter((q) => q.id !== req.params.id);
  writeStore(store);
  return res.json({ ok: true });
});

app.put('/api/progress', (req, res) => {
  const store = readStore();
  store.progress = { ...DEFAULT_PROGRESS, ...(req.body || {}) };
  writeStore(store);
  return res.json({ ok: true });
});

app.put('/api/profile', (req, res) => {
  const store = readStore();
  store.profile = { ...DEFAULT_PROFILE, ...(req.body || {}) };
  writeStore(store);
  return res.json({ ok: true });
});

app.post('/api/reset', (_req, res) => {
  const initial = createInitialStore();
  writeStore(initial);
  return res.json(initial);
});

app.get('/api/export', (_req, res) => {
  const store = readStore();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mindaotong-backup.json"');
  res.send(JSON.stringify(store, null, 2));
});

// === Patrol APIs ===
app.get('/api/patrol/state', (_req, res) => {
  const store = readStore();
  res.json({ ...store.patrol, running: patrolRunning });
});

app.put('/api/patrol/config', (req, res) => {
  const store = readStore();
  const prevCfg = store.patrol?.config || createDefaultPatrolState().config;
  const patch = req.body || {};
  const enabled = typeof patch.enabled === 'boolean' ? patch.enabled : prevCfg.enabled;
  const intervalMinutes = Math.max(5, Number(patch.intervalMinutes || prevCfg.intervalMinutes));
  const nextCfg = {
    ...prevCfg,
    ...patch,
    enabled,
    intervalMinutes,
    nextRunAt: enabled
      ? new Date(Date.now() + intervalMinutes * 60_000).toISOString()
      : null,
  };
  store.patrol = {
    ...(store.patrol || createDefaultPatrolState()),
    config: nextCfg,
  };
  writeStore(store);
  res.json({ ...store.patrol, running: patrolRunning });
});

app.post('/api/patrol/run', async (_req, res) => {
  const nextPatrol = await executePatrolRun('manual');
  res.json(nextPatrol);
});

app.patch('/api/patrol/inbox/:id', (req, res) => {
  const status = req.body?.status;
  if (!['pending', 'imported', 'ignored'].includes(status)) {
    return res.status(400).json({ error: '无效的状态值' });
  }
  const store = readStore();
  store.patrol = {
    ...(store.patrol || createDefaultPatrolState()),
    inbox: (store.patrol?.inbox || []).map((item) =>
      item.id === req.params.id ? { ...item, status } : item,
    ),
  };
  writeStore(store);
  res.json({ ...store.patrol, running: patrolRunning });
});

app.post('/api/sources/fetch', async (req, res) => {
  const { url, keywords } = req.body || {};
  if (!url || !isSafeExternalHttpUrl(url)) {
    return res.status(400).json({ ok: false, error: '请输入合法的公网 HTTP/HTTPS 网址' });
  }
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(9000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MinDaoTong-NoticeReader/2.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    const html = decodeHtmlBuffer(
      await response.arrayBuffer(),
      response.headers.get('content-type') || '',
    );
    if (detectAntiBotChallenge(response.status, html)) {
      return res.json({
        ok: false,
        blocked: true,
        status: response.status,
        error: '目标官网开启了访问限制或人机校验，请直接在浏览器打开官网查看，并将公告正文粘贴到“智能文本解析”中录入。',
        links: [],
      });
    }

    if (!response.ok) {
      return res.json({
        ok: false,
        status: response.status,
        error: `官网返回状态码 ${response.status}，请直接打开官网链接查看。`,
        links: [],
      });
    }

    const kwList = Array.isArray(keywords) && keywords.length > 0 ? keywords : undefined;
    const extracted = extractAnnouncementLinks(html, url, kwList);
    return res.json({
      ok: true,
      pageTitle: extracted.pageTitle,
      links: extracted.links,
      note:
        extracted.links.length === 0
          ? '页面静态HTML中未检测到明显招聘链接（部分官网列表采用异步JS加载，建议点击“打开官网”后复制正文至智能解析器）。'
          : undefined,
    });
  } catch (err) {
    const code = err?.cause?.code;
    return res.json({
      ok: false,
      error: `请求官网失败（${
        err?.name === 'TimeoutError'
          ? '连接超时'
          : code
            ? `连接受限: ${code}`
            : '网络或证书受限'
      }），请点击“打开官网”直接浏览。`,
      links: [],
    });
  }
});

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Background Scheduled Patrol Timer (checks every 60s)
setInterval(() => {
  if (patrolRunning) return;
  try {
    const store = readStore();
    const cfg = store.patrol?.config;
    if (!cfg?.enabled || !cfg?.nextRunAt) return;
    if (Date.now() >= new Date(cfg.nextRunAt).getTime()) {
      console.log('[MinDaoTong Patrol] Scheduled patrol triggered');
      executePatrolRun('auto').catch((err) => {
        console.error('[MinDaoTong Patrol] Scheduled run error:', err);
      });
    }
  } catch (err) {
    console.error('[MinDaoTong Patrol] Scheduler check error:', err);
  }
}, 60_000).unref();

const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, () => {
  console.log(`[MinDaoTong API] listening on http://localhost:${PORT}`);
});
