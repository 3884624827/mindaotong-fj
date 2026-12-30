import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { CandidateProfile, RecruitmentNotice } from '../types';
import { evaluateMatch } from '../utils/matcher';

interface CompareModalProps {
  notices: RecruitmentNotice[];
  profile: CandidateProfile;
  onClose: () => void;
  onRemove: (id: string) => void;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  notices,
  profile,
  onClose,
  onRemove,
}) => {
  useEffect(() => {
    if (notices.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notices.length, onClose]);

  if (notices.length === 0) return null;

  const rows: Array<{ label: string; render: (n: RecruitmentNotice) => React.ReactNode }> = [
    {
      label: '条件匹配度',
      render: (n) => {
        const res = evaluateMatch(n, profile);
        const cls =
          res.status === 'match'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : res.status === 'caution'
              ? 'bg-amber-50 text-amber-700 border-amber-200'
              : 'bg-rose-50 text-rose-700 border-rose-200';
        return (
          <span className={`inline-block px-2 py-0.5 rounded-md border text-xs font-semibold ${cls}`}>
            {res.label}
          </span>
        );
      },
    },
    { label: '招考类别', render: (n) => <span className="font-semibold text-[#0F52BA]">{n.examTrack}</span> },
    { label: '城市与层次', render: (n) => `${n.city} · ${n.tier}` },
    { label: '编制/用工', render: (n) => <span className="font-medium text-slate-900">{n.employmentType}</span> },
    {
      label: '招考人数',
      render: (n) => (
        <div>
          <div className="font-semibold text-slate-900">共 {n.headcount} 人</div>
          <div className="text-[11px] text-slate-500">
            {[
              n.maleCount ? `男${n.maleCount}` : '',
              n.femaleCount ? `女${n.femaleCount}` : '',
              n.unlimitedGenderCount ? `不限${n.unlimitedGenderCount}` : '',
            ]
              .filter(Boolean)
              .join(' / ') || '详见岗位表'}
          </div>
        </div>
      ),
    },
    { label: '学历要求', render: (n) => n.education },
    { label: '政治面貌', render: (n) => n.party },
    { label: '年龄上限', render: (n) => `${n.ageLimit} 周岁以下` },
    {
      label: '学生干部经历',
      render: (n) => (n.studentLeaderRequired ? '硬性要求' : '不强制（优先）'),
    },
    {
      label: '住校值班',
      render: (n) => (n.dormDutyRequired ? '明确要求住校/值班' : '视学校/园区安排'),
    },
    {
      label: '报名时间窗',
      render: (n) => `${n.applyStart} 至 ${n.applyEnd}`,
    },
    {
      label: '预计笔试日',
      render: (n) => n.writtenExamDate || '待定',
    },
    {
      label: '笔试科目',
      render: (n) => (
        <ul className="space-y-1 text-xs">
          {n.writtenSubjects.map((s) => (
            <li key={s}>• {s}</li>
          ))}
        </ul>
      ),
    },
    {
      label: '面试形式',
      render: (n) => `${n.interviewFormats.join(' + ')}（入围 ${n.interviewRatio}）`,
    },
  ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-4xl rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900 text-base">院校报考条件横向对比</h2>
            <p className="text-xs text-slate-500">已对比 {notices.length} 所院校（最多支持 3 所）</p>
          </div>
          <button
            type="button"
            aria-label="关闭对比弹窗"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 flex items-center gap-1 text-xs font-medium"
          >
            <X className="w-4 h-4" />
            <span>关闭</span>
          </button>
        </div>

        <div className="flex-1 overflow-auto p-3 sm:p-4">
          <table className="w-full min-w-[520px] border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50">
                <th className="text-left p-2.5 border border-slate-200 w-28 text-slate-600 font-semibold">
                  对比维度
                </th>
                {notices.map((n) => (
                  <th key={n.id} className="text-left p-2.5 border border-slate-200 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#0F52BA]">{n.school}</div>
                        <div className="text-[11px] text-slate-500 font-normal mt-0.5 line-clamp-1">
                          {n.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(n.id)}
                        className="text-slate-400 hover:text-rose-600 shrink-0"
                        title="移出对比"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="odd:bg-white even:bg-slate-50/40">
                  <td className="p-2.5 border border-slate-200 font-medium text-slate-600 align-top">
                    {row.label}
                  </td>
                  {notices.map((n) => (
                    <td key={n.id} className="p-2.5 border border-slate-200 text-slate-800 align-top">
                      {row.render(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
