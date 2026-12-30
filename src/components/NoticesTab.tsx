import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  GitCompare,
  Heart,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  CandidateProfile,
  EmploymentType,
  ExamTrack,
  FujianCity,
  NoticePhase,
  NoticeTrack,
  RecruitmentNotice,
  SchoolTier,
} from '../types';
import { getCountdownLabel, getNoticePhase } from '../utils/dateUtils';
import { evaluateMatch } from '../utils/matcher';

interface NoticesTabProps {
  notices: RecruitmentNotice[];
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

export const NoticesTab: React.FC<NoticesTabProps> = ({
  notices,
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
  const [search, setSearch] = useState('');
  const [trackFilter, setTrackFilter] = useState<'全部' | ExamTrack>('全部');
  const [cityFilter, setCityFilter] = useState<'全部' | FujianCity>('全部');
  const [tierFilter, setTierFilter] = useState<'全部' | SchoolTier>('全部');
  const [empFilter, setEmpFilter] = useState<'全部' | EmploymentType>('全部');
  const [phaseFilter, setPhaseFilter] = useState<'全部' | NoticePhase>('全部');
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [onlyReal, setOnlyReal] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(24);

  const trackCounts = useMemo(() => {
    const counts: Record<'全部' | ExamTrack, number> = {
      全部: notices.length,
      高校辅导员: 0,
      福建省考: 0,
      福建事业编: 0,
    };
    for (const n of notices) {
      counts[n.examTrack] = (counts[n.examTrack] || 0) + 1;
    }
    return counts;
  }, [notices]);

  const enriched = useMemo(() => {
    return notices.map((n) => ({
      notice: n,
      match: evaluateMatch(n, profile),
      countdown: getCountdownLabel(n),
      phase: getNoticePhase(n),
    }));
  }, [notices, profile]);

  const matchedCount = useMemo(
    () =>
      enriched.filter(
        (x) =>
          (trackFilter === '全部' || x.notice.examTrack === trackFilter) &&
          x.match.status === 'match',
      ).length,
    [enriched, trackFilter],
  );

  const scopedTotalCount = trackFilter === '全部' ? notices.length : trackCounts[trackFilter];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(({ notice, match, phase }) => {
        if (trackFilter !== '全部' && notice.examTrack !== trackFilter) return false;
        if (cityFilter !== '全部' && notice.city !== cityFilter) return false;
        if (tierFilter !== '全部' && notice.tier !== tierFilter) return false;
        if (empFilter !== '全部' && notice.employmentType !== empFilter) return false;
        if (phaseFilter !== '全部' && phase !== phaseFilter) return false;
        if (onlyMatched && match.status === 'mismatch') return false;
        if (onlyReal && notice.isDemo) return false;
        if (onlyFavorites && !favoriteIds.includes(notice.id)) return false;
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
      })
      .sort((a, b) => {
        const order: Record<NoticePhase, number> = { 报名中: 0, 即将开始: 1, '已截止/参考': 2 };
        if (order[a.phase] !== order[b.phase]) return order[a.phase] - order[b.phase];
        if (Boolean(a.notice.isRolling) !== Boolean(b.notice.isRolling)) {
          return a.notice.isRolling ? 1 : -1;
        }
        return a.notice.applyEnd.localeCompare(b.notice.applyEnd);
      });
  }, [
    enriched,
    trackFilter,
    search,
    cityFilter,
    tierFilter,
    empFilter,
    phaseFilter,
    onlyMatched,
    onlyReal,
    onlyFavorites,
    favoriteIds,
  ]);

  return (
    <div className="space-y-3">
      {/* Exam Track Category Tabs */}
      <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        {EXAM_TRACKS.map((t) => {
          const active = trackFilter === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTrackFilter(t)}
              className={`py-2 px-1 rounded-xl text-xs font-semibold transition text-center truncate ${
                active
                  ? 'bg-[#0F52BA] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>{t === '全部' ? '全部招考' : t.replace('福建', '')}</span>
              <span
                className={`ml-1 text-[10px] ${
                  active ? 'text-blue-100' : 'text-slate-400'
                }`}
              >
                ({trackCounts[t]})
              </span>
            </button>
          );
        })}
      </div>

      {/* Candidate Profile Match Summary Card */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 shadow-xs flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F52BA]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              当前分类匹配 {matchedCount} / {scopedTotalCount} 条招考
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1 truncate">
            {profile.education} · {profile.party} · {profile.age}岁 ·{' '}
            {profile.hasStudentLeaderExp ? '有主要学生干部经历' : '无学生干部经历'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenProfile}
          className="px-3 py-1.5 rounded-xl bg-blue-50 text-[#0F52BA] text-xs font-semibold hover:bg-blue-100 shrink-0"
        >
          调整条件
        </button>
      </div>

      {/* Reference Disclaimer Banner */}
      <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-3 py-2 text-[11px] text-amber-900 flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
          <span>
            内置标注“参考示例”的公告用于考情规律与备考模拟；实时招考红头文件请核对福建就业网及各校人事处官网，或到
            <button
              type="button"
              onClick={onGoToManage}
              className="underline font-semibold mx-0.5 text-amber-950"
            >
              维护页一键采集/粘贴录入
            </button>
            。
          </span>
        </div>
      </div>

      {/* Search + Filter Controls */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索福建高校、地市、笔试科目或要求…"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-[#0F52BA]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition shrink-0 ${
              showFilters || tierFilter !== '全部' || empFilter !== '全部'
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
          {PHASES.map((p) => (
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
            onClick={() => setOnlyReal((v) => !v)}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
              onlyReal
                ? 'bg-[#0F52BA] text-white border-[#0F52BA]'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            仅看真实/常年通道
          </button>
          <button
            type="button"
            onClick={() => setOnlyMatched((v) => !v)}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
              onlyMatched
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            仅看符合我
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
              <div className="font-semibold text-slate-600 mb-1.5">院校层次</div>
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

      {/* Notices List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-slate-500 text-sm">
          没有符合当前筛选条件的高校招考公告，可以放宽筛选条件试试。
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
                          真实渠道
                        </span>
                      ) : notice.noticeTypeLabel === '高校报考条件档案' ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] border border-slate-200">
                          报考条件档案
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] border border-amber-200">
                          考情参考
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
                    <div className="text-xs text-slate-600 mt-0.5 line-clamp-1">{notice.title}</div>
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
                        {notice.education === '硕士及以上' ? '硕士+' : notice.education} · ≤{notice.ageLimit}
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
                    <span className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${matchBadgeCls}`}>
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
                展开更多院校 / 招考（剩余 {filtered.length - visibleLimit} 条）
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
