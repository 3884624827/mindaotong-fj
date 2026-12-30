import {
  AppBootstrapData,
  CandidateProfile,
  CloudLiveFeed,
  PatrolConfig,
  PatrolState,
  Question,
  RecruitmentNotice,
  UserProgress,
} from '../types';
import { SEED_NOTICES } from '../data/seedNotices';
import { SEED_QUESTIONS } from '../data/seedQuestions';
import { SEED_SOURCES } from '../data/seedSources';

const LOCAL_STORAGE_KEY = 'mindaotong_state_v4';
const CLIENT_SCHEMA_VERSION = 7;

export const DEFAULT_PROFILE: CandidateProfile = {
  education: '硕士研究生',
  party: '中共正式党员',
  age: 26,
  hasStudentLeaderExp: true,
  gender: '女',
  preferredCities: ['福州', '厦门'],
};

export const DEFAULT_PROGRESS: UserProgress = {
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

export const DEFAULT_PATROL: PatrolState = {
  config: {
    enabled: true,
    intervalMinutes: 360,
    sourceIds: [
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
    ],
    keywords: ['辅导员', '公务员', '考试录用', '事业单位', '公开招聘', '公告', '简章'],
    lastRunAt: null,
    nextRunAt: null,
  },
  inbox: [],
  logs: [],
  running: false,
};

export function getSeedBootstrap(): AppBootstrapData {
  return {
    schemaVersion: CLIENT_SCHEMA_VERSION,
    notices: SEED_NOTICES,
    questions: SEED_QUESTIONS,
    sources: SEED_SOURCES,
    progress: DEFAULT_PROGRESS,
    profile: DEFAULT_PROFILE,
    patrol: DEFAULT_PATROL,
  };
}

export function loadLocalFallback(): AppBootstrapData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return getSeedBootstrap();
    const parsed = JSON.parse(raw) as Partial<AppBootstrapData>;
    const seed = getSeedBootstrap();

    let notices = parsed.notices && parsed.notices.length > 0 ? parsed.notices : seed.notices;
    let patrol = parsed.patrol ? { ...seed.patrol, ...parsed.patrol } : seed.patrol;

    if ((parsed.schemaVersion || 1) < CLIENT_SCHEMA_VERSION && parsed.notices?.length) {
      const legacyIds = new Set(['smu-lyu-wyu-ndnu-2027', 'fzfu-2026-channel', 'gulou-wj-2027-b1']);
      const seedById = new Map(seed.notices.map((n) => [n.id, n]));
      const nextNotices = parsed.notices
        .filter((n) => !legacyIds.has(n.id))
        .map((n) => {
          const seedMatch = seedById.get(n.id);
          if (seedMatch && (seedMatch.isDemo || ['fzfu-2027-jan', 'tjufz-2026-counselor', 'yeu-2026-rolling'].includes(n.id))) {
            return seedMatch;
          }
          return n;
        });
      const existingIds = new Set(nextNotices.map((n) => n.id));
      for (const sNotice of seed.notices) {
        if (!existingIds.has(sNotice.id)) nextNotices.push(sNotice);
      }
      notices = nextNotices;

      if (patrol.config) {
        patrol = {
          ...patrol,
          config: {
            ...patrol.config,
            sourceIds: Array.from(
              new Set([...(patrol.config.sourceIds || []), ...seed.patrol.config.sourceIds]),
            ),
          },
        };
      }
    }

    const result: AppBootstrapData = {
      schemaVersion: CLIENT_SCHEMA_VERSION,
      notices,
      questions: parsed.questions && parsed.questions.length > 0 ? parsed.questions : seed.questions,
      sources: seed.sources,
      progress: parsed.progress ? { ...seed.progress, ...parsed.progress } : seed.progress,
      profile: parsed.profile ? { ...seed.profile, ...parsed.profile } : seed.profile,
      patrol,
    };

    if ((parsed.schemaVersion || 1) < CLIENT_SCHEMA_VERSION) {
      saveLocalFallback(result);
    }
    return result;
  } catch {
    return getSeedBootstrap();
  }
}

export function saveLocalFallback(data: AppBootstrapData): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export async function fetchCloudLiveFeed(): Promise<CloudLiveFeed | null> {
  try {
    const cacheWindow = Math.floor(Date.now() / 300_000);
    const res = await fetch(`./live-feed.json?v=${cacheWindow}`, { method: 'GET' });
    if (!res.ok) return null;
    const parsed = (await res.json()) as CloudLiveFeed;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchBootstrapFromServer(): Promise<{ data: AppBootstrapData; connected: boolean }> {
  try {
    const res = await fetch('/api/bootstrap', { method: 'GET' });
    if (!res.ok) throw new Error('API unavailable');
    const data = (await res.json()) as AppBootstrapData;
    saveLocalFallback(data);
    return { data, connected: true };
  } catch {
    return { data: loadLocalFallback(), connected: false };
  }
}

export async function syncProgressToServer(progress: UserProgress): Promise<void> {
  try {
    await fetch('/api/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(progress),
    });
  } catch {
    // fallback handled by localStorage
  }
}

export async function syncProfileToServer(profile: CandidateProfile): Promise<void> {
  try {
    await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
  } catch {
    // fallback handled by localStorage
  }
}

export async function createOrUpdateNoticeOnServer(notice: RecruitmentNotice): Promise<boolean> {
  try {
    const res = await fetch('/api/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(notice),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteNoticeOnServer(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/notices/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return res.ok;
  } catch {
    return false;
  }
}

export async function importQuestionsOnServer(questions: Question[]): Promise<boolean> {
  try {
    const res = await fetch('/api/questions/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questions }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function resetServerData(): Promise<AppBootstrapData | null> {
  try {
    const res = await fetch('/api/reset', { method: 'POST' });
    if (!res.ok) return null;
    return (await res.json()) as AppBootstrapData;
  } catch {
    return null;
  }
}

export async function updatePatrolConfigOnServer(
  patch: Partial<PatrolConfig>,
): Promise<PatrolState | null> {
  try {
    const res = await fetch('/api/patrol/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    return (await res.json()) as PatrolState;
  } catch {
    return null;
  }
}

export async function runPatrolNowOnServer(): Promise<PatrolState | null> {
  try {
    const res = await fetch('/api/patrol/run', { method: 'POST' });
    if (!res.ok) return null;
    return (await res.json()) as PatrolState;
  } catch {
    return null;
  }
}

export async function updatePatrolInboxItemOnServer(
  id: string,
  status: 'imported' | 'ignored',
): Promise<PatrolState | null> {
  try {
    const res = await fetch(`/api/patrol/inbox/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) return null;
    return (await res.json()) as PatrolState;
  } catch {
    return null;
  }
}
