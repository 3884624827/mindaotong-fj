export type ExamTrack = '高校辅导员' | '福建省考' | '福建事业编';

export type FujianCity =
  | '福州'
  | '厦门'
  | '泉州'
  | '漳州'
  | '莆田'
  | '三明'
  | '南平'
  | '龙岩'
  | '宁德'
  | '省直/全省';

export type SchoolTier =
  | '双一流/部属'
  | '省属本科'
  | '公办高职'
  | '民办本科'
  | '独立学院'
  | '民办高职'
  | '省直/市直机关'
  | '县乡基层/执法'
  | '省属事业单位'
  | '地市事业单位';

export type EmploymentType =
  | '事业编制'
  | '控制总量/备案制'
  | '人事代理/合同制'
  | '公务员(行政编制)'
  | '参公管理编制';

export type NoticePhase = '报名中' | '即将开始' | '已截止/参考';

export type EducationLevel = '大专及以上' | '本科及以上' | '硕士及以上' | '博士';

export type PartyRequirement =
  | '中共党员(含预备)'
  | '中共党员(正式)'
  | '共青团员或党员'
  | '不限(党员优先)'
  | '不限';

export type TrackStage = '未跟踪' | '意向关注' | '已网报' | '待笔试' | '已进面' | '已完成';

export interface RecruitmentNotice {
  id: string;
  examTrack: ExamTrack;
  school: string;
  title: string;
  city: FujianCity;
  tier: SchoolTier;
  employmentType: EmploymentType;
  headcount: number;
  maleCount?: number;
  femaleCount?: number;
  unlimitedGenderCount?: number;
  education: EducationLevel;
  party: PartyRequirement;
  ageLimit: number;
  studentLeaderRequired: boolean;
  studentLeaderDetail: string;
  majorRequirement: string;
  applyStart: string; // YYYY-MM-DD
  applyEnd: string; // YYYY-MM-DD
  writtenExamDate?: string; // YYYY-MM-DD
  writtenSubjects: string[];
  interviewFormats: string[];
  interviewRatio: string;
  sourceUrl: string;
  applyMethod?: string;
  dormDutyRequired?: boolean;
  noticeTypeLabel?: string;
  expectedWindow?: string;
  upcomingRank?: number;
  highlights: string[];
  summary: string;
  isRolling?: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export type QuestionCategory =
  | '43号令与辅导员实务'
  | '高校思政与教育法规'
  | '省考行测与申论'
  | '事业编综合与条例'
  | '党史党建与时政'
  | '公基与职业能力'
  | '案例与简答自测';

export type QuestionType = 'single' | 'multi' | 'judge' | 'case';

export interface Question {
  id: string;
  examTrack: ExamTrack | '通用公共';
  category: QuestionCategory;
  type: QuestionType;
  stem: string;
  options?: string[];
  answer: string;
  analysis: string;
  reference?: string;
  difficulty: '基础' | '高频' | '拔高';
  sourceTag?: string;
}

export interface CandidateProfile {
  education: '大专' | '本科' | '硕士研究生' | '博士研究生';
  party: '中共正式党员' | '中共预备党员' | '共青团员' | '群众';
  age: number;
  hasStudentLeaderExp: boolean;
  gender: '男' | '女';
  preferredCities: FujianCity[];
}

export interface CustomReminder {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  note: string;
}

export interface MockExamRecord {
  id: string;
  finishedAt: string;
  title: string;
  score: number;
  totalScore: number;
  correctCount: number;
  totalCount: number;
  durationSec: number;
}

export interface NoticeTrack {
  stage: TrackStage;
  note: string;
  updatedAt: string;
}

export interface QuestionAttempt {
  lastAnswer: string;
  isCorrect: boolean;
  attempts: number;
  wrongCount: number;
  mastered?: boolean;
  updatedAt: string;
}

export interface UserProgress {
  favoritesNoticeIds: string[];
  noticeTracks: Record<string, NoticeTrack>;
  answeredQuestions: Record<string, QuestionAttempt>;
  favoriteQuestionIds: string[];
  customReminders: CustomReminder[];
  mockHistory: MockExamRecord[];
  studyDays: string[];
}

export interface OfficialSource {
  id: string;
  examTrack: ExamTrack;
  name: string;
  city: FujianCity | '省属统招';
  tier: SchoolTier | '省人社/公务员局官方' | '综合报名与人才平台';
  url: string;
  description: string;
  keywords: string[];
  mustMatchFujian?: boolean;
  isCoreHub?: boolean;
}

export interface CloudFeedItem {
  id: string;
  sourceId: string;
  sourceName: string;
  examTrack: ExamTrack;
  city: string;
  title: string;
  url: string;
  publishedDate?: string;
  deadlineDate?: string;
  roleTag?: string;
  discoveredAt: string;
  matchedKeywords: string[];
}

export interface CloudFeedHubStatus {
  sourceId: string;
  sourceName: string;
  examTrack: ExamTrack;
  url: string;
  status: 'ok' | 'empty' | 'blocked' | 'error';
  foundCount: number;
  message?: string;
}

export interface CloudLiveFeed {
  updatedAt: string | null;
  checkedCount: number;
  reachableCount: number;
  totalItems: number;
  items: CloudFeedItem[];
  hubStatuses: CloudFeedHubStatus[];
}

export interface PatrolConfig {
  enabled: boolean;
  intervalMinutes: number;
  sourceIds: string[];
  keywords: string[];
  lastRunAt: string | null;
  nextRunAt: string | null;
}

export interface PatrolInboxItem {
  id: string;
  sourceId: string;
  sourceName: string;
  examTrack: ExamTrack;
  city: string;
  title: string;
  url: string;
  matchedKeywords: string[];
  discoveredAt: string;
  status: 'pending' | 'imported' | 'ignored';
}

export interface PatrolSourceDetail {
  sourceId: string;
  sourceName: string;
  examTrack: ExamTrack;
  status: 'ok' | 'empty' | 'blocked' | 'error';
  foundCount: number;
  newCount: number;
  message?: string;
}

export interface PatrolLogEntry {
  id: string;
  runAt: string;
  trigger: 'auto' | 'manual';
  checkedCount: number;
  newFoundCount: number;
  blockedCount: number;
  errorCount: number;
  durationMs: number;
  details: PatrolSourceDetail[];
}

export interface PatrolState {
  config: PatrolConfig;
  inbox: PatrolInboxItem[];
  logs: PatrolLogEntry[];
  running?: boolean;
}

export interface AppBootstrapData {
  schemaVersion?: number;
  notices: RecruitmentNotice[];
  questions: Question[];
  sources: OfficialSource[];
  progress: UserProgress;
  profile: CandidateProfile;
  patrol: PatrolState;
}
