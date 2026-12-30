import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Heart,
  Trash2,
  X,
} from 'lucide-react';
import { CandidateProfile, NoticeTrack, RecruitmentNotice, TrackStage } from '../types';
import { evaluateMatch } from '../utils/matcher';
import { getCountdownLabel } from '../utils/dateUtils';
import { ModalPortal } from './ModalPortal';

interface NoticeDetailModalProps {
  notice: RecruitmentNotice | null;
  profile: CandidateProfile;
  isFavorite: boolean;
  track?: NoticeTrack;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onUpdateTrack: (id: string, stage: TrackStage, note: string) => void;
  onJumpToPractice: () => void;
  onDeleteNotice: (id: string) => void;
}

const STAGES: TrackStage[] = ['未跟踪', '意向关注', '已网报', '待笔试', '已进面', '已完成'];

export const NoticeDetailModal: React.FC<NoticeDetailModalProps> = ({
  notice,
  profile,
  isFavorite,
  track,
  onClose,
  onToggleFavorite,
  onUpdateTrack,
  onJumpToPractice,
  onDeleteNotice,
}) => {
  const [noteInput, setNoteInput] = useState(track?.note || '');
  const [stageInput, setStageInput] = useState<TrackStage>(track?.stage || '未跟踪');

  if (!notice) return null;

  const match = evaluateMatch(notice, profile);
  const countdown = getCountdownLabel(notice);

  const handleSaveTrack = (nextStage: TrackStage, nextNote: string) => {
    setStageInput(nextStage);
    onUpdateTrack(notice.id, nextStage, nextNote);
  };

  return (
    <ModalPortal open={Boolean(notice)} onClose={onClose} maxWidthClass="sm:max-w-2xl">
      {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200">
                {notice.examTrack}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0F52BA] text-xs font-semibold">
                {notice.city} · {notice.tier}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">
                {notice.employmentType}
              </span>
              {notice.isDemo ? (
                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0F52BA] text-[11px] border border-blue-200 font-semibold">
                  即将报名 · {notice.expectedWindow || '预计春招发布'}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] border border-emerald-200 font-semibold">
                  {notice.isRolling ? '真实常年投递通道' : '真实在招公告'}
                </span>
              )}
            </div>
            <h2 className="font-bold text-slate-900 text-base leading-snug">{notice.title}</h2>
          </div>
          <button
            type="button"
            aria-label="关闭公告详情"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0 flex items-center gap-1 text-xs font-medium"
          >
            <X className="w-4 h-4" />
            <span>关闭</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
          {/* Match Card */}
          <div
            className={`p-3 rounded-xl border ${
              match.status === 'match'
                ? 'bg-emerald-50/70 border-emerald-200'
                : match.status === 'caution'
                  ? 'bg-amber-50/70 border-amber-200'
                  : 'bg-rose-50/70 border-rose-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-sm">
                {match.status === 'match' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                )}
                <span>个人条件评估：{match.label}</span>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                  countdown.urgent ? 'bg-[#D9483B] text-white' : 'bg-white/80 text-slate-700'
                }`}
              >
                {countdown.label}
              </span>
            </div>

            {match.reasons.length > 0 && (
              <ul className="text-xs text-rose-800 space-y-0.5 mb-1">
                {match.reasons.map((r) => (
                  <li key={r}>• 注意：{r}</li>
                ))}
              </ul>
            )}
            <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
              {match.passes.map((p) => (
                <span key={p}>✓ {p}</span>
              ))}
            </div>
          </div>

          {/* Key Info Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-[11px] text-slate-500">招录人数</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {notice.headcount > 0 ? `${notice.headcount} 名` : '若干名'}
                {(notice.maleCount || notice.femaleCount) && (
                  <span className="text-xs font-normal text-slate-500 ml-1">
                    ({notice.maleCount ? `男${notice.maleCount} ` : ''}
                    {notice.femaleCount ? `女${notice.femaleCount}` : ''})
                  </span>
                )}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-[11px] text-slate-500">学历与年龄</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {notice.education} · ≤{notice.ageLimit}岁
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500">政治面貌</div>
              <div className="font-bold text-slate-900 mt-0.5">{notice.party}</div>
            </div>
          </div>

          {/* Timeline */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Calendar className="w-4 h-4 text-[#0F52BA]" />
              <span>关键时间节点</span>
            </div>
            {notice.isDemo ? (
              <div className="text-xs text-[#0F52BA] font-medium pt-1 leading-relaxed">
                <strong>2027年预计报名期：{notice.expectedWindow || '春季 3月—5月'}</strong>
                <span className="block text-slate-600 font-normal mt-0.5">
                  当前尚未发布本批次具体报名截止日（按该校历年辅导员招考月份排期展示），建议提前备齐党员证明与主要学生干部证明，正式公告发出后第一时间在下方官网报名。
                </span>
              </div>
            ) : notice.isRolling ? (
              <div className="text-xs text-emerald-700 font-medium pt-1">
                本院校实行常年滚动/分批次招录（招满即止），请以官网或邮箱投递最新通知为准。
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                <div>
                  <div className="text-slate-500">报名开始</div>
                  <div className="font-semibold text-slate-900">{notice.applyStart}</div>
                </div>
                <div>
                  <div className="text-slate-500">报名截止</div>
                  <div className="font-semibold text-[#D9483B]">{notice.applyEnd}</div>
                </div>
                <div>
                  <div className="text-slate-500">预计笔试</div>
                  <div className="font-semibold text-[#0F52BA]">{notice.writtenExamDate || '以准考证为准'}</div>
                </div>
              </div>
            )}
          </div>

          {notice.applyMethod && (
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
              <div className="font-semibold mb-0.5">官方报名与简历投递方式</div>
              <div>{notice.applyMethod}</div>
            </div>
          )}

          {/* Conditions & Exam Content */}
          <div className="space-y-2.5 text-xs leading-relaxed">
            <div>
              <span className="font-semibold text-slate-700">学生干部要求：</span>
              <span className="text-slate-600">{notice.studentLeaderDetail}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">住校/值班要求：</span>
              <span className="text-slate-600">
                {notice.dormDutyRequired
                  ? '明确要求入住学生公寓/园区值班及夜间应急处置'
                  : '视具体学院、园区安排或以当次公告为准'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">专业要求：</span>
              <span className="text-slate-600">{notice.majorRequirement}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">笔试考查重点：</span>
              <span className="text-slate-800">{notice.writtenSubjects.join('、')}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">面试形式与比例：</span>
              <span className="text-slate-800">
                {notice.interviewFormats.join(' + ')}（入围比例 {notice.interviewRatio}）
              </span>
            </div>
            <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-100 text-slate-700">
              <div className="font-semibold text-slate-800 mb-1">考情备考简析</div>
              {notice.summary}
            </div>
          </div>

          {/* Personal Application Tracker */}
          <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-2.5">
            <div className="text-xs font-bold text-slate-800">我的报考进度追踪</div>
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleSaveTrack(st, noteInput)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${
                    stageInput === st
                      ? 'bg-[#0F52BA] text-white border-[#0F52BA]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="记录个人备忘（如：盖章材料进度、缴费状态、考场地点…）"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#0F52BA]"
              />
              <button
                type="button"
                onClick={() => handleSaveTrack(stageInput === '未跟踪' ? '意向关注' : stageInput, noteInput)}
                className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 shrink-0"
              >
                保存备注
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div
          className="p-3.5 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center gap-2"
          style={{ paddingBottom: 'max(0.875rem, var(--safe-bottom))' }}
        >
          <button
            type="button"
            onClick={() => onToggleFavorite(notice.id)}
            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition ${
              isFavorite
                ? 'bg-rose-50 text-rose-600 border-rose-200'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
            {isFavorite ? '已收藏' : '收藏'}
          </button>

          <a
            href={notice.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-100"
          >
            <ExternalLink className="w-4 h-4" />
            人事处官网
          </a>

          <button
            type="button"
            onClick={() => {
              onClose();
              onJumpToPractice();
            }}
            className="flex-1 py-2 px-3 rounded-xl bg-[#0F52BA] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-blue-800"
          >
            <BookOpenCheck className="w-4 h-4" />
            针对考点去刷题
          </button>

          <button
            type="button"
            onClick={() => {
              onDeleteNotice(notice.id);
              onClose();
            }}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200"
            title="移除此公告"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
    </ModalPortal>
  );
};
