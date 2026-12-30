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

type CounselorViewTab = 'main' | 'rolling';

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
  const [viewTab, setViewTab] = useState<CounselorViewTab>('main');
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState<'全部' | FujianCity>('全部');
  const [tierFilter, setTierFilter] = useState<'全部' | SchoolTier>('全部');
  const [empFilter, setEmpFilter] = useState<'全部' | EmploymentType>('全部');
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [upcomingLimit, setUpcomingLimit] = useState(16);
  const [rollingLimit, setRollingLimit] = useState(24);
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

  // 1) Currently open timed counselor announcements (!isDemo && !isRolling)
  const openTimedList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((x) => !x.notice.isDemo && !x.notice.isRolling && matchesFilters(x, q))
      .sort((a, b) => a.notice.applyEnd.localeCompare(b.notice.applyEnd));
  }, [enriched, search, cityFilter, tierFilter, empFilter, onlyMatched]);

  // 2) Upcoming scheduled counselor schools (isDemo === true, sorted by upcomingRank / spring schedule)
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

  // 3) Year-round rolling counselor channels (!isDemo && isRolling)
  const rollingChannelsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((x) => !x.notice.isDemo && x.notice.isRolling && matchesFilters(x, q));
  }, [enriched, search, cityFilter, tierFilter, empFilter, onlyMatched]);

  // 4) Favorites view across all counselor schools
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

  const renderNoticeCard = (
    item: (typeof enriched)[number],
    cardKind: 'open' | 'upcoming' | 'rolling',
  ) => {
    const { notice, match, countdown } = item;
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

            {cardKind === 'upcoming' ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 bg-blue-600 text-white">
                {notice.expectedWindow || '预计春招报名'}
              </span>
            ) : cardKind === 'rolling' ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 bg-emerald-600 text-white">
                常年/分批接收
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
                {cardKind === 'upcoming' ? '往年常规名额' : '招考名额'}
              </span>
              <span className="font-semibold text-slate-800">
                {cardKind === 'upcoming'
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
                {cardKind === 'upcoming'
                  ? '预计报名时间'
                  : cardKind === 'rolling'
                    ? '投递方式'
                    : '报名截止'}
              </span>
              <span
                className={`font-semibold ${
                  cardKind === 'upcoming'
                    ? 'text-[#0F52BA]'
                    : cardKind === 'rolling'
                      ? 'text-emerald-700'
                      : 'text-[#D9483B]'
                }`}
              >
                {cardKind === 'upcoming'
                  ? (notice.expectedWindow || '春季3—5月').replace(/^预计\s*/, '')
                  : cardKind === 'rolling'
                    ? '邮箱/网申滚动'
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
            报考条件与详情
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Counselor-Only Top View Switcher */}
      <div className="grid grid-cols-2 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => {
            setOnlyFavorites(false);
            setViewTab('main');
          }}
          className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
            !onlyFavorites && viewTab === 'main'
              ? 'bg-[#0F52BA] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Flame className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">正在报名与即将报名高校</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setOnlyFavorites(false);
            setViewTab('rolling');
          }}
          className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
            !onlyFavorites && viewTab === 'rolling'
              ? 'bg-[#0F52BA] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Repeat className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">常年滚动收简历院校 ({rollingChannelsList.length})</span>
        </button>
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
              placeholder="搜索福建高校名称、地市或报考条件（仅限辅导员）…"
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
              {favoritesList.map((item) =>
                renderNoticeCard(
                  item,
                  item.notice.isDemo ? 'upcoming' : item.notice.isRolling ? 'rolling' : 'open',
                ),
              )}
            </div>
          )}
        </div>
      ) : viewTab === 'rolling' ? (
        /* ROLLING CHANNELS TAB */
        <div className="space-y-2.5">
          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
            以下为福建各民办本科、独立学院、高职及合作办学高校的<strong>真实常年/分批辅导员招聘通道</strong>（含官方投递邮箱或网申入口），按批次面试、招满即止。
          </div>
          {search.trim() && (openTimedList.length > 0 || upcomingSchoolsList.length > 0) && (
            <button
              type="button"
              onClick={() => setViewTab('main')}
              className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-[#0F52BA] text-xs font-semibold"
            >
              在「正在报名与即将报名高校」中找到 {openTimedList.length + upcomingSchoolsList.length}{' '}
              所匹配高校 → 点击切换
            </button>
          )}
          <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
            {rollingChannelsList
              .slice(0, rollingLimit)
              .map((item) => renderNoticeCard(item, 'rolling'))}
          </div>
          {rollingChannelsList.length > rollingLimit && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setRollingLimit((v) => v + 30)}
                className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#0F52BA] hover:bg-blue-50 shadow-xs transition"
              >
                展开全部常年招录院校（剩余 {rollingChannelsList.length - rollingLimit} 所）
              </button>
            </div>
          )}
        </div>
      ) : (
        /* DEFAULT HOMEPAGE: 1. Cloud Verified Counselor Feed -> 2. Open Counselor Notices -> 3. Upcoming Counselor Schools */
        <div className="space-y-4">
          {/* Cross-tab hint if user searched a private/vocational rolling college */}
          {search.trim() && rollingChannelsList.length > 0 && (
            <button
              type="button"
              onClick={() => setViewTab('rolling')}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold"
            >
              在「常年滚动收简历院校」中还找到 {rollingChannelsList.length} 所匹配高校 → 点击查看
            </button>
          )}

          {/* BLOCK A: Cloud Daily Auto-Crawled Counselor Announcements */}
          <div className="rounded-2xl bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/60 border border-blue-200/90 p-3.5 shadow-xs space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F52BA] text-white text-[11px] font-bold">
                    <Radar className="w-3 h-3" />
                    <span>云端每日自动巡检 · 仅限辅导员</span>
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    核实含辅导员岗公告 ({filteredCloudItems.length})
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">
                  最近云端核验：{formatCloudTimestamp(cloudFeed?.updatedAt)}
                  {cloudFeed && cloudFeed.checkedCount > 0 && (
                    <span>
                      {' '}
                      · 已自动剔除纯专任教师/教辅/企事业等非辅导员公告
                    </span>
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
                  GitHub 云端每日早/午/晚 3 次自动扫描汇总站并逐篇核验正文是否含“辅导员”岗；对海外机房超时的省内官网可点右侧「直达」在手机查看：
                </div>
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {(cloudFeed?.hubStatuses || []).map((hub) => (
                    <div
                      key={hub.sourceId}
                      className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 truncate">{hub.sourceName}</div>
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
                当前筛选下暂无新抓到的限时辅导员链接，可直接点击下方核心汇总站查看原站：
              </div>
            )}

            <div className="pt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-semibold text-slate-500 shrink-0">辅导员汇总直达:</span>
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

          {/* BLOCK B: Currently Open Timed Counselor Announcements */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#D9483B]" />
                <span>当前正在限时报名的高校辅导员（{openTimedList.length}）</span>
              </h2>
            </div>

            {openTimedList.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-5 text-center text-xs text-slate-500">
                当前筛选条件下暂无正在网报的限时高校，请查看上方自动抓取动态或下方即将开启报名高校。
              </div>
            ) : (
              <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
                {openTimedList.map((item) => renderNoticeCard(item, 'open'))}
              </div>
            )}
          </div>

          {/* BLOCK C: Upcoming Registration Fujian Universities (Listed directly below!) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-[#0F52BA]" />
                  <span>即将开启报名的福建高校（{upcomingSchoolsList.length} 所公办高校春招排期）</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  按各校历年辅导员发布批次从近到远排列（1—3月早春批 → 2—4月省属重点主力批 → 3—5月省/市统招批），提前对照条件备齐党员与学生干部证明
                </p>
              </div>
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
                    .map((item) => renderNoticeCard(item, 'upcoming'))}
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
