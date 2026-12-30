import React from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  Compass,
  Monitor,
  Smartphone,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { CandidateProfile } from '../types';

export type ActiveTab = 'notices' | 'calendar' | 'practice' | 'manage';

interface LayoutShellProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  previewMobile: boolean;
  onTogglePreviewMobile: () => void;
  serverConnected: boolean;
  cloudUpdatedAt?: string | null;
  profile: CandidateProfile;
  onOpenProfile: () => void;
  activeNoticesCount: number;
  wrongBookCount: number;
  pendingPatrolCount: number;
  children: React.ReactNode;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeTab,
  onTabChange,
  previewMobile,
  onTogglePreviewMobile,
  serverConnected,
  cloudUpdatedAt,
  profile,
  onOpenProfile,
  activeNoticesCount,
  wrongBookCount,
  pendingPatrolCount,
  children,
}) => {
  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'notices', label: '招考', icon: Compass, badge: activeNoticesCount || undefined },
    { id: 'calendar', label: '日历', icon: CalendarDays },
    { id: 'practice', label: '刷题', icon: BookOpenCheck, badge: wrongBookCount || undefined },
    { id: 'manage', label: '维护', icon: Wrench, badge: pendingPatrolCount || undefined },
  ];

  const shellWidthClass = previewMobile
    ? 'max-w-[430px] mx-auto md:rounded-[30px] md:border-[6px] md:border-slate-800 md:shadow-2xl md:h-[calc(100vh-2rem)] overflow-hidden bg-[#F5F7FB]'
    : 'max-w-6xl mx-auto min-h-screen bg-[#F5F7FB]';

  return (
    <div
      data-preview-mobile={previewMobile ? 'true' : 'false'}
      className={`min-h-screen bg-[#E9EEF5] ${previewMobile ? 'md:py-4' : ''}`}
    >
      <div className={`relative flex flex-col ${shellWidthClass}`}>
        {/* Sticky Mini-Program Style Header */}
        <header className="sticky top-0 z-30 bg-gradient-to-r from-[#0F52BA] via-[#1558C4] to-[#1B68E0] text-white shadow-sm">
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center font-bold text-base shrink-0">
                闽
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-bold text-[16px] tracking-tight truncate">闽导通</h1>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${
                      serverConnected || cloudUpdatedAt
                        ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
                        : 'bg-white/15 text-blue-100 border border-white/25'
                    }`}
                  >
                    {serverConnected
                      ? '本地服务已同步'
                      : cloudUpdatedAt
                        ? '云端每日巡检版'
                        : '纯网页本地版'}
                  </span>
                </div>
                <p className="text-[11px] text-blue-100/90 truncate">
                  福建辅导员 · 省考 · 事业编招考备考助手
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition text-xs font-medium border border-white/20"
                title="设置个人报考条件"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span className={previewMobile ? 'hidden' : 'hidden sm:inline'}>
                  {profile.education === '硕士研究生'
                    ? '硕士'
                    : profile.education === '博士研究生'
                      ? '博士'
                      : profile.education}
                  ·{profile.party.includes('党员') ? '党员' : profile.party}
                </span>
                <span className={previewMobile ? 'inline' : 'sm:hidden'}>条件</span>
              </button>

              <button
                type="button"
                aria-label={previewMobile ? '切换为桌面宽屏视图' : '切换为小程序手机预览框'}
                onClick={() => onTogglePreviewMobile()}
                className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 transition text-xs border border-white/20"
                title={previewMobile ? '切换为桌面宽屏视图' : '切换为小程序手机预览框'}
              >
                {previewMobile ? (
                  <>
                    <Monitor className="w-3.5 h-3.5" />
                    <span>宽屏</span>
                  </>
                ) : (
                  <>
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>小程序框</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Desktop Wide Navigation Pills inside header when not mobile preview */}
          {!previewMobile && (
            <div className="hidden md:flex items-center gap-1 px-4 pb-2.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${
                      active
                        ? 'bg-white text-[#0F52BA] shadow-sm'
                        : 'text-blue-100 hover:bg-white/15'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                          active ? 'bg-blue-100 text-[#0F52BA]' : 'bg-white/20 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        {/* Scrollable Content Area */}
        <main
          className={`flex-1 px-3 sm:px-4 pt-3 ${
            previewMobile ? 'overflow-y-auto pb-20' : 'pb-24 md:pb-8'
          }`}
        >
          <div className="@container">{children}</div>
        </main>

        {/* Bottom Mini-Program TabBar (Always shown on mobile & in mobile preview frame) */}
        <nav
          className={`sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 ${
            previewMobile ? 'flex' : 'flex md:hidden'
          }`}
          style={{ paddingBottom: 'calc(0.375rem + var(--safe-bottom))' }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex-1 flex flex-col items-center justify-center py-1 rounded-xl transition ${
                  active ? 'text-[#0F52BA]' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D9483B] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] mt-0.5 ${active ? 'font-semibold' : 'font-normal'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
