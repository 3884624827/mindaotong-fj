import { useEffect, useMemo, useState } from 'react';
import {
  AppBootstrapData,
  CandidateProfile,
  CloudLiveFeed,
  CustomReminder,
  MockExamRecord,
  PatrolConfig,
  Question,
  RecruitmentNotice,
  TrackStage,
  UserProgress,
} from './types';
import { getNoticePhase, getTodayStr } from './utils/dateUtils';
import {
  createOrUpdateNoticeOnServer,
  deleteNoticeOnServer,
  fetchBootstrapFromServer,
  fetchCloudLiveFeed,
  getSeedBootstrap,
  importQuestionsOnServer,
  resetServerData,
  runPatrolNowOnServer,
  saveLocalFallback,
  syncProfileToServer,
  syncProgressToServer,
  updatePatrolConfigOnServer,
  updatePatrolInboxItemOnServer,
} from './utils/storage';
import { ActiveTab, LayoutShell } from './components/LayoutShell';
import { NoticesTab } from './components/NoticesTab';
import { CalendarTab } from './components/CalendarTab';
import { PracticeTab } from './components/PracticeTab';
import { ManageTab } from './components/ManageTab';
import { ProfileModal } from './components/ProfileModal';
import { NoticeDetailModal } from './components/NoticeDetailModal';
import { CompareModal } from './components/CompareModal';

