import type { CustomReminder, ExamTrack, NoticePhase, RecruitmentNotice } from '../types.ts';

export function getTodayStr(baseDate = new Date()): string {
  const y = baseDate.getFullYear();
  const m = String(baseDate.getMonth() + 1).padStart(2, '0');
  const d = String(baseDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDays(fromYmd: string, toYmd: string): number {
  const a = new Date(`${fromYmd}T00:00:00`);
  const b = new Date(`${toYmd}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function getNoticePhase(notice: RecruitmentNotice, todayStr = getTodayStr()): NoticePhase {
  if (notice.isRolling) return '报名中';
  if (todayStr < notice.applyStart) return '即将开始';
  if (todayStr <= notice.applyEnd) return '报名中';
  return '已截止/参考';
}

export function getCountdownLabel(
  notice: RecruitmentNotice,
  todayStr = getTodayStr(),
): { label: string; urgent: boolean; phase: NoticePhase } {
  if (notice.isRolling) {
    return {
      label: '常年/滚动投递',
      urgent: false,
      phase: '报名中',
    };
  }
  const phase = getNoticePhase(notice, todayStr);
  if (phase === '即将开始') {
    const days = diffDays(todayStr, notice.applyStart);
    return {
      label: days === 1 ? '明日开始报名' : `${days}天后开始报名`,
      urgent: days <= 3,
      phase,
    };
  }
  if (phase === '报名中') {
    const days = diffDays(todayStr, notice.applyEnd);
    if (days === 0) return { label: '今日报名截止', urgent: true, phase };
    return {
      label: `距截止剩 ${days} 天`,
      urgent: days <= 4,
      phase,
    };
  }
  return { label: '报名已截止', urgent: false, phase };
}

export function getMonthGrid(
  year: number,
  monthIndexZeroBased: number,
): Array<{ date: string; inMonth: boolean; day: number }> {
  const firstDay = new Date(year, monthIndexZeroBased, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, monthIndexZeroBased, 1 - startWeekday);
  const cells: Array<{ date: string; inMonth: boolean; day: number }> = [];
  for (let i = 0; i < 42; i++) {
    const current = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push({
      date: getTodayStr(current),
      inMonth: current.getMonth() === monthIndexZeroBased,
      day: current.getDate(),
    });
  }
  return cells;
}

export interface CalendarEventItem {
  id: string;
  date: string;
  type: 'start' | 'end' | 'exam' | 'custom';
  examTrack?: ExamTrack;
  title: string;
  subtitle: string;
  noticeId?: string;
}

export function buildCalendarEvents(
  notices: RecruitmentNotice[],
  reminders: CustomReminder[],
): CalendarEventItem[] {
  const events: CalendarEventItem[] = [];
  for (const n of notices) {
    if (n.isRolling) continue;
    events.push({
      id: `${n.id}-start`,
      date: n.applyStart,
      type: 'start',
      examTrack: n.examTrack,
      title: `[${n.examTrack}] ${n.school} · 报名开始`,
      subtitle: `${n.city} | ${n.employmentType} | 招${n.headcount}人`,
      noticeId: n.id,
    });
    events.push({
      id: `${n.id}-end`,
      date: n.applyEnd,
      type: 'end',
      examTrack: n.examTrack,
      title: `[${n.examTrack}] ${n.school} · 报名截止`,
      subtitle: `请务必于当日截止前完成网报与材料提交`,
      noticeId: n.id,
    });
    if (n.writtenExamDate) {
      events.push({
        id: `${n.id}-exam`,
        date: n.writtenExamDate,
        type: 'exam',
        examTrack: n.examTrack,
        title: `[${n.examTrack}] ${n.school} · 拟定笔试日`,
        subtitle: n.writtenSubjects.join(' / '),
        noticeId: n.id,
      });
    }
  }
  for (const r of reminders) {
    events.push({
      id: r.id,
      date: r.date,
      type: 'custom',
      title: r.title,
      subtitle: r.note || '个人备考提醒',
    });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function generateIcsContent(events: CalendarEventItem[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MinDaoTong//Fujian Exam Prep//CN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:福建公考·事业编·辅导员招考日历',
  ];

  for (const ev of events) {
    const dt = ev.date.replace(/-/g, '');
    const nextDateObj = new Date(`${ev.date}T00:00:00`);
    nextDateObj.setDate(nextDateObj.getDate() + 1);
    const dtEnd = getTodayStr(nextDateObj).replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@mindaotong.local`,
      `DTSTART;VALUE=DATE:${dt}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
      `DESCRIPTION:${escapeIcsText(ev.subtitle)}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
