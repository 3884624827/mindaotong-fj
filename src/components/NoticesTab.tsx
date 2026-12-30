import React, { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Flame,
  GitCompare,
  Heart,
  MapPin,
  Radar,
  Repeat,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  CandidateProfile,
  CloudFeedItem,
  CloudLiveFeed,
  EmploymentType,
  ExamTrack,
  FujianCity,
  NoticePhase,
  NoticeTrack,
  OfficialSource,
  PatrolInboxItem,
  RecruitmentNotice,
  SchoolTier,
} from '../types';
import { getCountdownLabel, getNoticePhase } from '../utils/dateUtils';
import { evaluateMatch } from '../utils/matcher';

interface NoticesTabProps {
  notices: RecruitmentNotice[];
  sources: OfficialSource[];
  cloudFeed: CloudLiveFeed | null;
  patrolInbox: PatrolInboxItem[];
  profile: CandidateProfile;
  favoriteIds: string[];
  tracks: Record<string, NoticeTrack>;
  compareIds: string[];
  onToggleFavorite: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onOpenCompare: () => void;
  onOpenDetail: (notice: RecruitmentNotice) => void;
  onOpenProfile: () => void;
  onGoToManage: () => void;
}

type NoticeViewMode = 'live' | 'rolling' | 'archive';

const EXAM_TRACKS: Array<'全部' | ExamTrack> = ['全部', '高校辅导员', '福建省考', '福建事业编'];

const CITIES: Array<'全部' | FujianCity> = [
  '全部',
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
];

const TIERS: Array<'全部' | SchoolTier> = [
  '全部',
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
];

const EMPLOYMENTS: Array<'全部' | EmploymentType> = [
  '全部',
  '事业编制',
  '公务员(行政编制)',
  '参公管理编制',
  '控制总量/备案制',
  '人事代理/合同制',
];

const PHASES: Array<'全部' | NoticePhase> = ['全部', '报名中', '即将开始', '已截止/参考'];

function trackBadgeStyle(track: ExamTrack): string {
  if (track === '福建省考') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (track === '福建事业编') return 'bg-teal-50 text-teal-700 border-teal-200';
  return 'bg-indigo-50 text-indigo-700 border-indigo-200';
}

function getNoticeMode(n: RecruitmentNotice): NoticeViewMode {
  if (n.isDemo) return 'archive';
  if (n.isRolling) return 'rolling';
  return 'live';
}

