import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileWarning,
  Flag,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  ExamTrack,
  MockExamRecord,
  Question,
  QuestionCategory,
  UserProgress,
} from '../types';
import { getTodayStr } from '../utils/dateUtils';

interface PracticeTabProps {
  questions: Question[];
  progress: UserProgress;
  onRecordAnswer: (questionId: string, answer: string, isCorrect: boolean) => void;
  onToggleFavoriteQuestion: (questionId: string) => void;
  onMarkMastered: (questionId: string, mastered: boolean) => void;
  onSaveMockRecord: (record: MockExamRecord) => void;
}

type PracticeMode = 'topic' | 'recite' | 'mock' | 'errorbook';
type TopicScope = 'all' | 'unanswered' | 'wrong';
type QuestionTrackFilter = '全部' | ExamTrack | '通用公共';

const TRACK_FILTERS: QuestionTrackFilter[] = ['全部', '高校辅导员', '福建省考', '福建事业编', '通用公共'];

const CATEGORIES: Array<'全部' | QuestionCategory> = [
  '全部',
  '43号令与辅导员实务',
  '高校思政与教育法规',
  '省考行测与申论',
  '事业编综合与条例',
  '党史党建与时政',
  '公基与职业能力',
  '案例与简答自测',
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PracticeTab: React.FC<PracticeTabProps> = ({
  questions,
  progress,
  onRecordAnswer,
  onToggleFavoriteQuestion,
  onMarkMastered,
  onSaveMockRecord,
}) => {
  const [mode, setMode] = useState<PracticeMode>('topic');
  const [trackFilter, setTrackFilter] = useState<QuestionTrackFilter>('全部');
  const [category, setCategory] = useState<'全部' | QuestionCategory>('全部');
  const [topicScope, setTopicScope] = useState<TopicScope>('all');
  const [qIndex, setQIndex] = useState(0);

  // Interactive per-question UI state
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [caseDraft, setCaseDraft] = useState('');
  const [submittedCurrent, setSubmittedCurrent] = useState(false);

  // Errorbook sub-tab
  const [bookView, setBookView] = useState<'wrong' | 'favorites'>('wrong');

  // Mock Exam state
  const [mockStage, setMockStage] = useState<'setup' | 'running' | 'result'>('setup');
  const [mockPresetCount, setMockPresetCount] = useState(10);
  const [mockMinutes, setMockMinutes] = useState(10);
  const [mockQuestions, setMockQuestions] = useState<Question[]>([]);
  const [mockIdx, setMockIdx] = useState(0);
  const [mockAnswers, setMockAnswers] = useState<Record<string, string>>({});
  const [mockFlagged, setMockFlagged] = useState<Record<string, boolean>>({});
  const [mockSecondsLeft, setMockSecondsLeft] = useState(0);
  const [mockShowCard, setMockShowCard] = useState(false);
  const [lastMockSummary, setLastMockSummary] = useState<{
    score: number;
    correct: number;
    total: number;
    durationSec: number;
  } | null>(null);

  // Overall Stats
  const stats = useMemo(() => {
    const entries = Object.values(progress.answeredQuestions);
    const totalAnswered = entries.length;
    const totalCorrect = entries.filter((e) => e.isCorrect).length;
    const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
    const activeWrongIds = Object.entries(progress.answeredQuestions)
      .filter(([, v]) => v.wrongCount > 0 && !v.mastered)
      .map(([id]) => id);
    return {
      totalAnswered,
      accuracy,
      wrongCount: activeWrongIds.length,
      activeWrongIds,
      favCount: progress.favoriteQuestionIds.length,
      studyDays: progress.studyDays.length,
    };
  }, [progress]);

  // Filtered list for Topic / Recite
  const topicQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (trackFilter !== '全部' && q.examTrack !== trackFilter) return false;
      if (category !== '全部' && q.category !== category) return false;
      const attempt = progress.answeredQuestions[q.id];
      if (topicScope === 'unanswered' && attempt) return false;
      if (topicScope === 'wrong' && (!attempt || attempt.wrongCount === 0 || attempt.mastered)) {
        return false;
      }
      return true;
    });
  }, [questions, trackFilter, category, topicScope, progress.answeredQuestions]);

  // Filtered list for Error Book / Favorites
  const bookQuestions = useMemo(() => {
    if (bookView === 'wrong') {
      return questions.filter((q) => stats.activeWrongIds.includes(q.id));
    }
    return questions.filter((q) => progress.favoriteQuestionIds.includes(q.id));
  }, [questions, bookView, stats.activeWrongIds, progress.favoriteQuestionIds]);

  const activeList = mode === 'errorbook' ? bookQuestions : topicQuestions;
  const safeIndex = activeList.length > 0 ? Math.min(qIndex, activeList.length - 1) : 0;
  const currentQuestion = activeList[safeIndex];

  useEffect(() => {
    setSelectedLetters([]);
    setCaseDraft('');
    setSubmittedCurrent(false);
  }, [currentQuestion?.id, mode, trackFilter, category, topicScope, bookView]);

  // Mock Exam Countdown Timer
  useEffect(() => {
    if (mockStage !== 'running') return;
    if (mockSecondsLeft <= 0) {
      finishMockExam();
      return;
    }
    const timer = window.setInterval(() => {
      setMockSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockStage, mockSecondsLeft]);

  const handleSelectOption = (letter: string, q: Question) => {
    if (submittedCurrent) return;
    if (q.type === 'multi') {
      setSelectedLetters((prev) =>
        prev.includes(letter) ? prev.filter((x) => x !== letter) : [...prev, letter].sort(),
      );
      return;
    }
    // Single or Judge submits immediately for crisp mobile feel
    const chosen = letter;
    setSelectedLetters([chosen]);
    setSubmittedCurrent(true);
    const isCorrect = chosen === q.answer;
    onRecordAnswer(q.id, chosen, isCorrect);
  };

  const handleSubmitMulti = (q: Question) => {
    if (selectedLetters.length === 0) return;
    const chosen = [...selectedLetters].sort().join('');
    setSubmittedCurrent(true);
    const isCorrect = chosen === q.answer;
    onRecordAnswer(q.id, chosen, isCorrect);
  };

  const handleRevealCase = (q: Question, selfMastered?: boolean) => {
    setSubmittedCurrent(true);
    if (selfMastered !== undefined) {
      onRecordAnswer(q.id, caseDraft || '已自测作答', selfMastered);
    }
  };

  // Mock Exam Controls
  const startMockExam = () => {
    const objectivePool = questions.filter((q) => {
      if (q.type === 'case') return false;
      if (trackFilter === '全部') return true;
      if (trackFilter === '通用公共') return q.examTrack === '通用公共';
      return q.examTrack === trackFilter || q.examTrack === '通用公共';
    });
    const shuffled = [...objectivePool].sort(() => Math.random() - 0.5);
    const picked = shuffled.slice(0, Math.min(mockPresetCount, shuffled.length));
    setMockQuestions(picked);
    setMockIdx(0);
    setMockAnswers({});
    setMockFlagged({});
    setMockSecondsLeft(mockMinutes * 60);
    setMockShowCard(false);
    setMockStage('running');
  };

  const finishMockExam = () => {
    let correct = 0;
    for (const q of mockQuestions) {
      const userAns = mockAnswers[q.id] || '';
      const isOk = userAns === q.answer;
      if (isOk) correct++;
      if (userAns) {
        onRecordAnswer(q.id, userAns, isOk);
      } else {
        onRecordAnswer(q.id, '未作答', false);
      }
    }
    const total = mockQuestions.length;
    const score = total > 0 ? Math.round((correct / total) * 100) : 0;
    const usedSec = Math.max(1, mockMinutes * 60 - mockSecondsLeft);
    setLastMockSummary({ score, correct, total, durationSec: usedSec });
    onSaveMockRecord({
      id: `mock-${Date.now()}`,
      finishedAt: getTodayStr(),
      title: `${trackFilter === '全部' ? '福建综合' : trackFilter}模拟考（${total}题）`,
      score,
      totalScore: 100,
      correctCount: correct,
      totalCount: total,
      durationSec: usedSec,
    });
    setMockStage('result');
  };

  const toggleMockAnswer = (q: Question, letter: string) => {
    setMockAnswers((prev) => {
      if (q.type === 'multi') {
        const cur = (prev[q.id] || '').split('').filter(Boolean);
        const next = cur.includes(letter) ? cur.filter((x) => x !== letter) : [...cur, letter];
        return { ...prev, [q.id]: next.sort().join('') };
      }
      return { ...prev, [q.id]: letter };
    });
  };

  const renderInteractiveQuestion = (q: Question, inErrorBook = false) => {
    const isFav = progress.favoriteQuestionIds.includes(q.id);
    const attempt = progress.answeredQuestions[q.id];
    const userAns = selectedLetters.join('');
    const isCorrect = submittedCurrent && userAns === q.answer;

    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3.5">
        {/* Question Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0F52BA] text-[11px] font-semibold">
              {q.type === 'single'
                ? '单选题'
                : q.type === 'multi'
                  ? '多选题'
                  : q.type === 'judge'
                    ? '判断题'
                    : '案例/简答'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px]">
              {q.category}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[11px]">
              {q.difficulty}
            </span>
            {attempt && attempt.wrongCount > 0 && !attempt.mastered && (
              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-medium">
                错 {attempt.wrongCount} 次
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onToggleFavoriteQuestion(q.id)}
            className={`p-1.5 rounded-lg border transition ${
              isFav
                ? 'bg-amber-50 text-amber-600 border-amber-200'
                : 'bg-white text-slate-400 border-slate-200 hover:text-slate-600'
            }`}
            title={isFav ? '取消收藏' : '收藏本题'}
          >
            <Bookmark className={`w-4 h-4 ${isFav ? 'fill-amber-500 text-amber-500' : ''}`} />
          </button>
        </div>

        {/* Stem */}
        <div className="text-[15px] font-medium text-slate-900 leading-relaxed">{q.stem}</div>

        {/* Options / Answer Area */}
        {q.type === 'case' ? (
          <div className="space-y-2.5">
            <textarea
              rows={4}
              value={caseDraft}
              onChange={(e) => setCaseDraft(e.target.value)}
              placeholder="在此输入你的作答关键词或思路（例如：控局稳情绪 → 排查核实 → 谈心育人 → 家校联动 → 长效机制），然后点击查看参考要点…"
              className="w-full p-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#0F52BA]"
            />
            {!submittedCurrent ? (
              <button
                type="button"
                onClick={() => handleRevealCase(q)}
                className="w-full py-2.5 rounded-xl bg-[#0F52BA] text-white text-xs sm:text-sm font-semibold hover:bg-blue-800"
              >
                查看参考得分要点与解析
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onRecordAnswer(q.id, caseDraft || '已自测', true)}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  自评：要点已掌握
                </button>
                <button
                  type="button"
                  onClick={() => onRecordAnswer(q.id, caseDraft || '待加强', false)}
                  className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                >
                  自评：加入错题强化
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {(q.type === 'judge' ? ['对', '错'] : q.options || []).map((optText, idx) => {
              const letter = q.type === 'judge' ? optText : OPTION_LETTERS[idx];
              const isSelected = selectedLetters.includes(letter);
              const isAnswerLetter = q.answer.includes(letter);

              let cls = 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100';
              if (submittedCurrent) {
                if (isAnswerLetter) {
                  cls = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-medium';
                } else if (isSelected && !isAnswerLetter) {
                  cls = 'bg-rose-50 border-rose-500 text-rose-900';
                } else {
                  cls = 'bg-slate-50 border-slate-200 text-slate-400';
                }
              } else if (isSelected) {
                cls = 'bg-blue-50 border-[#0F52BA] text-[#0F52BA] font-medium';
              }

              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => handleSelectOption(letter, q)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-sm transition flex items-start gap-2.5 ${cls}`}
                >
                  <span className="font-bold shrink-0">{q.type === 'judge' ? '' : `${letter}.`}</span>
                  <span className="flex-1">{optText}</span>
                  {submittedCurrent && isAnswerLetter && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  {submittedCurrent && isSelected && !isAnswerLetter && (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}

            {q.type === 'multi' && !submittedCurrent && (
              <button
                type="button"
                disabled={selectedLetters.length === 0}
                onClick={() => handleSubmitMulti(q)}
                className="w-full py-2.5 rounded-xl bg-[#0F52BA] disabled:bg-slate-300 text-white text-xs sm:text-sm font-semibold transition"
              >
                确认多选答案（已选 {selectedLetters.join('') || '无'}）
              </button>
            )}
          </div>
        )}

        {/* Result & Policy Explanation */}
        {submittedCurrent && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs leading-relaxed">
            {q.type !== 'case' ? (
              <div className="flex items-center justify-between">
                <span className={`font-bold text-sm ${isCorrect ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {isCorrect ? '回答正确！' : `回答有误，你的选择：${userAns}`}
                </span>
                <span className="font-bold text-slate-800">正确答案：{q.answer}</span>
              </div>
            ) : (
              <div>
                <div className="font-bold text-[#0F52BA] mb-1">参考得分要点</div>
                <div className="text-slate-800 whitespace-pre-line">{q.answer}</div>
              </div>
            )}

            <div className="pt-1.5 border-t border-slate-200/80 text-slate-700">
              <span className="font-semibold text-slate-900">详细解析：</span>
              {q.analysis}
            </div>

            {q.reference && (
              <div className="text-[11px] text-[#0F52BA] font-medium">
                依据出处：{q.reference}
              </div>
            )}
          </div>
        )}

        {/* Footer Navigation */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={safeIndex <= 0}
            onClick={() => setQIndex((i) => Math.max(0, i - 1))}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium disabled:opacity-40 flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            上一题
          </button>

          <div className="flex items-center gap-2">
            {inErrorBook && bookView === 'wrong' && (
              <button
                type="button"
                onClick={() => onMarkMastered(q.id, true)}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
              >
                标为已掌握
              </button>
            )}
            <span className="text-xs text-slate-500 font-mono">
              {safeIndex + 1} / {activeList.length}
            </span>
          </div>

          <button
            type="button"
            disabled={safeIndex >= activeList.length - 1}
            onClick={() => setQIndex((i) => Math.min(activeList.length - 1, i + 1))}
            className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium disabled:opacity-40 flex items-center gap-1"
          >
            下一题
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Study Progress Summary Card */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-[#0F3778] text-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-xs text-blue-200">福建辅导员 · 省考 · 事业编冲刺看板</div>
            <div className="font-bold text-base mt-0.5">题库共 {questions.length} 题</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-blue-200">累计打卡</div>
            <div className="font-bold text-base">{stats.studyDays} 天</div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center bg-white/10 rounded-xl p-2.5 backdrop-blur-xs">
          <div>
            <div className="text-base font-bold">{stats.totalAnswered}</div>
            <div className="text-[11px] text-blue-100">已刷题数</div>
          </div>
          <div>
            <div className="text-base font-bold">{stats.accuracy}%</div>
            <div className="text-[11px] text-blue-100">正确率</div>
          </div>
          <div>
            <div className="text-base font-bold text-rose-300">{stats.wrongCount}</div>
            <div className="text-[11px] text-blue-100">待清错题</div>
          </div>
          <div>
            <div className="text-base font-bold text-amber-300">{stats.favCount}</div>
            <div className="text-[11px] text-blue-100">收藏题目</div>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200">
        {[
          { id: 'topic' as const, label: '专项刷题', icon: Layers },
          { id: 'recite' as const, label: '背题模式', icon: BookOpen },
          { id: 'mock' as const, label: '模拟考场', icon: Award },
          { id: 'errorbook' as const, label: '错题/收藏', icon: FileWarning },
        ].map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode(item.id);
                setQIndex(0);
              }}
              className={`py-2 px-1 rounded-xl text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition ${
                active ? 'bg-[#0F52BA] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Exam Track Filter Bar */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {TRACK_FILTERS.map((tr) => (
          <button
            key={tr}
            type="button"
            onClick={() => {
              setTrackFilter(tr);
              setCategory('全部');
              setQIndex(0);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
              trackFilter === tr
                ? 'bg-[#0F52BA] text-white border-[#0F52BA] shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tr === '全部' ? '全部考种题库' : tr}
          </button>
        ))}
      </div>

      {/* Category Filter Bar for Topic & Recite */}
      {(mode === 'topic' || mode === 'recite') && (
        <div className="space-y-2">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setQIndex(0);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition ${
                  category === cat
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {mode === 'topic' && (
            <div className="flex items-center gap-2 text-xs">
              {[
                { id: 'all' as const, label: '全部题目' },
                { id: 'unanswered' as const, label: '只刷未做' },
                { id: 'wrong' as const, label: '错题重练' },
              ].map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setTopicScope(sc.id);
                    setQIndex(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg border transition ${
                    topicScope === sc.id
                      ? 'bg-blue-50 text-[#0F52BA] border-blue-300 font-semibold'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
              <span className="ml-auto text-slate-400">共 {topicQuestions.length} 题</span>
            </div>
          )}
        </div>
      )}

      {/* MODE 1: TOPIC PRACTICE */}
      {mode === 'topic' && (
        <div>
          {currentQuestion ? (
            renderInteractiveQuestion(currentQuestion)
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              当前筛选范围暂无题目（若全部刷完或错题已清零，可切换为“全部题目”复习）。
            </div>
          )}
        </div>
      )}

      {/* MODE 2: RECITE MODE */}
      {mode === 'recite' && (
        <div className="space-y-3">
          {topicQuestions.map((q, idx) => (
            <div key={q.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-[#0F52BA]">#{idx + 1}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{q.category}</span>
                  {q.sourceTag && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700">{q.sourceTag}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFavoriteQuestion(q.id)}
                  className="text-slate-400 hover:text-amber-500"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      progress.favoriteQuestionIds.includes(q.id) ? 'fill-amber-500 text-amber-500' : ''
                    }`}
                  />
                </button>
              </div>
              <div className="text-sm font-semibold text-slate-900 leading-relaxed">{q.stem}</div>
              {q.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {q.options.map((opt, oIdx) => {
                    const letter = OPTION_LETTERS[oIdx];
                    const isAns = q.answer.includes(letter);
                    return (
                      <div
                        key={letter}
                        className={`px-2.5 py-1.5 rounded-lg border ${
                          isAns
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                            : 'bg-slate-50 border-slate-100 text-slate-600'
                        }`}
                      >
                        {letter}. {opt}
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-100 text-xs text-slate-700 leading-relaxed">
                <div className="font-bold text-[#0F52BA] mb-1">答案：{q.answer}</div>
                <div>{q.analysis}</div>
                {q.reference && <div className="text-[11px] text-blue-700 mt-1">出处：{q.reference}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODE 3: MOCK EXAM */}
      {mode === 'mock' && (
        <div className="space-y-3">
          {mockStage === 'setup' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#0F52BA]" />
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">全真计时模拟考场</h3>
                  <p className="text-xs text-slate-500">随机抽取客观题组卷，交卷后自动统计得分并同步错题本</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { count: 10, mins: 10, label: '10题快测', desc: '10分钟' },
                  { count: 20, mins: 25, label: '20题进阶', desc: '25分钟' },
                  { count: 35, mins: 45, label: '35题冲刺', desc: '45分钟' },
                ].map((preset) => (
                  <button
                    key={preset.count}
                    type="button"
                    onClick={() => {
                      setMockPresetCount(preset.count);
                      setMockMinutes(preset.mins);
                    }}
                    className={`p-3 rounded-xl border text-center transition ${
                      mockPresetCount === preset.count
                        ? 'bg-blue-50 border-[#0F52BA] text-[#0F52BA]'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="font-bold text-sm">{preset.label}</div>
                    <div className="text-[11px] opacity-80 mt-0.5">{preset.desc}</div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={startMockExam}
                className="w-full py-3 rounded-xl bg-[#0F52BA] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-blue-800"
              >
                <Play className="w-4 h-4" />
                开始模拟考试（{mockPresetCount}题 / {mockMinutes}分钟）
              </button>

              {progress.mockHistory.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">历史模考成绩记录</div>
                  <div className="space-y-1.5">
                    {progress.mockHistory.slice(0, 5).map((rec) => (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">{rec.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {rec.finishedAt} · 用时 {formatSeconds(rec.durationSec)}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-base text-[#0F52BA]">{rec.score}分</span>
                          <div className="text-[11px] text-slate-500">
                            对 {rec.correctCount}/{rec.totalCount}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {mockStage === 'running' && mockQuestions[mockIdx] && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3.5">
              {/* Exam Top Bar */}
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#D9483B]">
                  <Clock className="w-4 h-4" />
                  <span className="font-mono">{formatSeconds(mockSecondsLeft)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMockShowCard((v) => !v)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium"
                  >
                    答题卡 ({Object.keys(mockAnswers).length}/{mockQuestions.length})
                  </button>
                  <button
                    type="button"
                    onClick={finishMockExam}
                    className="px-3 py-1 rounded-lg bg-[#0F52BA] text-white text-xs font-semibold"
                  >
                    交卷
                  </button>
                </div>
              </div>

              {mockShowCard && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                  {mockQuestions.map((mq, idx) => {
                    const answered = Boolean(mockAnswers[mq.id]);
                    const flagged = Boolean(mockFlagged[mq.id]);
                    return (
                      <button
                        key={mq.id}
                        type="button"
                        onClick={() => {
                          setMockIdx(idx);
                          setMockShowCard(false);
                        }}
                        className={`h-8 rounded-lg text-xs font-bold border relative ${
                          idx === mockIdx
                            ? 'bg-slate-900 text-white border-slate-900'
                            : answered
                              ? 'bg-blue-100 text-[#0F52BA] border-blue-300'
                              : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {idx + 1}
                        {flagged && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 absolute top-0.5 right-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Active Mock Question */}
              {(() => {
                const mq = mockQuestions[mockIdx];
                const curAns = mockAnswers[mq.id] || '';
                const flagged = Boolean(mockFlagged[mq.id]);
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0F52BA] font-semibold">
                        第 {mockIdx + 1} 题 ·{' '}
                        {mq.type === 'single' ? '单选' : mq.type === 'multi' ? '多选' : '判断'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setMockFlagged((prev) => ({ ...prev, [mq.id]: !prev[mq.id] }))
                        }
                        className={`flex items-center gap-1 px-2 py-0.5 rounded border ${
                          flagged
                            ? 'bg-amber-50 text-amber-700 border-amber-300'
                            : 'bg-white text-slate-500 border-slate-200'
                        }`}
                      >
                        <Flag className="w-3 h-3" />
                        {flagged ? '已标记' : '标记疑难'}
                      </button>
                    </div>

                    <div className="text-[15px] font-medium text-slate-900 leading-relaxed">
                      {mq.stem}
                    </div>

                    <div className="space-y-2">
                      {(mq.type === 'judge' ? ['对', '错'] : mq.options || []).map((opt, idx) => {
                        const letter = mq.type === 'judge' ? opt : OPTION_LETTERS[idx];
                        const chosen = curAns.includes(letter);
                        return (
                          <button
                            key={letter}
                            type="button"
                            onClick={() => toggleMockAnswer(mq, letter)}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-sm flex items-start gap-2 transition ${
                              chosen
                                ? 'bg-blue-50 border-[#0F52BA] text-[#0F52BA] font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {mq.type !== 'judge' && <span className="font-bold">{letter}.</span>}
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex justify-between">
                      <button
                        type="button"
                        disabled={mockIdx <= 0}
                        onClick={() => setMockIdx((i) => Math.max(0, i - 1))}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs disabled:opacity-40"
                      >
                        上一题
                      </button>
                      {mockIdx < mockQuestions.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setMockIdx((i) => i + 1)}
                          className="px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                        >
                          下一题
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={finishMockExam}
                          className="px-4 py-1.5 rounded-xl bg-[#0F52BA] text-white text-xs font-semibold"
                        >
                          提交试卷
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {mockStage === 'result' && lastMockSummary && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 text-center space-y-2">
                <div className="text-xs text-slate-500">模拟考成绩单</div>
                <div className="text-4xl font-extrabold text-[#0F52BA]">{lastMockSummary.score} 分</div>
                <div className="text-xs text-slate-600">
                  答对 {lastMockSummary.correct} / {lastMockSummary.total} 题 · 用时{' '}
                  {formatSeconds(lastMockSummary.durationSec)} · 错题已自动收归错题本
                </div>
                <div className="pt-2 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMockStage('setup')}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    返回模考首页
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('errorbook');
                      setBookView('wrong');
                      setQIndex(0);
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold"
                  >
                    去错题本复盘
                  </button>
                </div>
              </div>

              {/* Answer Review List */}
              <div className="space-y-2">
                {mockQuestions.map((mq, idx) => {
                  const userAns = mockAnswers[mq.id] || '未作答';
                  const ok = userAns === mq.answer;
                  return (
                    <div
                      key={mq.id}
                      className={`rounded-2xl border p-3.5 text-xs space-y-1.5 ${
                        ok ? 'bg-white border-slate-200' : 'bg-rose-50/40 border-rose-200'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span className="text-slate-800">
                          {idx + 1}. {mq.stem}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 pt-1">
                        <span className={ok ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                          你的选择：{userAns}
                        </span>
                        <span className="text-slate-900 font-bold">正确答案：{mq.answer}</span>
                      </div>
                      <div className="text-slate-600 leading-relaxed">{mq.analysis}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 4: ERROR BOOK & FAVORITES */}
      {mode === 'errorbook' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBookView('wrong');
                setQIndex(0);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                bookView === 'wrong'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              错题本 ({stats.wrongCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setBookView('favorites');
                setQIndex(0);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                bookView === 'favorites'
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              收藏夹 ({stats.favCount})
            </button>
          </div>

          {currentQuestion ? (
            renderInteractiveQuestion(currentQuestion, true)
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              {bookView === 'wrong'
                ? '目前错题本为空，太棒了！刷题或模考做错的题目会自动汇总到这里。'
                : '暂未收藏任何题目，做题时点击右上角书签即可加入重点收藏。'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
