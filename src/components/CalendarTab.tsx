import React, { useMemo, useState } from 'react';
import {
  BellPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  Trash2,
} from 'lucide-react';
import { CustomReminder, ExamTrack, RecruitmentNotice } from '../types';
import {
  buildCalendarEvents,
  CalendarEventItem,
  generateIcsContent,
  getMonthGrid,
  getTodayStr,
} from '../utils/dateUtils';

interface CalendarTabProps {
  notices: RecruitmentNotice[];
  favoriteIds: string[];
  reminders: CustomReminder[];
  onAddReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (id: string) => void;
  onOpenNoticeById: (id: string) => void;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export const CalendarTab: React.FC<CalendarTabProps> = ({
  notices,
  favoriteIds,
  reminders,
  onAddReminder,
  onDeleteReminder,
  onOpenNoticeById,
}) => {
  const todayStr = getTodayStr();
  const [viewYear, setViewYear] = useState(() => Number(todayStr.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(todayStr.slice(5, 7)) - 1);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [trackFilter, setTrackFilter] = useState<'全部' | ExamTrack>('全部');

  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(todayStr);
  const [remNote, setRemNote] = useState('');

  const scopedNotices = useMemo(() => {
    return notices.filter((n) => {
      if (trackFilter !== '全部' && n.examTrack !== trackFilter) return false;
      if (onlyFavorites && !favoriteIds.includes(n.id)) return false;
      return true;
    });
  }, [notices, favoriteIds, onlyFavorites, trackFilter]);

  const events = useMemo(
    () => buildCalendarEvents(scopedNotices, reminders),
    [scopedNotices, reminders],
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const selectedEvents = eventsByDate.get(selectedDate) || [];
  const upcomingEvents = useMemo(
    () => events.filter((ev) => ev.date >= todayStr).slice(0, 15),
    [events, todayStr],
  );

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleExportIcs = () => {
    const content = generateIcsContent(events);
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fujian-counselor-calendar.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remDate) return;
    onAddReminder({
      id: `rem-${Date.now()}`,
      date: remDate,
      title: remTitle.trim(),
      note: remNote.trim(),
    });
    setRemTitle('');
    setRemNote('');
    setSelectedDate(remDate);
  };

  const typeBadge = (type: CalendarEventItem['type']) => {
    if (type === 'start') return { text: '报名开始', cls: 'bg-emerald-100 text-emerald-700' };
    if (type === 'end') return { text: '报名截止', cls: 'bg-rose-100 text-rose-700' };
    if (type === 'exam') return { text: '笔试日程', cls: 'bg-blue-100 text-[#0F52BA]' };
    return { text: '备考提醒', cls: 'bg-purple-100 text-purple-700' };
  };

  return (
    <div className="space-y-3">
      {/* Top Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyFavorites(false)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                !onlyFavorites ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              全部日程
            </button>
            <button
              type="button"
              onClick={() => setOnlyFavorites(true)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                onlyFavorites ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              只看已收藏 ({favoriteIds.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportIcs}
            className="px-3 py-1.5 rounded-xl bg-blue-50 text-[#0F52BA] border border-blue-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-100"
          >
            <Download className="w-3.5 h-3.5" />
            导出 .ics 手机日历
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['全部', '高校辅导员', '福建省考', '福建事业编'] as const).map((tr) => (
            <button
              key={tr}
              type="button"
              onClick={() => setTrackFilter(tr)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${
                trackFilter === tr
                  ? 'bg-[#0F52BA] text-white border-[#0F52BA]'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {tr === '全部' ? '全部分类' : tr}
            </button>
          ))}
        </div>
      </div>

      {/* Monthly Calendar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="font-bold text-slate-900 text-sm sm:text-base">
              {viewYear} 年 {viewMonth + 1} 月
            </h2>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setViewYear(Number(todayStr.slice(0, 4)));
              setViewMonth(Number(todayStr.slice(5, 7)) - 1);
              setSelectedDate(todayStr);
            }}
            className="text-xs font-semibold text-[#0F52BA] px-2.5 py-1 rounded-lg bg-blue-50"
          >
            回到今天
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-1.5">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {monthCells.map((cell) => {
            const dayEvents = eventsByDate.get(cell.date) || [];
            const isSelected = cell.date === selectedDate;
            const isToday = cell.date === todayStr;
            const hasEnd = dayEvents.some((e) => e.type === 'end');
            const hasExam = dayEvents.some((e) => e.type === 'exam');
            const hasStart = dayEvents.some((e) => e.type === 'start');
            const hasCustom = dayEvents.some((e) => e.type === 'custom');

            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => {
                  setSelectedDate(cell.date);
                  setRemDate(cell.date);
                }}
                className={`h-11 sm:h-12 rounded-xl flex flex-col items-center justify-center relative transition border ${
                  isSelected
                    ? 'bg-[#0F52BA] text-white border-[#0F52BA] font-bold shadow-xs'
                    : isToday
                      ? 'bg-blue-50/80 text-[#0F52BA] border-blue-300 font-semibold'
                      : cell.inMonth
                        ? 'bg-white text-slate-800 border-transparent hover:bg-slate-50'
                        : 'bg-slate-50/40 text-slate-300 border-transparent'
                }`}
              >
                <span className="text-xs leading-none">{cell.day}</span>
                {dayEvents.length > 0 && (
                  <div className="flex items-center gap-0.5 mt-1">
                    {hasEnd && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
                    {hasExam && <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />}
                    {hasStart && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                    {hasCustom && <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> 报名开始
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> 报名截止
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-500" /> 笔试日
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-purple-500" /> 个人备考提醒
          </span>
        </div>
      </div>

      {/* Selected Day Events + Add Custom Reminder */}
      <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5">
          <div className="font-bold text-slate-900 text-sm">
            {selectedDate} 当日安排（{selectedEvents.length}）
          </div>
          {selectedEvents.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">当日暂无招考或备考提醒</p>
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((ev) => {
                const badge = typeBadge(ev.type);
                return (
                  <div
                    key={ev.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${badge.cls}`}>
                        {badge.text}
                      </span>
                      <div className="font-semibold text-xs text-slate-900 mt-1">{ev.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{ev.subtitle}</div>
                    </div>
                    {ev.noticeId ? (
                      <button
                        type="button"
                        onClick={() => onOpenNoticeById(ev.noticeId!)}
                        className="text-[11px] font-semibold text-[#0F52BA] shrink-0"
                      >
                        查看
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onDeleteReminder(ev.id)}
                        className="text-slate-400 hover:text-rose-600 shrink-0"
                        title="删除提醒"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Custom Reminder Form */}
          <form onSubmit={handleCreateReminder} className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <BellPlus className="w-3.5 h-3.5 text-purple-600" />
              <span>新增个人备考提醒</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="提醒事项（如打印准考证）"
                className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={remNote}
                onChange={(e) => setRemNote(e.target.value)}
                placeholder="备注说明（可选）"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700 shrink-0"
              >
                添加提醒
              </button>
            </div>
          </form>
        </div>

        {/* Upcoming Agenda */}
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5">
          <div className="font-bold text-slate-900 text-sm">近期关键招考时间轴</div>
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {upcomingEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">暂无后续日程</p>
            ) : (
              upcomingEvents.map((ev) => {
                const badge = typeBadge(ev.type);
                return (
                  <div
                    key={ev.id}
                    className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-slate-50 border border-slate-100"
                  >
                    <div className="text-[11px] font-mono font-semibold text-slate-600 shrink-0 pt-0.5">
                      {ev.date.slice(5)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${badge.cls}`}>
                          {badge.text}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate">{ev.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">{ev.subtitle}</div>
                    </div>
                    {ev.noticeId && (
                      <button
                        type="button"
                        onClick={() => onOpenNoticeById(ev.noticeId!)}
                        className="text-[11px] text-[#0F52BA] font-semibold shrink-0"
                      >
                        详情
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
