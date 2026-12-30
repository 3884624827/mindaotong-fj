import React, { useEffect, useState } from 'react';
import { Check, Info, X } from 'lucide-react';
import { CandidateProfile, FujianCity } from '../types';

interface ProfileModalProps {
  open: boolean;
  profile: CandidateProfile;
  onClose: () => void;
  onSave: (next: CandidateProfile) => void;
}

const ALL_CITIES: FujianCity[] = [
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

export const ProfileModal: React.FC<ProfileModalProps> = ({ open, profile, onClose, onSave }) => {
  const [draft, setDraft] = useState<CandidateProfile>(profile);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleCity = (city: FujianCity) => {
    setDraft((prev) => ({
      ...prev,
      preferredCities: prev.preferredCities.includes(city)
        ? prev.preferredCities.filter((c) => c !== city)
        : [...prev.preferredCities, city],
    }));
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900 text-base">设置个人报考条件</h2>
            <p className="text-xs text-slate-500">系统将自动匹配各高校硬性门槛与宿舍分岗名额</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-sm">
          <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 text-xs text-blue-900 flex gap-2">
            <Info className="w-4 h-4 shrink-0 text-[#0F52BA] mt-0.5" />
            <span>
              高校辅导员通常要求<strong>中共党员、硕士+及学生干部经历</strong>；福建省考与福建事业编多数岗为<strong>大专/本科起报、不限政治面貌</strong>，系统会按不同招考类别自动匹配。
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">最高学历</label>
            <div className="grid grid-cols-4 gap-2">
              {(['大专', '本科', '硕士研究生', '博士研究生'] as const).map((ed) => (
                <button
                  key={ed}
                  type="button"
                  onClick={() => setDraft({ ...draft, education: ed })}
                  className={`py-2 px-1.5 rounded-xl border text-xs font-medium transition ${
                    draft.education === ed
                      ? 'bg-[#0F52BA] text-white border-[#0F52BA]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {ed}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">政治面貌</label>
            <div className="grid grid-cols-2 gap-2">
              {(['中共正式党员', '中共预备党员', '共青团员', '群众'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDraft({ ...draft, party: p })}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition ${
                    draft.party === p
                      ? 'bg-[#0F52BA] text-white border-[#0F52BA]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">性别（分岗参考）</label>
              <div className="grid grid-cols-2 gap-2">
                {(['女', '男'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setDraft({ ...draft, gender: g })}
                    className={`py-2 rounded-xl border text-xs font-medium transition ${
                      draft.gender === g
                        ? 'bg-[#0F52BA] text-white border-[#0F52BA]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">当前周岁</label>
              <input
                type="number"
                min={18}
                max={45}
                value={draft.age}
                onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) || 25 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0F52BA]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">主要学生干部经历</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, hasStudentLeaderExp: true })}
                className={`py-2 px-3 rounded-xl border text-xs font-medium transition ${
                  draft.hasStudentLeaderExp
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                有1年以上主要学生干部经历
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, hasStudentLeaderExp: false })}
                className={`py-2 px-3 rounded-xl border text-xs font-medium transition ${
                  !draft.hasStudentLeaderExp
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                暂无主要学生干部经历
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">意向报考地市（可多选）</label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_CITIES.map((city) => {
                const selected = draft.preferredCities.includes(city);
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => toggleCity(city)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition flex items-center gap-1 ${
                      selected
                        ? 'bg-blue-50 text-[#0F52BA] border-blue-300'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    {city}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 flex gap-2 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="flex-1 py-2.5 rounded-xl bg-[#0F52BA] text-white text-sm font-semibold hover:bg-blue-800 shadow-sm"
          >
            保存并刷新匹配度
          </button>
        </div>
      </div>
    </div>
  );
};