export function App() {
  const [data, setData] = useState<AppBootstrapData>(() => getSeedBootstrap());
  const [cloudFeed, setCloudFeed] = useState<CloudLiveFeed | null>(null);
  const [serverConnected, setServerConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<ActiveTab>('notices');
  const [previewMobile, setPreviewMobile] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.all([fetchBootstrapFromServer(), fetchCloudLiveFeed()]).then(([boot, feed]) => {
      if (!mounted) return;
      setData(boot.data);
      setServerConnected(boot.connected);
      if (feed) setCloudFeed(feed);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!serverConnected) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/patrol/state');
        if (!res.ok) return;
        const nextPatrol = await res.json();
        setData((prev) => ({ ...prev, patrol: nextPatrol }));
      } catch {
        // ignore transient errors
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [serverConnected]);

  const updateProgress = (updater: (prev: UserProgress) => UserProgress) => {
    setData((prev) => {
      const nextProgress = updater(prev.progress);
      const nextState = { ...prev, progress: nextProgress };
      saveLocalFallback(nextState);
      syncProgressToServer(nextProgress);
      return nextState;
    });
  };

  const handleSaveProfile = (nextProfile: CandidateProfile) => {
    setData((prev) => {
      const nextState = { ...prev, profile: nextProfile };
      saveLocalFallback(nextState);
      syncProfileToServer(nextProfile);
      return nextState;
    });
  };

  const handleToggleFavoriteNotice = (id: string) => {
    updateProgress((prev) => {
      const exists = prev.favoritesNoticeIds.includes(id);
      return {
        ...prev,
        favoritesNoticeIds: exists
          ? prev.favoritesNoticeIds.filter((x) => x !== id)
          : [...prev.favoritesNoticeIds, id],
      };
    });
  };

  const handleUpdateNoticeTrack = (id: string, stage: TrackStage, note: string) => {
    updateProgress((prev) => ({
      ...prev,
      noticeTracks: {
        ...prev.noticeTracks,
        [id]: { stage, note, updatedAt: getTodayStr() },
      },
    }));
  };

  const handleSaveNotice = async (notice: RecruitmentNotice) => {
    setData((prev) => {
      const exists = prev.notices.some((n) => n.id === notice.id);
      const notices = exists
        ? prev.notices.map((n) => (n.id === notice.id ? notice : n))
        : [notice, ...prev.notices];
      const nextState = { ...prev, notices };
      saveLocalFallback(nextState);
      return nextState;
    });
    await createOrUpdateNoticeOnServer(notice);
  };

  const handleDeleteNotice = async (id: string) => {
    setData((prev) => {
      const notices = prev.notices.filter((n) => n.id !== id);
      const nextState = { ...prev, notices };
      saveLocalFallback(nextState);
      return nextState;
    });
    setCompareIds((prev) => prev.filter((x) => x !== id));
    await deleteNoticeOnServer(id);
  };

  const handleImportQuestions = async (imported: Question[]) => {
    setData((prev) => {
      const existingIds = new Set(prev.questions.map((q) => q.id));
      const merged = [...prev.questions];
      for (const q of imported) {
        if (!existingIds.has(q.id)) {
          merged.push(q);
          existingIds.add(q.id);
        }
      }
      const nextState = { ...prev, questions: merged };
      saveLocalFallback(nextState);
      return nextState;
    });
    await importQuestionsOnServer(imported);
  };

  const handleRecordAnswer = (questionId: string, answer: string, isCorrect: boolean) => {
    const today = getTodayStr();
    updateProgress((prev) => {
      const old = prev.answeredQuestions[questionId];
      const nextAttempt = {
        lastAnswer: answer,
        isCorrect,
        attempts: (old?.attempts || 0) + 1,
        wrongCount: (old?.wrongCount || 0) + (isCorrect ? 0 : 1),
        mastered: isCorrect ? old?.mastered : false,
        updatedAt: today,
      };
      const studyDays = prev.studyDays.includes(today) ? prev.studyDays : [...prev.studyDays, today];
      return {
        ...prev,
        answeredQuestions: {
          ...prev.answeredQuestions,
          [questionId]: nextAttempt,
        },
        studyDays,
      };
    });
  };

  const handleToggleFavoriteQuestion = (questionId: string) => {
    updateProgress((prev) => {
      const exists = prev.favoriteQuestionIds.includes(questionId);
      return {
        ...prev,
        favoriteQuestionIds: exists
          ? prev.favoriteQuestionIds.filter((x) => x !== questionId)
          : [...prev.favoriteQuestionIds, questionId],
      };
    });
  };

  const handleMarkMastered = (questionId: string, mastered: boolean) => {
    updateProgress((prev) => {
      const cur = prev.answeredQuestions[questionId];
      if (!cur) return prev;
      return {
        ...prev,
        answeredQuestions: {
          ...prev.answeredQuestions,
          [questionId]: { ...cur, mastered },
        },
      };
    });
  };

  const handleSaveMockRecord = (record: MockExamRecord) => {
    updateProgress((prev) => ({
      ...prev,
      mockHistory: [record, ...prev.mockHistory].slice(0, 20),
    }));
  };

  const handleAddReminder = (reminder: CustomReminder) => {
    updateProgress((prev) => ({
      ...prev,
      customReminders: [...prev.customReminders, reminder],
    }));
  };

  const handleDeleteReminder = (id: string) => {
    updateProgress((prev) => ({
      ...prev,
      customReminders: prev.customReminders.filter((r) => r.id !== id),
    }));
  };

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindaotong-backup-${getTodayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetAll = async () => {
    const serverReset = await resetServerData();
    const fresh = serverReset || getSeedBootstrap();
    setData(fresh);
    saveLocalFallback(fresh);
    setCompareIds([]);
  };

  const handleUpdatePatrolConfig = async (patch: Partial<PatrolConfig>) => {
    setData((prev) => {
      const nextPatrol = {
        ...prev.patrol,
        config: { ...prev.patrol.config, ...patch },
      };
      const nextState = { ...prev, patrol: nextPatrol };
      saveLocalFallback(nextState);
      return nextState;
    });
    const serverPatrol = await updatePatrolConfigOnServer(patch);
    if (serverPatrol) {
      setData((prev) => {
        const nextState = { ...prev, patrol: serverPatrol };
        saveLocalFallback(nextState);
        return nextState;
      });
    }
  };

  const handleRunPatrolNow = async () => {
    const serverPatrol = await runPatrolNowOnServer();
    if (serverPatrol) {
      setData((prev) => {
        const nextState = { ...prev, patrol: serverPatrol };
        saveLocalFallback(nextState);
        return nextState;
      });
    }
  };

  const handlePatrolInboxAction = async (id: string, status: 'imported' | 'ignored') => {
    setData((prev) => {
      const nextPatrol = {
        ...prev.patrol,
        inbox: prev.patrol.inbox.map((item) =>
          item.id === id ? { ...item, status } : item,
        ),
      };
      const nextState = { ...prev, patrol: nextPatrol };
      saveLocalFallback(nextState);
      return nextState;
    });
    const serverPatrol = await updatePatrolInboxItemOnServer(id, status);
    if (serverPatrol) {
      setData((prev) => {
        const nextState = { ...prev, patrol: serverPatrol };
        saveLocalFallback(nextState);
        return nextState;
      });
    }
  };

  const counselorNotices = useMemo(
    () => data.notices.filter((n) => n.examTrack === '高校辅导员'),
    [data.notices],
  );

  const counselorNoticeIds = useMemo(
    () => new Set(counselorNotices.map((n) => n.id)),
    [counselorNotices],
  );

  const counselorFavoriteIds = useMemo(
    () => data.progress.favoritesNoticeIds.filter((id) => counselorNoticeIds.has(id)),
    [data.progress.favoritesNoticeIds, counselorNoticeIds],
  );

  const counselorSources = useMemo(
    () =>
      data.sources.filter(
        (s) =>
          s.id !== 'src-fjgwy' &&
          s.id !== 'src-fzrsrc' &&
          (s.examTrack === '高校辅导员' || s.isCoreHub),
      ),
    [data.sources],
  );

  const counselorQuestions = useMemo(
    () =>
      data.questions.filter(
        (q) => q.examTrack === '高校辅导员' || q.examTrack === '通用公共',
      ),
    [data.questions],
  );

  const counselorPatrol = useMemo(
    () => ({
      ...data.patrol,
      inbox: data.patrol.inbox.filter(
        (item) => item.examTrack === '高校辅导员' || /辅导员/.test(item.title),
      ),
    }),
    [data.patrol],
  );

  const counselorCloudFeed = useMemo<CloudLiveFeed | null>(() => {
    if (!cloudFeed) return null;
    const items = cloudFeed.items.filter(
      (item) => item.examTrack === '高校辅导员' || /辅导员/.test(item.title) || Boolean(item.roleTag),
    );
    return { ...cloudFeed, totalItems: items.length, items };
  }, [cloudFeed]);

  const activeNoticesCount = useMemo(() => {
    const realTimedOpen = counselorNotices.filter(
      (n) => !n.isDemo && !n.isRolling && getNoticePhase(n) !== '已截止/参考',
    ).length;
    return realTimedOpen + (counselorCloudFeed?.items.length || 0);
  }, [counselorNotices, counselorCloudFeed]);

  const wrongBookCount = useMemo(
    () =>
      counselorQuestions.filter((q) => {
        const v = data.progress.answeredQuestions[q.id];
        return Boolean(v && v.wrongCount > 0 && !v.mastered);
      }).length,
    [counselorQuestions, data.progress.answeredQuestions],
  );

  const pendingPatrolCount = useMemo(
    () => counselorPatrol.inbox.filter((item) => item.status === 'pending').length,
    [counselorPatrol.inbox],
  );

  const selectedNotice = useMemo(
    () => counselorNotices.find((n) => n.id === selectedNoticeId) || null,
    [counselorNotices, selectedNoticeId],
  );

  const comparedNotices = useMemo(
    () => counselorNotices.filter((n) => compareIds.includes(n.id)),
    [counselorNotices, compareIds],
  );

  return (
    <LayoutShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      previewMobile={previewMobile}
      onTogglePreviewMobile={() => setPreviewMobile((v) => !v)}
      serverConnected={serverConnected}
      cloudUpdatedAt={cloudFeed?.updatedAt}
      profile={data.profile}
      onOpenProfile={() => setProfileOpen(true)}
      activeNoticesCount={activeNoticesCount}
      wrongBookCount={wrongBookCount}
      pendingPatrolCount={pendingPatrolCount}
    >
      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">正在加载福建招考数据与题库…</div>
      ) : (
        <>
          {activeTab === 'notices' && (
            <NoticesTab
              notices={counselorNotices}
              sources={counselorSources}
              cloudFeed={counselorCloudFeed}
              patrolInbox={counselorPatrol.inbox}
              profile={data.profile}
              favoriteIds={counselorFavoriteIds}
              tracks={data.progress.noticeTracks}
              compareIds={compareIds}
              onToggleFavorite={handleToggleFavoriteNotice}
              onToggleCompare={handleToggleCompare}
              onOpenCompare={() => setCompareOpen(true)}
              onOpenDetail={(n) => setSelectedNoticeId(n.id)}
              onOpenProfile={() => setProfileOpen(true)}
              onGoToManage={() => setActiveTab('manage')}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarTab
              notices={counselorNotices}
              favoriteIds={counselorFavoriteIds}
              reminders={data.progress.customReminders}
              onAddReminder={handleAddReminder}
              onDeleteReminder={handleDeleteReminder}
              onOpenNoticeById={(id) => setSelectedNoticeId(id)}
            />
          )}

          {activeTab === 'practice' && (
            <PracticeTab
              questions={counselorQuestions}
              progress={data.progress}
              onRecordAnswer={handleRecordAnswer}
              onToggleFavoriteQuestion={handleToggleFavoriteQuestion}
              onMarkMastered={handleMarkMastered}
              onSaveMockRecord={handleSaveMockRecord}
            />
          )}

          {activeTab === 'manage' && (
            <ManageTab
              sources={counselorSources}
              patrol={counselorPatrol}
              serverConnected={serverConnected}
              onSaveNotice={handleSaveNotice}
              onImportQuestions={handleImportQuestions}
              onUpdatePatrolConfig={handleUpdatePatrolConfig}
              onRunPatrolNow={handleRunPatrolNow}
              onPatrolInboxAction={handlePatrolInboxAction}
              onExportBackup={handleExportBackup}
              onResetAll={handleResetAll}
              onJumpToNotices={() => setActiveTab('notices')}
              onJumpToPractice={() => setActiveTab('practice')}
            />
          )}
        </>
      )}

      {profileOpen && (
        <ProfileModal
          open={profileOpen}
          profile={data.profile}
          onClose={() => setProfileOpen(false)}
          onSave={handleSaveProfile}
        />
      )}

      <NoticeDetailModal
        key={selectedNotice?.id || 'closed'}
        notice={selectedNotice}
        profile={data.profile}
        isFavorite={selectedNotice ? data.progress.favoritesNoticeIds.includes(selectedNotice.id) : false}
        track={selectedNotice ? data.progress.noticeTracks[selectedNotice.id] : undefined}
        onClose={() => setSelectedNoticeId(null)}
        onToggleFavorite={handleToggleFavoriteNotice}
        onUpdateTrack={handleUpdateNoticeTrack}
        onJumpToPractice={() => setActiveTab('practice')}
        onDeleteNotice={handleDeleteNotice}
      />

      {compareOpen && (
        <CompareModal
          notices={comparedNotices}
          profile={data.profile}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => {
            const next = compareIds.filter((x) => x !== id);
            setCompareIds(next);
            if (next.length === 0) setCompareOpen(false);
          }}
        />
      )}
    </LayoutShell>
  );
}

export default App;
