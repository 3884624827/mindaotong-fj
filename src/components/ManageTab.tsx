import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FilePlus2,
  Globe,
  PauseCircle,
  Play,
  Radar,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  EducationLevel,
  EmploymentType,
  ExamTrack,
  FujianCity,
  OfficialSource,
  PartyRequirement,
  PatrolConfig,
  PatrolInboxItem,
  PatrolState,
  Question,
  QuestionCategory,
  RecruitmentNotice,
  SchoolTier,
} from '../types';
import { getTodayStr } from '../utils/dateUtils';
import { parseNoticeText, parseQuestionsBatch } from '../utils/parsers';

interface ManageTabProps {
  sources: OfficialSource[];
  patrol: PatrolState;
  serverConnected: boolean;
  onSaveNotice: (notice: RecruitmentNotice) => Promise<void>;
  onImportQuestions: (questions: Question[]) => Promise<void>;
  onUpdatePatrolConfig: (patch: Partial<PatrolConfig>) => Promise<void>;
  onRunPatrolNow: () => Promise<void>;
  onPatrolInboxAction: (id: string, status: 'imported' | 'ignored') => Promise<void>;
  onExportBackup: () => void;
  onResetAll: () => Promise<void>;
  onJumpToNotices: () => void;
  onJumpToPractice: () => void;
}

type ManageSection = 'patrol' | 'notice' | 'sources' | 'questions';

const SAMPLE_NOTICES: Record<ExamTrack, string> = {
  高校辅导员: `福建医科大学2027年春季公开招聘专职辅导员方案
福建医科大学因工作需要，现面向社会公开招聘事业编制专职辅导员8名（其中限男性4名、限女性4名）。
报考条件：
1. 政治面貌须为中共党员（含预备党员）；
2. 学历学位须为硕士研究生及以上学历，不限专业；
3. 年龄不超过30周岁，须在高校期间担任主要学生干部满1学年及以上；
报名时间：2027年01月05日至2027年01月18日，拟定笔试时间为2027年01月29日。
笔试内容为公共基础知识、高校思想政治教育与辅导员实务；面试采用结构化面试与案例分析（1:3入围）。
详情请见福建医科大学官网：https://www.fjmu.edu.cn/`,
  福建省考: `福建省2027年度考试录用公务员福州市部分机关职位补充公告
根据福建省公务员局统一部署，福州市市直及区县机关拟招录行政编制公务员45名。
报考条件：本科及以上学历，不限政治面貌，年龄35周岁以下。
报名时间：2027年01月08日至2027年01月14日，拟定笔试时间为2027年03月15日。
笔试科目为行政职业能力测验、申论，面试采用结构化面试（1:3入围）。
官方入口：https://gwykl.fujian.gov.cn/`,
  福建事业编: `福州市人社局2027年上半年事业单位公开招聘工作人员方案
福州市属及区县事业单位计划招聘事业编制工作人员120名。
报考条件：大专及以上学历（部分岗位本科及以上），不限政治面貌，年龄35周岁以下。
报名时间：2027年01月12日至2027年01月22日，拟定笔试时间为2027年03月22日。
笔试科目为综合基础知识，面试采用结构化面试（1:3入围）。
官网：https://rsj.fuzhou.gov.cn/`,
};

const SAMPLE_QUESTIONS_PASTE = `1. 高校辅导员工作的总遵循和队伍建设核心文件《普通高等学校辅导员队伍建设规定》是教育部令第（ ）号。
A. 24
B. 41
C. 43
D. 45
答案：C
解析：2017年修订实施的《普通高等学校辅导员队伍建设规定》是教育部令第43号；《普通高等学校学生管理规定》是教育部令第41号。

2. 分类：事业编综合与条例
根据《事业单位人事管理条例》，初次就业的工作人员与事业单位订立聘用合同期限3年以上的，试用期为12个月。
答案：对
解析：《事业单位人事管理条例》第十三条明确规定，初次就业3年以上聘用合同试用期为12个月。`;

