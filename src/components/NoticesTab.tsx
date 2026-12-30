import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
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
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  CandidateProfile,
  CloudFeedItem,
  CloudLiveFeed,
  EmploymentType,
  FujianCity,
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

type SectionScope = 'all' | 'active' | 'upcoming';

const CITIES: Array<'全部' | FujianCity> = [
  '全部',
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
];

const EMPLOYMENTS: Array<'全部' | EmploymentType> = [
  '全部',
  '事业编制',
  '控制总量/备案制',
  '人事代理/合同制',
];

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
  const [sectionScope, setSectionScope] = useState<SectionScope>('all');
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState<'全部' | FujianCity>('全部');
  const [tierFilter, setTierFilter] = useState<'全部' | SchoolTier>('全部');
  const [empFilter, setEmpFilter] = useState<'全部' | EmploymentType>('全部');
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [activeLimit, setActiveLimit] = useState(14);
  const [upcomingLimit, setUpcomingLimit] = useState(16);
  const [showAllCloudItems, setShowAllCloudItems] = useState(false);
  const [showHubDiagnostics, setShowHubDiagnostics] = useState(false);

  const coreHubs = useMemo(() => sources.filter((s) => s.isCoreHub), [sources]);

  // Combine cloud daily verified counselor items + local desktop counselor inbox items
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
        examTrack: '高校辅导员',
        city: localItem.city,
        title: localItem.title,
        url: localItem.url,
        roleTag: '本地巡检发现',
        discoveredAt: localItem.discoveredAt,
        matchedKeywords: localItem.matchedKeywords,
      });
    }
    return list;
  }, [cloudFeed, patrolInbox]);

  const filteredCloudItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedLiveFeedItems.filter((item) => {
      if (cityFilter !== '全部' && item.city !== cityFilter && item.city !== '省直/全省') {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.sourceName} ${item.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedLiveFeedItems, cityFilter, search]);

  const enriched = useMemo(() => {
    return notices.map((n) => ({
      notice: n,
      match: evaluateMatch(n, profile),
      countdown: getCountdownLabel(n),
      phase: getNoticePhase(n),
    }));
  }, [notices, profile]);

  const matchesFilters = (item: (typeof enriched)[number], q: string): boolean => {
    const { notice, match } = item;
    if (cityFilter !== '全部' && notice.city !== cityFilter) return false;
    if (tierFilter !== '全部' && notice.tier !== tierFilter) return false;
    if (empFilter !== '全部' && notice.employmentType !== empFilter) return false;
    if (onlyMatched && match.status === 'mismatch') return false;
    if (q) {
      const hay = [
        notice.school,
        notice.title,
        notice.city,
        notice.tier,
        notice.expectedWindow || '',
        notice.applyMethod || '',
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

  // Unified Section 1: ALL currently open registration & resume-accepting colleges (!isDemo)
  // Timed deadlines come first (sorted by closest deadline), followed by active resume-accepting colleges (sorted by priority/tier)
  const activeRecruitingList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((x) => !x.notice.isDemo && matchesFilters(x, q))
      .sort((a, b) => {
        const aTimed = !a.notice.isRolling;
        const bTimed = !b.notice.isRolling;
        if (aTimed !== bTimed) return aTimed ? -1 : 1;
        if (aTimed && bTimed) {
          return a.notice.applyEnd.localeCompare(b.notice.applyEnd);
        }
        const aRank = a.notice.upcomingRank ?? (a.notice.tier === '民办高职' ? 40 : 15);
        const bRank = b.notice.upcomingRank ?? (b.notice.tier === '民办高职' ? 40 : 15);
        if (aRank !== bRank) return aRank - bRank;
        return a.notice.school.localeCompare(b.notice.school, 'zh-CN');
      });
  }, [enriched, search, cityFilter, tierFilter, empFilter, onlyMatched]);

  // Section 2 (Directly below): Upcoming scheduled public universities (isDemo === true)
  const upcomingSchoolsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((x) => x.notice.isDemo && matchesFilters(x, q))
      .sort(
        (a, b) =>
          (a.notice.upcomingRank ?? 50) - (b.notice.upcomingRank ?? 50) ||
          a.notice.school.localeCompare(b.notice.school, 'zh-CN'),
      );
  }, [enriched, search, cityFilter, tierFilter, empFilter, onlyMatched]);

  const favoritesList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((x) => favoriteIds.includes(x.notice.id) && matchesFilters(x, q));
  }, [enriched, favoriteIds, search, cityFilter, tierFilter, empFilter, onlyMatched]);

  const totalMatchedAll = useMemo(
    () => enriched.filter((x) => x.match.status === 'match').length,
    [enriched],
  );

  const visibleCloudItems = showAllCloudItems
    ? filteredCloudItems
    : filteredCloudItems.slice(0, 8);

  const renderNoticeCard = (item: (typeof enriched)[number]) => {
    const { notice, match, countdown } = item;
    const isUpcoming = Boolean(notice.isDemo);
    const isRolling = !isUpcoming && Boolean(notice.isRolling);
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
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-blue-50 text-[#0F52BA] text-[11px] font-semibold">
                <MapPin className="w-3 h-3" />
                {notice.city}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                {notice.tier}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-medium">
                {notice.employmentType}
              </span>
            </div>

            {isUpcoming ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 bg-blue-600 text-white">
                {notice.expectedWindow || '预计春招报名'}
              </span>
            ) : isRolling ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 bg-emerald-600 text-white">
                投简历中 · 招满即止
              </span>
            ) : (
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
            )}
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
            <div className="text-xs text-slate-600 mt-0.5 line-clamp-1">{notice.title}</div>
          </button>

          {/* Core Specs Grid */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px] bg-slate-50/90 rounded-xl p-2 border border-slate-100">
            <div>
              <span className="text-slate-400 block">
                {isUpcoming ? '往年常规名额' : '招考名额'}
              </span>
              <span className="font-semibold text-slate-800">
                {isUpcoming
                  ? `约 ${notice.headcount} 名`
                  : notice.headcount > 0
                    ? `${notice.headcount} 名`
                    : '若干名'}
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
                {isUpcoming ? '预计报名时间' : isRolling ? '报名状态' : '报名截止'}
              </span>
              <span
                className={`font-semibold ${
                  isUpcoming
                    ? 'text-[#0F52BA]'
                    : isRolling
                      ? 'text-emerald-700'
                      : 'text-[#D9483B]'
                }`}
              >
                {isUpcoming
                  ? (notice.expectedWindow || '春季3—5月').replace(/^预计\s*/, '')
                  : isRolling
                    ? '正在收简历(随到随审)'
                    : notice.applyEnd}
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
            {notice.studentLeaderRequired && (
              <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 text-[11px]">
                需学生干部经历
              </span>
            )}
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
              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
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
              {isCompared ? <Check className="w-3.5 h-3.5" /> : <GitCompare className="w-3.5 h-3.5" />}
              <span>{isCompared ? '已选对比' : '对比'}</span>
            </button>

            <a
              href={notice.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#0F52BA] hover:border-blue-200 inline-flex items-center gap-0.5"
            >
              <span>官网</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(notice)}
            className="px-3 py-1 rounded-lg bg-slate-900 text-white font-medium hover:bg-[#0F52BA] transition shrink-0"
          >
            投递方式与详情
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Section Scope Filter Bar */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        {(
          [
            {
              id: 'all' as const,
              label: `全部总览 (${activeRecruitingList.length + upcomingSchoolsList.length})`,
            },
            {
              id: 'active' as const,
              label: `正在报名/投简历 (${activeRecruitingList.length})`,
            },
            {
              id: 'upcoming' as const,
              label: `即将开启报名 (${upcomingSchoolsList.length})`,
            },
          ] as const
        ).map((tab) => {
          const active = !onlyFavorites && sectionScope === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setOnlyFavorites(false);
                setSectionScope(tab.id);
              }}
              className={`py-2 px-1.5 rounded-xl text-xs font-semibold transition text-center truncate ${
                active
                  ? 'bg-[#0F52BA] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 2. Search & Quick Filter Bar */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索福建高校名称、地市、投递邮箱或报考条件…"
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

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setOnlyMatched((v) => !v)}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
              onlyMatched
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            仅看符合我条件 ({totalMatchedAll}/{notices.length})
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
            已收藏院校 ({favoriteIds.length})
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            className="px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border border-blue-200 bg-blue-50 text-[#0F52BA]"
          >
            <Sparkles className="w-3 h-3 inline mr-1" />
            调整个人条件
          </button>
          <button
            type="button"
            onClick={onGoToManage}
            className="px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border border-slate-200 bg-white text-slate-600 hover:border-blue-300"
          >
            + 粘贴公众号/官网公告
          </button>
        </div>

        {showFilters && (
          <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-3 text-xs">
            <div>
              <div className="font-semibold text-slate-600 mb-1.5">高校所在地市</div>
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
              <div className="font-semibold text-slate-600 mb-1.5">高校办学层次</div>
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
              <div className="font-semibold text-slate-600 mb-1.5">辅导员编制性质</div>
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

      {/* FAVORITES VIEW */}
      {onlyFavorites ? (
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold text-slate-700 px-0.5">
            已收藏的福建高校辅导员目标院校（{favoritesList.length}）
          </h2>
          {favoritesList.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-slate-500 text-sm">
              还没有收藏的高校，点击任意高校卡片左下角「收藏」即可重点跟进。
            </div>
          ) : (
            <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
              {favoritesList.map((item) => renderNoticeCard(item))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* BLOCK A: Cloud Daily Auto-Crawled Counselor Announcements */}
          {sectionScope !== 'upcoming' && (
            <div className="rounded-2xl bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/60 border border-blue-200/90 p-3.5 shadow-xs space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F52BA] text-white text-[11px] font-bold">
                      <Radar className="w-3 h-3" />
                      <span>云端每日自动巡检 · 仅限辅导员</span>
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      最新抓取动态 ({filteredCloudItems.length})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    最近云端核验：{formatCloudTimestamp(cloudFeed?.updatedAt)}
                    {cloudFeed && cloudFeed.checkedCount > 0 && (
                      <span> · 每日早/午/晚3次自动抓取并剔除非辅导员岗位</span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHubDiagnostics((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[#0F52BA] text-[11px] font-semibold hover:bg-blue-50 flex items-center gap-1 shrink-0"
                >
                  <span>汇总站连通与直达</span>
                  {showHubDiagnostics ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showHubDiagnostics && (
                <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-1.5 text-xs">
                  <div className="text-[11px] text-slate-500 pb-1 border-b border-slate-100">
                    GitHub 云端自动扫描汇总站并逐篇核验正文是否含“辅导员”岗；对海外机房超时的省内官网可点右侧「直达」在手机查看：
                  </div>
                  <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {(cloudFeed?.hubStatuses || []).map((hub) => (
                      <div
                        key={hub.sourceId}
                        className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 truncate">
                            {hub.sourceName}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {hub.status === 'ok'
                              ? `检出 ${hub.foundCount} 条核实含辅导员公告`
                              : hub.message || '静态页无新增辅导员公告'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              hub.status === 'ok' && hub.foundCount > 0
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : hub.status === 'ok' || hub.status === 'empty'
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {hub.status === 'ok' && hub.foundCount > 0
                              ? `${hub.foundCount}条辅导员`
                              : hub.status === 'ok' || hub.status === 'empty'
                                ? '无新增'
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
                            <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                              {item.roleTag || '高校辅导员'}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px]">
                              {item.city}
                            </span>
                            {item.deadlineDate && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold">
                                截止 {item.deadlineDate}
                              </span>
                            )}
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
                        ? '收起部分动态'
                        : `展开全部 ${filteredCloudItems.length} 条辅导员最新公告`}
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3 py-2.5 text-xs text-slate-600">
                  当前筛选下暂无匹配抓取链接，可直接点击下方核心汇总站查看原站：
                </div>
              )}

              <div className="pt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                  辅导员汇总直达:
                </span>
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

          {/* BLOCK B: Unified Currently Open Registration + Resume-Accepting Schools */}
          {sectionScope !== 'upcoming' && (
            <div className="space-y-2.5">
              <div className="px-0.5">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-[#D9483B]" />
                  <span>当前正在报名与投简历的高校辅导员（{activeRecruitingList.length} 所）</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  包含写明截止日期的限时网报院校，以及正在接收邮箱/系统简历（随到随审、招满即止）的在招院校
                </p>
              </div>

              {activeRecruitingList.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-5 text-center text-xs text-slate-500">
                  当前筛选条件下暂无正在报名或接收简历的院校。
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
                    {activeRecruitingList
                      .slice(0, activeLimit)
                      .map((item) => renderNoticeCard(item))}
                  </div>
                  {activeRecruitingList.length > activeLimit && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveLimit((v) => v + 30)}
                        className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 shadow-xs transition"
                      >
                        展开其余正在接收简历的院校（含民办高职，剩余{' '}
                        {activeRecruitingList.length - activeLimit} 所）
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* BLOCK C: Upcoming Registration Fujian Universities (Listed directly below!) */}
          {sectionScope !== 'active' && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200/80">
              <div className="px-0.5">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-[#0F52BA]" />
                  <span>即将开启报名的福建高校（{upcomingSchoolsList.length} 所公办高校春招排期）</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  按各校历年辅导员发布批次从近到远排列（1—3月早春批 → 2—4月省属重点主力批 → 3—5月省/市统招批），提前备齐党员与学生干部证明
                </p>
              </div>

              {upcomingSchoolsList.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-5 text-center text-xs text-slate-500">
                  没有匹配当前筛选条件的待报名公办高校。
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
                    {upcomingSchoolsList
                      .slice(0, upcomingLimit)
                      .map((item) => renderNoticeCard(item))}
                  </div>

                  {upcomingSchoolsList.length > upcomingLimit && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setUpcomingLimit((v) => v + 40)}
                        className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#0F52BA] hover:bg-blue-50 shadow-xs transition"
                      >
                        展开其余即将报名高校（含省内公办高职，剩余{' '}
                        {upcomingSchoolsList.length - upcomingLimit} 所）
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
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