function formatCloudTimestamp(iso?: string | null): string {
  if (!iso) return '等待首次云端抓取';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const NoticesTab: React.FC<NoticesTabProps> = ({
  notices,
  sources,
  cloudFeed,
  patrolInbox,
  profile,
  favoriteIds,
  tracks,
  compareIds,
  onToggleFavorite,
  onToggleCompare,
  onOpenCompare,
  onOpenDetail,
  onOpenProfile,
  onGoToManage,
}) => {
  const [viewMode, setViewMode] = useState<NoticeViewMode>('live');
  const [search, setSearch] = useState('');
  const [trackFilter, setTrackFilter] = useState<'全部' | ExamTrack>('全部');
  const [cityFilter, setCityFilter] = useState<'全部' | FujianCity>('全部');
  const [tierFilter, setTierFilter] = useState<'全部' | SchoolTier>('全部');
  const [empFilter, setEmpFilter] = useState<'全部' | EmploymentType>('全部');
  const [phaseFilter, setPhaseFilter] = useState<'全部' | NoticePhase>('全部');
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [showAllCloudItems, setShowAllCloudItems] = useState(false);
  const [showHubDiagnostics, setShowHubDiagnostics] = useState(false);

  const coreHubs = useMemo(() => sources.filter((s) => s.isCoreHub), [sources]);

  // Merge cloud daily patrol items + local desktop patrol pending inbox items
  const combinedLiveFeedItems = useMemo<CloudFeedItem[]>(() => {
    const seen = new Set<string>();
    const list: CloudFeedItem[] = [];
    for (const item of cloudFeed?.items || []) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      list.push(item);
    }
    for (const localItem of patrolInbox) {
      if (localItem.status !== 'pending' || seen.has(localItem.url)) continue;
      seen.add(localItem.url);
      list.push({
        id: localItem.id,
        sourceId: localItem.sourceId,
        sourceName: localItem.sourceName,
        examTrack: localItem.examTrack,
        city: localItem.city,
        title: localItem.title,
        url: localItem.url,
        discoveredAt: localItem.discoveredAt,
        matchedKeywords: localItem.matchedKeywords,
      });
    }
    return list;
  }, [cloudFeed, patrolInbox]);

  const filteredCloudItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedLiveFeedItems.filter((item) => {
      if (trackFilter !== '全部' && item.examTrack !== trackFilter) return false;
      if (cityFilter !== '全部' && item.city !== cityFilter && item.city !== '省直/全省') {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.sourceName} ${item.city} ${item.examTrack}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedLiveFeedItems, trackFilter, cityFilter, search]);

  const enriched = useMemo(() => {
    return notices.map((n) => ({
      notice: n,
      mode: getNoticeMode(n),
      match: evaluateMatch(n, profile),
      countdown: getCountdownLabel(n),
      phase: getNoticePhase(n),
    }));
  }, [notices, profile]);

  const modeCounts = useMemo(() => {
    const counts: Record<NoticeViewMode, number> = { live: 0, rolling: 0, archive: 0 };
    for (const item of enriched) {
      counts[item.mode]++;
    }
    return counts;
  }, [enriched]);

  const scopedForMode = useMemo(() => {
    if (onlyFavorites) {
      return enriched.filter((x) => favoriteIds.includes(x.notice.id));
    }
    return enriched.filter((x) => x.mode === viewMode);
  }, [enriched, viewMode, onlyFavorites, favoriteIds]);

  const trackCounts = useMemo(() => {
    const counts: Record<'全部' | ExamTrack, number> = {
      全部: scopedForMode.length,
      高校辅导员: 0,
      福建省考: 0,
      福建事业编: 0,
    };
    for (const { notice } of scopedForMode) {
      counts[notice.examTrack] = (counts[notice.examTrack] || 0) + 1;
    }
    return counts;
  }, [scopedForMode]);

  const matchedCount = useMemo(
    () =>
      scopedForMode.filter(
        (x) =>
          (trackFilter === '全部' || x.notice.examTrack === trackFilter) &&
          x.match.status === 'match',
      ).length,
    [scopedForMode, trackFilter],
  );

  const scopedTotalCount = trackFilter === '全部' ? scopedForMode.length : trackCounts[trackFilter];

  const matchesSearchAndFilters = (
    item: (typeof enriched)[number],
    q: string,
    ignorePhase = false,
  ): boolean => {
    const { notice, match, phase } = item;
    if (trackFilter !== '全部' && notice.examTrack !== trackFilter) return false;
    if (cityFilter !== '全部' && notice.city !== cityFilter) return false;
    if (tierFilter !== '全部' && notice.tier !== tierFilter) return false;
    if (empFilter !== '全部' && notice.employmentType !== empFilter) return false;
    if (!ignorePhase && phaseFilter !== '全部' && phase !== phaseFilter) return false;
    if (onlyMatched && match.status === 'mismatch') return false;
    if (q) {
      const hay = [
        notice.examTrack,
        notice.school,
        notice.title,
        notice.city,
        notice.majorRequirement,
        notice.summary,
        ...notice.writtenSubjects,
        ...notice.highlights,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedForMode
      .filter((item) => matchesSearchAndFilters(item, q))
      .sort((a, b) => {
        const order: Record<NoticePhase, number> = { 报名中: 0, 即将开始: 1, '已截止/参考': 2 };
        if (order[a.phase] !== order[b.phase]) return order[a.phase] - order[b.phase];
        if (Boolean(a.notice.isRolling) !== Boolean(b.notice.isRolling)) {
          return a.notice.isRolling ? 1 : -1;
        }
        return a.notice.applyEnd.localeCompare(b.notice.applyEnd);
      });
  }, [
    scopedForMode,
    trackFilter,
    search,
    cityFilter,
    tierFilter,
    empFilter,
    phaseFilter,
    onlyMatched,
  ]);

  // Cross-tab search hints so searching any Fujian college immediately reveals matches in Rolling / Archive tabs
  const otherTabMatchCounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res: Record<NoticeViewMode, number> = { live: 0, rolling: 0, archive: 0 };
    for (const item of enriched) {
      if (matchesSearchAndFilters(item, q, true)) {
        res[item.mode]++;
      }
    }
    return res;
  }, [enriched, search, trackFilter, cityFilter, tierFilter, empFilter, onlyMatched]);

  const visibleCloudItems = showAllCloudItems
    ? filteredCloudItems
    : filteredCloudItems.slice(0, 8);

  return (
    <div className="space-y-3">
      {/* 1. Primary Mode Switcher: Live Real Notices ONLY by default; Rolling & Archive separated cleanly */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        {(
          [
            {
              id: 'live' as const,
              label: '近期真实在招',
              count: modeCounts.live + combinedLiveFeedItems.length,
              icon: Flame,
            },
            {
              id: 'rolling' as const,
              label: '常年滚动通道',
              count: modeCounts.rolling,
              icon: Repeat,
            },
            {
              id: 'archive' as const,
              label: '考情参考档案',
              count: modeCounts.archive,
              icon: Archive,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = !onlyFavorites && viewMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setOnlyFavorites(false);
                setViewMode(tab.id);
                setPhaseFilter('全部');
                setVisibleLimit(24);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-semibold transition flex flex-col sm:flex-row items-center justify-center gap-1 ${
                active
                  ? 'bg-[#0F52BA] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 2. Exam Track Category Tabs */}
      <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        {EXAM_TRACKS.map((t) => {
          const active = trackFilter === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTrackFilter(t)}
              className={`py-1.5 px-1 rounded-xl text-xs font-semibold transition text-center truncate ${
                active ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>{t === '全部' ? '全部赛道' : t.replace('福建', '')}</span>
              <span className={`ml-1 text-[10px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                ({trackCounts[t]})
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. Top Live Cloud Aggregation Feed (Displayed ONLY on '近期真实在招' so real new links sit right at the top) */}
      {viewMode === 'live' && !onlyFavorites && (
        <div className="rounded-2xl bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/60 border border-blue-200/90 p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F52BA] text-white text-[11px] font-bold">
                  <Radar className="w-3 h-3" />
                  <span>核心汇总站每日自动抓取</span>
                </span>
                <span className="text-xs font-bold text-slate-900">
                  最新发现 ({filteredCloudItems.length})
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                云端最近更新：{formatCloudTimestamp(cloudFeed?.updatedAt)}
                {cloudFeed && cloudFeed.checkedCount > 0 && (
                  <span>
                    {' '}
                    · 成功连通 {cloudFeed.reachableCount}/{cloudFeed.checkedCount} 个站点
                  </span>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowHubDiagnostics((v) => !v)}
              className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[#0F52BA] text-[11px] font-semibold hover:bg-blue-50 flex items-center gap-1 shrink-0"
            >
              <span>各总汇站连通与直达</span>
              {showHubDiagnostics ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Honest Hub Connectivity & 1-Tap Direct Jump Drawer */}
          {showHubDiagnostics && (
            <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-1.5 text-xs">
              <div className="text-[11px] text-slate-500 pb-1 border-b border-slate-100">
                GitHub 云端每日早/午/晚 3 次自动巡检。部分国内政务官网对海外机房有限制或采用动态加载，可直接点右侧「直达」在手机上打开原站核对：
              </div>
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {(cloudFeed?.hubStatuses?.length
                  ? cloudFeed.hubStatuses
                  : coreHubs.map((h) => ({
                      sourceId: h.id,
                      sourceName: h.name,
                      examTrack: h.examTrack,
                      url: h.url,
                      status: 'empty' as const,
                      foundCount: 0,
                      message: '待云端任务首次写入结果',
                    }))
                ).map((hub) => (
                  <div
                    key={hub.sourceId}
                    className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{hub.sourceName}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {hub.status === 'ok'
                          ? `已自动抓取 ${hub.foundCount} 条匹配链接`
                          : hub.message || '静态页未检出新链接'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          hub.status === 'ok'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : hub.status === 'empty'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {hub.status === 'ok'
                          ? `${hub.foundCount}条`
                          : hub.status === 'empty'
                            ? '动态/无新增'
                            : '海外受限'}
                      </span>
                      {hub.url && (
                        <a
                          href={hub.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded bg-blue-50 text-[#0F52BA] font-semibold hover:bg-blue-100 inline-flex items-center gap-0.5"
                        >
                          <span>直达</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Crawled Links List */}
          {filteredCloudItems.length > 0 ? (
            <div className="space-y-1.5">
              {visibleCloudItems.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl bg-white border border-slate-200/90 hover:border-[#0F52BA] px-3 py-2 transition group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1 mb-0.5">
                        <span
                          className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${trackBadgeStyle(item.examTrack)}`}
                        >
                          {item.examTrack}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px]">
                          {item.city}
                        </span>
                        <span className="text-[10px] text-slate-500 truncate">
                          {item.sourceName}
                        </span>
                      </div>
                      <div className="text-xs sm:text-[13px] font-semibold text-slate-900 group-hover:text-[#0F52BA] leading-snug line-clamp-2">
                        {item.title}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {item.publishedDate && (
                        <span className="text-[10px] font-semibold text-[#0F52BA] bg-blue-50 px-1.5 py-0.5 rounded">
                          {item.publishedDate}
                        </span>
                      )}
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F52BA]" />
                    </div>
                  </div>
                </a>
              ))}

              {filteredCloudItems.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllCloudItems((v) => !v)}
                  className="w-full py-1.5 rounded-xl bg-white/80 border border-blue-200 text-xs font-semibold text-[#0F52BA] hover:bg-blue-50 transition"
                >
                  {showAllCloudItems
                    ? '收起部分抓取动态'
                    : `展开全部 ${filteredCloudItems.length} 条最新抓取链接`}
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3 py-2.5 text-xs text-slate-600">
              {cloudFeed?.updatedAt
                ? '当前筛选条件下暂无匹配的自动抓取链接，可放宽筛选或点下方核心汇总站直达查看。'
                : '云端定时巡检跑完后会在此处自动置顶最新招聘链接；你也可以直接点下方福建核心汇总站一键查看原站最新列表：'}
            </div>
          )}

          {/* 1-Tap Quick Launch Bar to Core Fujian Aggregation Portals */}
          <div className="pt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-semibold text-slate-500 shrink-0">总汇直达:</span>
            {coreHubs.map((hub) => (
              <a
                key={hub.id}
                href={hub.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:border-[#0F52BA] hover:text-[#0F52BA] whitespace-nowrap inline-flex items-center gap-1 shrink-0"
              >
                <span>{hub.name.split(/[（·]/)[0].trim()}</span>
                <ExternalLink className="w-2.5 h-2.5 text-slate-400" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Mode Banner Explanation when viewing Rolling or Archive */}
      {!onlyFavorites && viewMode === 'rolling' && (
        <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
          以下为福建各民办本科、独立学院、高职及合作办学高校的<strong>真实常年/按批滚动招聘通道</strong>（含官方投递邮箱或招聘系统），招满即止。
        </div>
      )}
      {!onlyFavorites && viewMode === 'archive' && (
        <div className="rounded-xl bg-amber-50/90 border border-amber-200 px-3 py-2 text-xs text-amber-900">
          以下为全省各公办高校、福建省考及事业编的<strong>历年考情与常规报考条件档案</strong>（已从默认首页移出，仅供提前核对党员/学历/学生干部/住校门槛）。
        </div>
      )}

      {/* Search + Filter Controls */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索福建高校、地市、岗位或要求…"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-[#0F52BA]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition shrink-0 ${
              showFilters || cityFilter !== '全部' || tierFilter !== '全部' || empFilter !== '全部'
                ? 'bg-[#0F52BA] text-white border-[#0F52BA]'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>筛选</span>
          </button>
        </div>

        {/* Horizontal Quick Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {viewMode === 'live' &&
            PHASES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPhaseFilter(p)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
                  phaseFilter === p
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {p}
              </button>
            ))}
          <button
            type="button"
            onClick={() => setOnlyMatched((v) => !v)}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
              onlyMatched
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            仅看符合我 ({matchedCount}/{scopedTotalCount})
          </button>
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
              onlyFavorites
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            已收藏 ({favoriteIds.length})
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            className="px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border border-blue-200 bg-blue-50 text-[#0F52BA]"
          >
            <Sparkles className="w-3 h-3 inline mr-1" />
            调整我的条件
          </button>
          <button
            type="button"
            onClick={onGoToManage}
            className="px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border border-slate-200 bg-white text-slate-600 hover:border-blue-300"
          >
            + 粘贴新公告入库
          </button>
        </div>

        {/* Expandable Deep Filters */}
        {showFilters && (
          <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-3 text-xs">
            <div>
              <div className="font-semibold text-slate-600 mb-1.5">地市分布</div>
              <div className="flex flex-wrap gap-1.5">
                {CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCityFilter(c)}
                    className={`px-2.5 py-1 rounded-lg border transition ${
                      cityFilter === c
                        ? 'bg-blue-50 text-[#0F52BA] border-blue-300 font-semibold'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1.5">院校/单位层次</div>
              <div className="flex flex-wrap gap-1.5">
                {TIERS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`px-2.5 py-1 rounded-lg border transition ${
                      tierFilter === t
                        ? 'bg-blue-50 text-[#0F52BA] border-blue-300 font-semibold'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-600 mb-1.5">编制与用工性质</div>
              <div className="flex flex-wrap gap-1.5">
                {EMPLOYMENTS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setEmpFilter(e)}
                    className={`px-2.5 py-1 rounded-lg border transition ${
                      empFilter === e
                        ? 'bg-blue-50 text-[#0F52BA] border-blue-300 font-semibold'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Cross-Tab Search Hints when user searches a school that sits in Rolling or Archive */}
      {search.trim() && !onlyFavorites && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {viewMode !== 'live' && otherTabMatchCounts.live > 0 && (
            <button
              type="button"
              onClick={() => setViewMode('live')}
              className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-[#0F52BA] font-semibold"
            >
              在「近期真实在招」找到 {otherTabMatchCounts.live} 条 → 点击查看
            </button>
          )}
          {viewMode !== 'rolling' && otherTabMatchCounts.rolling > 0 && (
            <button
              type="button"
              onClick={() => setViewMode('rolling')}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold"
            >
              在「常年滚动通道」找到 {otherTabMatchCounts.rolling} 条 → 点击查看
            </button>
          )}
          {viewMode !== 'archive' && otherTabMatchCounts.archive > 0 && (
            <button
              type="button"
              onClick={() => setViewMode('archive')}
              className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold"
            >
              在「考情参考档案」找到 {otherTabMatchCounts.archive} 条该校报考条件 → 点击查看
            </button>
          )}
        </div>
      )}

      {/* Section Title for Structured Cards */}
      <div className="flex items-center justify-between px-0.5 pt-0.5">
        <h2 className="text-xs font-bold text-slate-700">
          {onlyFavorites
            ? `我收藏的招考与院校档案（${filtered.length}）`
            : viewMode === 'live'
              ? `已核实近期限时公告卡片（${filtered.length}）`
              : viewMode === 'rolling'
                ? `常年/滚动接收简历院校通道（${filtered.length}）`
                : `全省高校与公考历年报考条件档案（${filtered.length}）`}
        </h2>
      </div>

      {/* Notices List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-2 text-slate-500 text-sm">
          <div>当前分类下暂无匹配的公告卡片。</div>
          {!onlyFavorites && viewMode === 'live' && (
            <div className="text-xs text-slate-500">
              可查看上方<strong>核心汇总站自动抓取动态</strong>，或切换到「常年滚动通道（{otherTabMatchCounts.rolling}）」「考情参考档案（{otherTabMatchCounts.archive}）」检索目标高校。
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
            {filtered.slice(0, visibleLimit).map(({ notice, match, countdown }) => {
              const isFav = favoriteIds.includes(notice.id);
              const isCompared = compareIds.includes(notice.id);
              const track = tracks[notice.id];
              const matchBadgeCls =
                match.status === 'match'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : match.status === 'caution'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200';

              return (
                <div
                  key={notice.id}
                  className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs hover:border-blue-300 transition flex flex-col justify-between gap-2.5"
                >
                  <div>
                    {/* Top Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${trackBadgeStyle(notice.examTrack)}`}
                        >
                          {notice.examTrack}
                        </span>
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-blue-50 text-[#0F52BA] text-[11px] font-semibold">
                          <MapPin className="w-3 h-3" />
                          {notice.city}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                          {notice.employmentType}
                        </span>
                        {!notice.isDemo ? (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] border border-emerald-200 font-semibold">
                            {notice.isRolling ? '真实常年通道' : '真实在招公告'}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] border border-amber-200">
                            考情参考档案
                          </span>
                        )}
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          countdown.phase === '报名中'
                            ? countdown.urgent
                              ? 'bg-[#D9483B] text-white'
                              : 'bg-emerald-600 text-white'
                            : countdown.phase === '即将开始'
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {countdown.label}
                      </span>
                    </div>

                    {/* School & Title */}
                    <button
                      type="button"
                      onClick={() => onOpenDetail(notice)}
                      className="block text-left mt-2 w-full group"
                    >
                      <div className="font-bold text-slate-900 text-[15px] group-hover:text-[#0F52BA] transition flex items-center justify-between gap-1 min-w-0">
                        <span className="truncate">{notice.school}</span>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition" />
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                        {notice.title}
                      </div>
                    </button>

                    {/* Core Specs Grid */}
                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px] bg-slate-50/90 rounded-xl p-2 border border-slate-100">
                      <div>
                        <span className="text-slate-400 block">招考名额</span>
                        <span className="font-semibold text-slate-800">
                          {notice.headcount > 0 ? `${notice.headcount} 名` : '若干名'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">学历/年龄</span>
                        <span className="font-semibold text-slate-800">
                          {notice.education === '硕士及以上' ? '硕士+' : notice.education} · ≤
                          {notice.ageLimit}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">
                          {notice.isRolling ? '投递方式' : '报名截止'}
                        </span>
                        <span
                          className={`font-semibold ${
                            notice.isRolling ? 'text-emerald-700' : 'text-[#D9483B]'
                          }`}
                        >
                          {notice.isRolling ? '分批/滚动接收' : notice.applyEnd}
                        </span>
                      </div>
                    </div>

                    {/* Eligibility + Track Tags */}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${matchBadgeCls}`}
                      >
                        {match.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-600 border border-slate-200 text-[11px]">
                        {notice.party}
                      </span>
                      {notice.dormDutyRequired && (
                        <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 text-[11px]">
                          需住校值班
                        </span>
                      )}
                      {track && track.stage !== '未跟踪' && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-medium">
                          进度：{track.stage}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Action Bar */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(notice.id)}
                        className={`px-2.5 py-1 rounded-lg border flex items-center gap-1 transition ${
                          isFav
                            ? 'bg-rose-50 text-rose-600 border-rose-200'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`}
                        />
                        <span>{isFav ? '已收藏' : '收藏'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleCompare(notice.id)}
                        className={`px-2.5 py-1 rounded-lg border flex items-center gap-1 transition ${
                          isCompared
                            ? 'bg-blue-50 text-[#0F52BA] border-blue-300 font-semibold'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {isCompared ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <GitCompare className="w-3.5 h-3.5" />
                        )}
                        <span>{isCompared ? '已选对比' : '对比'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDetail(notice)}
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white font-medium hover:bg-[#0F52BA] transition"
                    >
                      详情与进度
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {filtered.length > visibleLimit && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + 30)}
                className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#0F52BA] hover:bg-blue-50 shadow-xs transition"
              >
                展开更多（剩余 {filtered.length - visibleLimit} 条）
              </button>
            </div>
          )}
        </>
      )}

      {/* Floating Compare Action Bar */}
      {compareIds.length > 0 && (
        <div className="sticky bottom-16 md:bottom-4 z-20 flex justify-center">
          <button
            type="button"
            onClick={onOpenCompare}
            className="px-4 py-2.5 rounded-full bg-slate-900 text-white shadow-lg border border-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-2 hover:bg-[#0F52BA] transition"
          >
            <GitCompare className="w-4 h-4" />
            <span>横向对比已选院校 ({compareIds.length}/3)</span>
          </button>
        </div>
      )}
    </div>
  );
};