function formatDateTime(iso: string | null): string {
  if (!iso) return '尚未执行';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function trackBadgeClass(track: ExamTrack): string {
  if (track === '福建省考') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (track === '福建事业编') return 'bg-teal-50 text-teal-700 border-teal-200';
  return 'bg-indigo-50 text-indigo-700 border-indigo-200';
}

export const ManageTab: React.FC<ManageTabProps> = ({
  sources,
  patrol,
  serverConnected,
  onSaveNotice,
  onImportQuestions,
  onUpdatePatrolConfig,
  onRunPatrolNow,
  onPatrolInboxAction,
  onExportBackup,
  onResetAll,
  onJumpToNotices,
  onJumpToPractice,
}) => {
  const [section, setSection] = useState<ManageSection>('patrol');
  const [toast, setToast] = useState<string | null>(null);
  const [runningPatrol, setRunningPatrol] = useState(false);
  const [sourceTrackFilter, setSourceTrackFilter] = useState<'全部' | ExamTrack>('全部');
  const [sourceQuery, setSourceQuery] = useState('');
  const [showProcessedInbox, setShowProcessedInbox] = useState(false);

  // Notice Form + Smart Parser State
  const [rawNoticeText, setRawNoticeText] = useState('');
  const today = getTodayStr();
  const [examTrack, setExamTrack] = useState<ExamTrack>('高校辅导员');
  const [school, setSchool] = useState('');
  const [title, setTitle] = useState('');
  const [city, setCity] = useState<FujianCity>('福州');
  const [tier, setTier] = useState<SchoolTier>('省属本科');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('事业编制');
  const [headcount, setHeadcount] = useState(6);
  const [education, setEducation] = useState<EducationLevel>('硕士及以上');
  const [party, setParty] = useState<PartyRequirement>('中共党员(含预备)');
  const [ageLimit, setAgeLimit] = useState(30);
  const [studentLeaderRequired, setStudentLeaderRequired] = useState(true);
  const [applyStart, setApplyStart] = useState(today);
  const [applyEnd, setApplyEnd] = useState(today);
  const [writtenExamDate, setWrittenExamDate] = useState('');
  const [writtenSubjectsText, setWrittenSubjectsText] = useState('综合基础知识, 高校辅导员专业实务');
  const [interviewFormatsText, setInterviewFormatsText] = useState('结构化面试, 案例分析');
  const [sourceUrl, setSourceUrl] = useState('https://www.fj99.org.cn/');
  const [summary, setSummary] = useState('');

  // Official Portal Fetcher State
  const [customFetchUrl, setCustomFetchUrl] = useState('');
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [fetchResult, setFetchResult] = useState<{
    sourceName: string;
    ok: boolean;
    error?: string;
    note?: string;
    links: Array<{ title: string; url: string; matchedKeywords: string[] }>;
  } | null>(null);

  // Batch Question Importer State
  const [rawQuestionsText, setRawQuestionsText] = useState('');
  const [defaultCategory, setDefaultCategory] = useState<QuestionCategory>('43号令与辅导员实务');
  const [importedNoticeBanner, setImportedNoticeBanner] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const pendingInbox = useMemo(
    () => patrol.inbox.filter((item) => item.status === 'pending'),
    [patrol.inbox],
  );
  const visibleInbox = showProcessedInbox ? patrol.inbox : pendingInbox;

  const filteredSources = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    return sources.filter((s) => {
      if (sourceTrackFilter !== '全部' && s.examTrack !== sourceTrackFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.city} ${s.tier} ${s.url} ${s.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sources, sourceTrackFilter, sourceQuery]);

  const handleParseRawNotice = () => {
    if (!rawNoticeText.trim()) return;
    const parsed = parseNoticeText(rawNoticeText);
    if (parsed.examTrack) setExamTrack(parsed.examTrack);
    if (parsed.school) setSchool(parsed.school);
    if (parsed.title) setTitle(parsed.title);
    if (parsed.city) setCity(parsed.city);
    if (parsed.tier) setTier(parsed.tier);
    if (parsed.employmentType) setEmploymentType(parsed.employmentType);
    if (parsed.headcount) setHeadcount(parsed.headcount);
    if (parsed.education) setEducation(parsed.education);
    if (parsed.party) setParty(parsed.party);
    if (parsed.ageLimit) setAgeLimit(parsed.ageLimit);
    if (parsed.studentLeaderRequired !== undefined) {
      setStudentLeaderRequired(parsed.studentLeaderRequired);
    }
    if (parsed.applyStart) setApplyStart(parsed.applyStart);
    if (parsed.applyEnd) setApplyEnd(parsed.applyEnd);
    if (parsed.writtenExamDate) setWrittenExamDate(parsed.writtenExamDate);
    if (parsed.writtenSubjects?.length) setWrittenSubjectsText(parsed.writtenSubjects.join(', '));
    if (parsed.interviewFormats?.length) setInterviewFormatsText(parsed.interviewFormats.join(', '));
    if (parsed.sourceUrl) setSourceUrl(parsed.sourceUrl);
    if (parsed.summary) setSummary(parsed.summary);
    showToast('已从公告文本自动提取分类与关键字段，请核对后保存！');
  };

  const handleSubmitNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school.trim() || !title.trim()) {
      showToast('请至少填写招录单位/高校名称和公告标题');
      return;
    }
    const notice: RecruitmentNotice = {
      id: `user-${Date.now()}`,
      examTrack,
      school: school.trim(),
      title: title.trim(),
      city,
      tier,
      employmentType,
      headcount: Number(headcount) || 1,
      education,
      party,
      ageLimit: Number(ageLimit) || 35,
      studentLeaderRequired,
      studentLeaderDetail: studentLeaderRequired
        ? '须具备高校主要学生干部经历（具体认定以官网公告为准）'
        : '不强制要求学生干部经历',
      majorRequirement: '详见原公告职位/岗位表',
      applyStart,
      applyEnd,
      writtenExamDate: writtenExamDate || undefined,
      writtenSubjects: writtenSubjectsText
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean),
      interviewFormats: interviewFormatsText
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean),
      interviewRatio: '1:3',
      sourceUrl: sourceUrl.trim() || 'https://www.fj99.org.cn/',
      highlights: [examTrack, city, employmentType, education],
      summary: summary.trim() || `${school}（${examTrack}）招考公告。`,
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    await onSaveNotice(notice);
    showToast(`已保存「${notice.school}」招考公告！`);
    setImportedNoticeBanner(`已添加[${notice.examTrack}]：${notice.school} — ${notice.title}`);
  };

  const handleConvertInboxItem = async (item: PatrolInboxItem) => {
    setExamTrack(item.examTrack);
    setCity((item.city as FujianCity) || '省直/全省');
    setSchool(item.sourceName.replace(/（.*?）/, ''));
    setTitle(item.title);
    setSourceUrl(item.url);
    if (item.examTrack === '福建省考') {
      setTier('省直/市直机关');
      setEmploymentType('公务员(行政编制)');
      setEducation('本科及以上');
      setParty('不限');
      setAgeLimit(35);
      setStudentLeaderRequired(false);
      setWrittenSubjectsText('行政职业能力测验, 申论');
    } else if (item.examTrack === '福建事业编') {
      setTier(item.city === '省直/全省' ? '省属事业单位' : '地市事业单位');
      setEmploymentType('事业编制');
      setEducation('本科及以上');
      setParty('不限');
      setAgeLimit(35);
      setStudentLeaderRequired(false);
      setWrittenSubjectsText('综合基础知识');
    } else {
      setTier('省属本科');
      setEmploymentType('事业编制');
      setEducation('硕士及以上');
      setParty('中共党员(含预备)');
      setAgeLimit(30);
      setStudentLeaderRequired(true);
      setWrittenSubjectsText('综合基础知识, 高校辅导员专业实务');
    }
    await onPatrolInboxAction(item.id, 'imported');
    setSection('notice');
    showToast('已将该巡检发现转为待录公告表单，请核对日期和人数后保存！');
  };

  const handleFetchSource = async (id: string, name: string, url: string, keywords?: string[]) => {
    if (!serverConnected) {
      setFetchResult({
        sourceName: name,
        ok: false,
        error: '当前为纯浏览器离线模式（未连接本地 Node 服务），无法代理抓取网页，请点击“打开官网”浏览后复制公告粘贴录入。',
        links: [],
      });
      return;
    }
    setFetchingId(id);
    setFetchResult(null);
    try {
      const res = await fetch('/api/sources/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, keywords }),
      });
      const json = await res.json();
      setFetchResult({
        sourceName: name,
        ok: Boolean(json.ok),
        error: json.error,
        note: json.note,
        links: Array.isArray(json.links) ? json.links : [],
      });
    } catch {
      setFetchResult({
        sourceName: name,
        ok: false,
        error: '请求本地采集服务失败，请直接打开官网查看。',
        links: [],
      });
    } finally {
      setFetchingId(null);
    }
  };

  const parsedBatch = useMemo(
    () => parseQuestionsBatch(rawQuestionsText, defaultCategory),
    [rawQuestionsText, defaultCategory],
  );

  const handleImportQuestions = async () => {
    if (parsedBatch.questions.length === 0) {
      showToast('未解析出可导入的题目，请检查格式');
      return;
    }
    await onImportQuestions(parsedBatch.questions);
    showToast(`成功导入 ${parsedBatch.questions.length} 道题目至题库！`);
    setRawQuestionsText('');
  };

  const togglePatrolSource = async (sourceId: string) => {
    const exists = patrol.config.sourceIds.includes(sourceId);
    const nextIds = exists
      ? patrol.config.sourceIds.filter((id) => id !== sourceId)
      : [...patrol.config.sourceIds, sourceId];
    await onUpdatePatrolConfig({ sourceIds: nextIds });
  };

  const selectTrackSources = async (track: ExamTrack) => {
    const trackIds = sources.filter((s) => s.examTrack === track).map((s) => s.id);
    const merged = Array.from(new Set([...patrol.config.sourceIds, ...trackIds]));
    await onUpdatePatrolConfig({ sourceIds: merged });
    showToast(`已将「${track}」全部官网加入定时巡检范围`);
  };

  return (
    <div className="space-y-3">
      {toast && (
        <div className="rounded-xl bg-emerald-600 text-white px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 shadow-md">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="grid grid-cols-2 @xl:grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200">
        {[
          { id: 'patrol' as const, label: '定时巡检', icon: Radar, badge: pendingInbox.length || undefined },
          { id: 'notice' as const, label: '公告录入/解析', icon: FilePlus2 },
          { id: 'sources' as const, label: '官网导航/采集', icon: Globe },
          { id: 'questions' as const, label: '题库导入/备份', icon: Upload },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                active ? 'bg-[#0F52BA] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    active ? 'bg-white text-[#0F52BA]' : 'bg-rose-600 text-white'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 0: SCHEDULED PATROL */}
      {section === 'patrol' && (
        <div className="space-y-3">
          {/* Patrol Status & Controls Card */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    patrol.config.enabled
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Radar className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <span>自动定时巡检引擎</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        patrol.config.enabled
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {patrol.config.enabled ? '自动巡检运行中' : '已暂停'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    后台按周期自动检查所选福建省考、事业编、高校官网新链接，新发现汇总至待确认箱
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={runningPatrol || !serverConnected}
                onClick={async () => {
                  setRunningPatrol(true);
                  try {
                    await onRunPatrolNow();
                    showToast('巡检完成，已更新最新发现与巡检日志！');
                  } finally {
                    setRunningPatrol(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0F52BA] disabled:bg-slate-300 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-800 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningPatrol ? 'animate-spin' : ''}`} />
                <span>{runningPatrol ? '正在巡检各官网…' : '立即执行巡检'}</span>
              </button>
            </div>

            {!serverConnected && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                当前未连接本地 Node 后端服务，无法在浏览器内直接发起定时网页巡检；请运行 `npm start` 或 `npm run dev` 启用定时巡检引擎。
              </div>
            )}

            <div className="grid grid-cols-1 @xl:grid-cols-3 gap-2.5 text-xs pt-1">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <span className="text-slate-600 font-medium">自动定时开关</span>
                <button
                  type="button"
                  onClick={() => onUpdatePatrolConfig({ enabled: !patrol.config.enabled })}
                  className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 transition ${
                    patrol.config.enabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-300 text-slate-700'
                  }`}
                >
                  {patrol.config.enabled ? (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>已开启（点此暂停）</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>已暂停（点此开启）</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                <span className="text-slate-600 font-medium shrink-0">巡检频率</span>
                <select
                  value={patrol.config.intervalMinutes}
                  onChange={(e) =>
                    onUpdatePatrolConfig({ intervalMinutes: Number(e.target.value) })
                  }
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value={60}>每 1 小时</option>
                  <option value={180}>每 3 小时</option>
                  <option value={360}>每 6 小时（推荐）</option>
                  <option value={720}>每 12 小时</option>
                  <option value={1440}>每天 1 次</option>
                </select>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex flex-col justify-center">
                <div className="flex items-center gap-1 text-slate-500 text-[11px]">
                  <Clock className="w-3 h-3" />
                  <span>上次：{formatDateTime(patrol.config.lastRunAt)}</span>
                </div>
                <div className="text-[#0F52BA] font-semibold text-[11px] mt-0.5">
                  下次：{patrol.config.enabled ? formatDateTime(patrol.config.nextRunAt) : '已暂停'}
                </div>
              </div>
            </div>
          </div>

          {/* Pending Discoveries Inbox + Source Scope */}
          <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
            {/* Inbox */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-slate-900 text-sm">
                  巡检新发现待确认（{pendingInbox.length}）
                </div>
                <button
                  type="button"
                  onClick={() => setShowProcessedInbox((v) => !v)}
                  className="text-xs text-[#0F52BA] font-semibold"
                >
                  {showProcessedInbox ? '仅看未处理' : `查看全部 (${patrol.inbox.length})`}
                </button>
              </div>

              {visibleInbox.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  暂无待处理新发现，可点击右上角“立即执行巡检”扫描选中官网。
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {visibleInbox.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${trackBadgeClass(item.examTrack)}`}
                          >
                            {item.examTrack}
                          </span>
                          <span className="text-[11px] text-slate-500 truncate max-w-[160px]">
                            {item.sourceName}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatDateTime(item.discoveredAt)}
                        </span>
                      </div>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-slate-900 hover:text-[#0F52BA] block leading-snug"
                      >
                        {item.title}
                      </a>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] text-slate-500">
                          命中：{item.matchedKeywords.join('、')}
                        </span>
                        {item.status === 'pending' ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleConvertInboxItem(item)}
                              className="px-2.5 py-1 rounded-lg bg-[#0F52BA] text-white text-[11px] font-semibold"
                            >
                              转为公告
                            </button>
                            <button
                              type="button"
                              onClick={() => onPatrolInboxAction(item.id, 'ignored')}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px]"
                            >
                              忽略
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200 text-slate-600">
                            {item.status === 'imported' ? '已转入公告' : '已忽略'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Source Checklist & Patrol Logs */}
            <div className="space-y-3">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 text-sm">
                    巡检网站勾选（已选 {patrol.config.sourceIds.length}/{sources.length}）
                  </div>
                  <div className="flex gap-1">
                    {(['福建省考', '福建事业编', '高校辅导员'] as const).map((tr) => (
                      <button
                        key={tr}
                        type="button"
                        onClick={() => selectTrackSources(tr)}
                        className="px-2 py-0.5 rounded bg-blue-50 text-[#0F52BA] text-[10px] font-semibold hover:bg-blue-100"
                      >
                        +{tr.replace('福建', '')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1 text-xs">
                  {sources.map((src) => {
                    const checked = patrol.config.sourceIds.includes(src.id);
                    return (
                      <label
                        key={src.id}
                        className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer hover:bg-slate-100"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePatrolSource(src.id)}
                          className="rounded border-slate-300"
                        />
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${trackBadgeClass(src.examTrack)}`}
                        >
                          {src.examTrack.replace('福建', '')}
                        </span>
                        <span className="truncate font-medium text-slate-800">{src.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-slate-900 text-sm">最近巡检记录</div>
                {patrol.logs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">尚无巡检执行日志</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                    {patrol.logs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1"
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span>
                            {formatDateTime(log.runAt)} ·{' '}
                            {log.trigger === 'auto' ? '自动巡检' : '手动巡检'}
                          </span>
                          <span className="text-[#0F52BA]">
                            查 {log.checkedCount} 站 · 新发现 {log.newFoundCount} 条
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {log.details.map((d) => (
                            <span
                              key={d.sourceId}
                              title={d.message || ''}
                              className={`px-1.5 py-0.5 rounded text-[10px] ${
                                d.status === 'ok'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : d.status === 'empty'
                                    ? 'bg-slate-200 text-slate-600'
                                    : d.status === 'blocked'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {d.sourceName.slice(0, 6)}:{' '}
                              {d.status === 'ok'
                                ? `${d.foundCount}条`
                                : d.status === 'empty'
                                  ? '无静态新链'
                                  : d.status === 'blocked'
                                    ? '受限'
                                    : d.message || '异常'}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 1: NOTICE CREATION + SMART TEXT PARSER */}
      {section === 'notice' && (
        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
          {/* Smart Paste Box */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                <Sparkles className="w-4 h-4 text-[#0F52BA]" />
                <span>智能公告正文解析</span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setRawNoticeText(SAMPLE_NOTICES.高校辅导员)}
                  className="text-[#0F52BA] font-semibold hover:underline"
                >
                  辅导员示例
                </button>
                <button
                  type="button"
                  onClick={() => setRawNoticeText(SAMPLE_NOTICES.福建省考)}
                  className="text-rose-600 font-semibold hover:underline"
                >
                  省考示例
                </button>
                <button
                  type="button"
                  onClick={() => setRawNoticeText(SAMPLE_NOTICES.福建事业编)}
                  className="text-teal-700 font-semibold hover:underline"
                >
                  事业编示例
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              从福建省考录用网、福建就业网或各高校人事处复制公告正文粘贴于此，自动识别考种（辅导员/省考/事业编）、地市、学历、党员、年龄、报名截止日及考试科目。
            </p>
            <textarea
              rows={7}
              value={rawNoticeText}
              onChange={(e) => setRawNoticeText(e.target.value)}
              placeholder="在此粘贴福建高校辅导员、福建省考或事业编招聘公告正文…"
              className="w-full p-3 rounded-xl border border-slate-200 text-xs leading-relaxed focus:outline-none focus:border-[#0F52BA]"
            />
            <button
              type="button"
              onClick={handleParseRawNotice}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-[#0F52BA] transition"
            >
              智能识别并填充右侧/下方表单
            </button>

            {importedNoticeBanner && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
                <span className="truncate">{importedNoticeBanner}</span>
                <button
                  type="button"
                  onClick={onJumpToNotices}
                  className="font-bold underline shrink-0 ml-2"
                >
                  去招考页查看
                </button>
              </div>
            )}
          </div>

          {/* Structured Notice Form */}
          <form
            onSubmit={handleSubmitNotice}
            className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs"
          >
            <div className="font-bold text-slate-900 text-sm">新增招考公告表单</div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">招考类别 *</label>
                <select
                  value={examTrack}
                  onChange={(e) => setExamTrack(e.target.value as ExamTrack)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="高校辅导员">高校辅导员</option>
                  <option value="福建省考">福建省考</option>
                  <option value="福建事业编">福建事业编</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">单位/高校名称 *</label>
                <input
                  type="text"
                  required
                  value={school}
                  onChange={(e) => setSchool(e.target.value)}
                  placeholder="如：福建医科大学"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">所在地市</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value as FujianCity)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  {(
                    [
                      '省直/全省',
                      '福州',
                      '厦门',
                      '泉州',
                      '漳州',
                      '莆田',
                      '三明',
                      '南平',
                      '龙岩',
                      '宁德',
                    ] as const
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">公告标题 *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="如：2027年公开招聘方案"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">单位层次</label>
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as SchoolTier)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  {(
                    [
                      '双一流/部属',
                      '省属本科',
                      '独立学院',
                      '民办本科',
                      '公办高职',
                      '民办高职',
                      '省直/市直机关',
                      '县乡基层/执法',
                      '省属事业单位',
                      '地市事业单位',
                    ] as const
                  ).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">编制性质</label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  {(
                    [
                      '事业编制',
                      '公务员(行政编制)',
                      '参公管理编制',
                      '控制总量/备案制',
                      '人事代理/合同制',
                    ] as const
                  ).map((emp) => (
                    <option key={emp} value={emp}>
                      {emp}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">招录人数</label>
                <input
                  type="number"
                  min={1}
                  value={headcount}
                  onChange={(e) => setHeadcount(Number(e.target.value) || 1)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">学历要求</label>
                <select
                  value={education}
                  onChange={(e) => setEducation(e.target.value as EducationLevel)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  {(['大专及以上', '本科及以上', '硕士及以上', '博士'] as const).map((ed) => (
                    <option key={ed} value={ed}>
                      {ed}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">政治面貌</label>
                <select
                  value={party}
                  onChange={(e) => setParty(e.target.value as PartyRequirement)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  {(
                    [
                      '中共党员(含预备)',
                      '中共党员(正式)',
                      '共青团员或党员',
                      '不限(党员优先)',
                      '不限',
                    ] as const
                  ).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">年龄上限</label>
                <input
                  type="number"
                  min={22}
                  max={45}
                  value={ageLimit}
                  onChange={(e) => setAgeLimit(Number(e.target.value) || 35)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">报名开始</label>
                <input
                  type="date"
                  value={applyStart}
                  onChange={(e) => setApplyStart(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">报名截止</label>
                <input
                  type="date"
                  value={applyEnd}
                  onChange={(e) => setApplyEnd(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">预计笔试日</label>
                <input
                  type="date"
                  value={writtenExamDate}
                  onChange={(e) => setWrittenExamDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="leader-req"
                type="checkbox"
                checked={studentLeaderRequired}
                onChange={(e) => setStudentLeaderRequired(e.target.checked)}
                className="rounded border-slate-300"
              />
              <label htmlFor="leader-req" className="text-slate-700 font-medium">
                硬性要求具有主要学生干部经历
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">笔试科目（逗号分隔）</label>
                <input
                  type="text"
                  value={writtenSubjectsText}
                  onChange={(e) => setWrittenSubjectsText(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">官网原文网址</label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0F52BA] text-white text-xs sm:text-sm font-semibold hover:bg-blue-800"
            >
              保存到招考列表与日历
            </button>
          </form>
        </div>
      )}

      {/* SECTION 2: OFFICIAL FUJIAN PORTALS + SINGLE-SITE LINK EXTRACTOR */}
      {section === 'sources' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['全部', '福建省考', '福建事业编', '高校辅导员'] as const).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setSourceTrackFilter(tr)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    sourceTrackFilter === tr
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {tr === '全部' ? `全部渠道 (${sources.length})` : tr}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={sourceQuery}
              onChange={(e) => setSourceQuery(e.target.value)}
              placeholder="搜学校/地市/民办/高职/平台…"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs w-full sm:w-56"
            />
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
            <div className="font-bold text-slate-900 text-sm">自定义官网网址单次采集</div>
            <p className="text-xs text-slate-500">
              输入福建公务/人社/高校人事处页面链接，尝试提取含招考关键词的公告标题与链接（多站点自动化监控请前往“定时巡检”页）。
            </p>
            <div className="flex gap-2">
              <input
                type="url"
                value={customFetchUrl}
                onChange={(e) => setCustomFetchUrl(e.target.value)}
                placeholder="https://gwykl.fujian.gov.cn/"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="button"
                disabled={!customFetchUrl.trim() || fetchingId === 'custom'}
                onClick={() => handleFetchSource('custom', '自定义网址', customFetchUrl.trim())}
                className="px-4 py-2 rounded-xl bg-[#0F52BA] disabled:bg-slate-300 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetchingId === 'custom' ? 'animate-spin' : ''}`} />
                尝试抓取
              </button>
            </div>
          </div>

          {/* Fetch Result Display */}
          {fetchResult && (
            <div className="rounded-2xl bg-white border border-blue-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-slate-900">
                  采集结果 · {fetchResult.sourceName}
                </div>
                <button
                  type="button"
                  onClick={() => setFetchResult(null)}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  收起
                </button>
              </div>
              {fetchResult.error && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  {fetchResult.error}
                </div>
              )}
              {fetchResult.note && (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  {fetchResult.note}
                </div>
              )}
              {fetchResult.links.length > 0 && (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {fetchResult.links.map((lk) => (
                    <div
                      key={lk.url + lk.title}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <a
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#0F52BA] hover:underline block truncate"
                        >
                          {lk.title}
                        </a>
                        <span className="text-[10px] text-slate-500">
                          命中关键词：{lk.matchedKeywords.join('、')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTitle(lk.title);
                          setSourceUrl(lk.url);
                          setSection('notice');
                          showToast('已填入标题与链接，请补充其余字段后保存');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium shrink-0"
                      >
                        转为公告
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Curated Fujian Portals List */}
          <div className="grid grid-cols-1 @xl:grid-cols-2 gap-2.5">
            {filteredSources.map((src) => (
              <div
                key={src.id}
                className="rounded-2xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${trackBadgeClass(src.examTrack)}`}
                    >
                      {src.examTrack}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0F52BA] text-[10px] font-semibold">
                      {src.city}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                      {src.tier}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 text-sm">{src.name}</div>
                  <p className="text-xs text-slate-500 mt-1">{src.description}</p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-1.5 px-3 rounded-xl border border-slate-200 text-slate-700 font-medium flex items-center justify-center gap-1 hover:bg-slate-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    打开官网
                  </a>
                  <button
                    type="button"
                    disabled={fetchingId === src.id}
                    onClick={() => handleFetchSource(src.id, src.name, src.url, src.keywords)}
                    className="flex-1 py-1.5 px-3 rounded-xl bg-blue-50 text-[#0F52BA] font-semibold flex items-center justify-center gap-1 hover:bg-blue-100"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${fetchingId === src.id ? 'animate-spin' : ''}`}
                    />
                    {fetchingId === src.id ? '抓取中…' : '抓取动态'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: BATCH QUESTION IMPORT & BACKUP */}
      {section === 'questions' && (
        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-slate-900 text-sm">批量导入备考题目（文本 / JSON）</div>
              <button
                type="button"
                onClick={() => setRawQuestionsText(SAMPLE_QUESTIONS_PASTE)}
                className="text-xs text-[#0F52BA] font-semibold hover:underline"
              >
                填入标准格式示例
              </button>
            </div>
            <p className="text-xs text-slate-500">
              每题之间空一行（或用 --- 分隔），可用“分类：省考行测与申论”或“分类：事业编综合与条例”按题指定科目，也可粘贴 JSON 数组。
            </p>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-600 font-semibold shrink-0">默认归属科目：</span>
              <select
                value={defaultCategory}
                onChange={(e) => setDefaultCategory(e.target.value as QuestionCategory)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
              >
                {(
                  [
                    '43号令与辅导员实务',
                    '高校思政与教育法规',
                    '省考行测与申论',
                    '事业编综合与条例',
                    '党史党建与时政',
                    '公基与职业能力',
                    '案例与简答自测',
                  ] as const
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={9}
              value={rawQuestionsText}
              onChange={(e) => setRawQuestionsText(e.target.value)}
              placeholder="粘贴题目文本或 JSON 数组…"
              className="w-full p-3 rounded-xl border border-slate-200 text-xs font-mono leading-relaxed focus:outline-none focus:border-[#0F52BA]"
            />

            {rawQuestionsText.trim() && (
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-semibold text-slate-800">
                  解析预览：识别出 {parsedBatch.questions.length} 道有效题目
                  {parsedBatch.errors.length > 0 && `，${parsedBatch.errors.length} 条格式告警`}
                </div>
                {parsedBatch.errors.map((err) => (
                  <div key={err} className="text-rose-600">
                    • {err}
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={parsedBatch.questions.length === 0}
                onClick={handleImportQuestions}
                className="flex-1 py-2.5 rounded-xl bg-[#0F52BA] disabled:bg-slate-300 text-white text-xs font-semibold"
              >
                确认导入题库 ({parsedBatch.questions.length})
              </button>
              <button
                type="button"
                onClick={onJumpToPractice}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                去刷题页
              </button>
            </div>
          </div>

          {/* Data Backup & Reset */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
            <div className="font-bold text-slate-900 text-sm">数据备份与系统维护</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              所有招考公告、巡检发现、导入试题、收藏状态、个人进度与错题记录均保存在本地浏览器缓存中；启动本地 Node 服务时，同时会实时持久化写入本地磁盘 JSON 文件。
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onExportBackup}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-800"
              >
                <Download className="w-4 h-4" />
                导出完整数据备份（JSON）
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onResetAll();
                  showToast('已恢复默认示例招考数据与标准题库');
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-100"
              >
                <RotateCcw className="w-4 h-4" />
                恢复内置默认示例数据
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
