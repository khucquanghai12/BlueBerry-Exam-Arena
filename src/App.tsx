import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  HelpCircle,
  Maximize2,
  Minimize2,
  Moon,
  Music,
  Settings,
  Sparkles,
  Sun,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActiveView,
  AnswerValue,
  AuthUser,
  ChatMessage,
  EssayGradeResult,
  Exam,
  GameMode,
  HistoryEntry,
  PlayerProfile,
  PowerUpId,
  Question,
  ReactionBurst,
  RoomSettings,
  RoomSnapshot,
  SabotageEvent,
  SharedExam,
} from './types';
import { HomeView } from './components/HomeView';
import { CreatorStudio } from './components/CreatorStudio';
import { LobbyView } from './components/LobbyView';
import { ExamModeView } from './components/ExamModeView';
import { ArenaGameView, type ArenaAnswerFeedback, type InkBlob } from './components/ArenaGameView';
import { ResultsView } from './components/ResultsView';
import { HistoryView } from './components/HistoryView';
import { PracticeWrongView } from './components/PracticeWrongView';
import { AuthModal } from './components/AuthModal';
import { AiGenerateExamModal } from './components/AiGenerateExamModal';
import { AiSettingsModal } from './components/AiSettingsModal';
import { AiKeyPromptModal } from './components/AiKeyPromptModal';
import { OnboardingTourModal } from './components/OnboardingTourModal';
import { ShareExamModal } from './components/ShareExamModal';
import { ImportSharedExamModal } from './components/ImportSharedExamModal';
import { FlashcardView } from './components/FlashcardView';
import { AchievementsModal } from './components/AchievementsModal';
import { OmrSheetScannerModal } from './components/OmrSheetScannerModal';
import { hasAiKey, parseExamFileWithUserAi, refreshServerGeminiStatus } from './services/aiService';
import { resolveSharedExam } from './services/shareExamService';
import {
  bumpAchievementStat,
  loadAchievementStats,
  markAchievementFlag,
  updateAchievementMax,
  type AchievementStats,
} from './services/achievements';
import {
  exportExamAsJson,
  loadAudioPrefs,
  loadExams,
  loadHistory,
  loadOnboardingDone,
  loadPlayerProfile,
  loadTheme,
  saveAudioPrefs,
  saveExams,
  saveHistory,
  saveOnboardingDone,
  savePlayerProfile,
  saveTheme,
} from './services/storage';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import {
  clearCloudHistory,
  deleteCloudExam,
  ensureUserProfile,
  fetchCloudExams,
  fetchCloudHistory,
  saveCloudExam,
  saveCloudHistory,
  signInWithGooglePopup,
  signOutGoogle,
  syncExamsAndHistoryToGoogle,
  updateCloudProfile,
  type GoogleAccountInfo,
} from './services/firebaseStore';
import {
  clearOnlineHistory,
  deleteOnlineExam,
  fetchOnlineExams,
  fetchOnlineHistory,
  logoutAccount,
  saveOnlineExam,
  saveOnlineHistory,
  updateAccountProfile,
} from './services/authClient';
import { realtimeClient } from './services/realtimeClient';
import { audioEngine } from './services/audio';

export default function App() {
  const [view, setView] = useState<ActiveView>('home');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [googleUser, setGoogleUser] = useState<GoogleAccountInfo | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [exams, setExams] = useState<Exam[]>(() => loadExams());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [audioPrefs, setAudioPrefs] = useState(() => loadAudioPrefs());
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadElapsedSec, setUploadElapsedSec] = useState(0);
  const [showAiGenerateModal, setShowAiGenerateModal] = useState(false);
  const [showAiSettingsModal, setShowAiSettingsModal] = useState(false);
  const [keyPromptFeature, setKeyPromptFeature] = useState<string | null>(null);
  const [hasCustomAiKey, setHasCustomAiKey] = useState(() => hasAiKey());
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('share') || params.get('room')) return false;
    } catch {
      // ignore
    }
    return !loadOnboardingDone();
  });
  const [showAchievements, setShowAchievements] = useState(false);
  const [achievementStats, setAchievementStats] = useState<AchievementStats>(() =>
    loadAchievementStats()
  );
  const [sharingExam, setSharingExam] = useState<Exam | null>(null);
  const [flashcardExam, setFlashcardExam] = useState<Exam | null>(null);
  const [sharedImportOpen, setSharedImportOpen] = useState(false);
  const [sharedImportLoading, setSharedImportLoading] = useState(false);
  const [sharedImportError, setSharedImportError] = useState<string | null>(null);
  const [sharedImportData, setSharedImportData] = useState<SharedExam | null>(null);
  const [sharedImportSaving, setSharedImportSaving] = useState(false);

  const [editingExam, setEditingExam] = useState<Exam | undefined>(undefined);
  const [omrExam, setOmrExam] = useState<Exam | null>(null);
  const [studioOpenAi, setStudioOpenAi] = useState(false);
  const [practiceQuestions, setPracticeQuestions] = useState<Question[]>([]);

  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [lastArenaFeedback, setLastArenaFeedback] = useState<ArenaAnswerFeedback | null>(null);
  const [inkBlobs, setInkBlobs] = useState<InkBlob[]>([]);
  const [sabotageBanner, setSabotageBanner] = useState<SabotageEvent | null>(null);
  const [frozenNotice, setFrozenNotice] = useState<string | null>(null);
  const [powerUpNotice, setPowerUpNotice] = useState<string | null>(null);

  const fileImportRef = useRef<HTMLInputElement>(null);
  const savedHistoryRoomRef = useRef<string | null>(null);
  const googleActionInFlightRef = useRef<boolean>(false);
  const activeRoomCodeRef = useRef<string | null>(null);

  const initialJoinCode = (() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('room') ?? '').replace(/\D/g, '').slice(0, 6);
    } catch {
      return '';
    }
  })();

  // Auto-open shared exam preview when user visits ?share=<id>
  useEffect(() => {
    let shareId = '';
    try {
      shareId = new URLSearchParams(window.location.search).get('share')?.trim() ?? '';
    } catch {
      shareId = '';
    }
    if (!shareId) return;
    setSharedImportOpen(true);
    setSharedImportLoading(true);
    setSharedImportError(null);
    resolveSharedExam(shareId)
      .then((found) => {
        if (!found) {
          setSharedImportError('Không tìm thấy bộ đề chia sẻ này hoặc liên kết đã hết hạn.');
        } else {
          setSharedImportData(found);
        }
      })
      .catch(() => {
        setSharedImportError('Không thể tải bộ đề chia sẻ, vui lòng thử lại.');
      })
      .finally(() => setSharedImportLoading(false));
  }, []);

  useEffect(() => {
    refreshServerGeminiStatus().then((ready) => {
      if (ready || hasAiKey()) setHasCustomAiKey(true);
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    audioEngine.setLofiVolume(audioPrefs.lofiVolume);
    audioEngine.setSfxVolume(audioPrefs.sfxVolume);
    audioEngine.setSfxEnabled(audioPrefs.sfxEnabled);
    if (audioPrefs.lofiEnabled) audioEngine.startLofi();
    else audioEngine.stopLofi();
    saveAudioPrefs(audioPrefs);
  }, [audioPrefs]);

  useEffect(() => {
    if (!uploadingFile) {
      setUploadElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setUploadElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [uploadingFile]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Listen for persisted Google (Firebase Auth) sessions
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setGoogleUser(null);
        setAuthReady(true);
        return;
      }
      // If an explicit sign-in / link popup flow is currently running, let it handle profile + sync.
      if (googleActionInFlightRef.current) {
        setAuthReady(true);
        return;
      }
      try {
        const account = await ensureUserProfile(fbUser);
        setGoogleUser(account);
        setProfile((prev) => {
          const next: PlayerProfile = {
            ...prev,
            nickname: prev.nickname?.trim() ? prev.nickname : account.nickname,
            avatarId: account.avatarId,
            color: account.color,
          };
          savePlayerProfile(next);
          return next;
        });
        const [cloudExams, cloudHistory] = await Promise.all([
          fetchCloudExams(fbUser.uid),
          fetchCloudHistory(fbUser.uid),
        ]);
        setExams(cloudExams);
        setHistory(cloudHistory);
      } catch (err) {
        console.error('Firebase restore error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const handleGoogleSignIn = async () => {
    setErrorBanner(null);
    setCloudSyncing(true);
    googleActionInFlightRef.current = true;
    try {
      const fbUser = await signInWithGooglePopup();
      const { account, exams: mergedExams, history: mergedHistory } =
        await syncExamsAndHistoryToGoogle(fbUser, profile, exams, history, authUser?.username);
      setGoogleUser(account);
      const nextProfile: PlayerProfile = {
        id: authUser ? authUser.id : account.uid,
        username: authUser?.username,
        nickname: profile.nickname?.trim() || account.nickname,
        avatarId: account.avatarId,
        color: account.color,
      };
      setProfile(nextProfile);
      savePlayerProfile(nextProfile);
      setExams(mergedExams);
      setHistory(mergedHistory);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google.';
      setErrorBanner(msg);
      throw err;
    } finally {
      googleActionInFlightRef.current = false;
      setCloudSyncing(false);
    }
  };

  const handleLinkGoogle = async (linkedUserOverride?: AuthUser) => {
    const activeUser = linkedUserOverride ?? authUser;
    setErrorBanner(null);
    setCloudSyncing(true);
    googleActionInFlightRef.current = true;
    try {
      const fbUser = await signInWithGooglePopup();
      const {
        account,
        exams: mergedExams,
        history: mergedHistory,
      } = await syncExamsAndHistoryToGoogle(
        fbUser,
        activeUser
          ? {
              id: activeUser.id,
              username: activeUser.username,
              nickname: activeUser.nickname,
              avatarId: activeUser.avatarId,
              color: activeUser.color,
            }
          : profile,
        exams,
        history,
        activeUser?.username
      );
      setGoogleUser(account);
      setExams(mergedExams);
      setHistory(mergedHistory);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Không thể liên kết tài khoản Google.'
      );
    } finally {
      googleActionInFlightRef.current = false;
      setCloudSyncing(false);
    }
  };

  // Load user's online exams & history when logging in with custom username/password
  const handleAuthSuccess = async (user: AuthUser, shouldLinkGoogle = false) => {
    setAuthUser(user);
    const syncedProfile: PlayerProfile = {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      avatarId: user.avatarId,
      color: user.color,
    };
    setProfile(syncedProfile);
    savePlayerProfile(syncedProfile);
    let loadedExams: Exam[] = exams;
    let loadedHistory: HistoryEntry[] = history;
    try {
      const [onlineExams, onlineHistory] = await Promise.all([
        fetchOnlineExams(),
        fetchOnlineHistory(),
      ]);
      loadedExams = onlineExams;
      loadedHistory = onlineHistory;
      if (!googleUser) {
        setExams(onlineExams);
        setHistory(onlineHistory);
      }
    } catch {
      // keep current state on transient error
    }

    if (shouldLinkGoogle) {
      setCloudSyncing(true);
      googleActionInFlightRef.current = true;
      try {
        const fbUser = await signInWithGooglePopup();
        const {
          account,
          exams: mergedExams,
          history: mergedHistory,
        } = await syncExamsAndHistoryToGoogle(
          fbUser,
          syncedProfile,
          loadedExams,
          loadedHistory,
          user.username
        );
        setGoogleUser(account);
        setExams(mergedExams);
        setHistory(mergedHistory);
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? `Đã tạo tài khoản @${user.username}, nhưng liên kết Google thất bại: ${err.message}`
            : 'Chưa liên kết được Google.'
        );
      } finally {
        googleActionInFlightRef.current = false;
        setCloudSyncing(false);
      }
    } else if (googleUser && auth.currentUser) {
      // Already signed into Google on this browser -> record link and keep cloud synced
      await syncExamsAndHistoryToGoogle(
        auth.currentUser,
        syncedProfile,
        loadedExams,
        loadedHistory,
        user.username
      )
        .then(({ account, exams: mergedExams, history: mergedHistory }) => {
          setGoogleUser(account);
          setExams(mergedExams);
          setHistory(mergedHistory);
        })
        .catch(() => {});
    }
  };

  const handleLogout = async () => {
    await Promise.all([logoutAccount(), signOutGoogle()]);
    setAuthUser(null);
    setGoogleUser(null);
    setExams(loadExams());
    setHistory(loadHistory());
  };

  // Realtime WebSocket room sync
  useEffect(() => {
    realtimeClient.connect();
    const unsub = realtimeClient.subscribe((msg) => {
      if (msg.type === 'error') {
        setErrorBanner(String(msg.message ?? 'Đã có lỗi xảy ra.'));
        return;
      }
      if (msg.type === 'room:joined') {
        activeRoomCodeRef.current = String(msg.code ?? '') || null;
        return;
      }
      if (msg.type === 'room:left') {
        activeRoomCodeRef.current = null;
        return;
      }
      if (msg.type === 'room:kicked') {
        activeRoomCodeRef.current = null;
        setSnapshot(null);
        setChatMessages([]);
        setView('home');
        setErrorBanner(String(msg.message ?? 'Bạn đã bị mời ra khỏi phòng.'));
        return;
      }
      if (msg.type === 'room:reaction') {
        const burst = msg.burst as ReactionBurst;
        setReactions((prev) => [...prev.slice(-15), burst]);
        window.setTimeout(() => {
          setReactions((prev) => prev.filter((item) => item.id !== burst.id));
        }, 2300);
        return;
      }
      if (msg.type === 'room:chat') {
        const chatMsg = msg.message as ChatMessage;
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === chatMsg.id)) return prev;
          return [...prev.slice(-59), chatMsg];
        });
        return;
      }
      if (msg.type === 'game:answer_result') {
        const fb: ArenaAnswerFeedback = {
          questionId: String(msg.questionId ?? ''),
          isCorrect: Boolean(msg.isCorrect),
          stepDelta: Number(msg.stepDelta) || 0,
          pointsAwarded: Number(msg.pointsAwarded) || 0,
          shieldSaved: Boolean(msg.shieldSaved),
          lifeLost: Boolean(msg.lifeLost),
          timedOut: Boolean(msg.timedOut),
          grantedItem: msg.grantedItem ? (String(msg.grantedItem) as PowerUpId) : undefined,
          raceJump: Number(msg.raceJump) || undefined,
          nitroActive: Boolean(msg.nitroActive),
          explanation: msg.explanation ? String(msg.explanation) : undefined,
        };
        setLastArenaFeedback(fb);
        if (fb.isCorrect) audioEngine.playCorrect();
        else if (fb.shieldSaved) audioEngine.playShieldBlock();
        else audioEngine.playWrong();
        return;
      }
      if (msg.type === 'game:sabotage_banner') {
        const event = msg.event as SabotageEvent;
        setSabotageBanner(event);
        window.setTimeout(() => {
          setSabotageBanner((cur) => (cur?.id === event.id ? null : cur));
        }, 4200);
        return;
      }
      if (msg.type === 'game:sabotaged') {
        const kind = String(msg.kind ?? '');
        audioEngine.playSabotageHit();
        if (kind === 'ink_splat') {
          const count = Math.min(6, Math.max(3, Number(msg.blobs) || 5));
          const created: InkBlob[] = Array.from({ length: count }).map((_, i) => ({
            id: `ink_${Date.now()}_${i}`,
            topPct: 22 + Math.random() * 52,
            leftPct: 18 + Math.random() * 64,
            size: 76 + Math.round(Math.random() * 34),
            clicksLeft: 2,
          }));
          setInkBlobs((prev) => [...prev.slice(-3), ...created]);
        }
        return;
      }
      if (msg.type === 'game:shield_blocked') {
        audioEngine.playShieldBlock();
        setPowerUpNotice(`🛡️ Khiên Lá đã chặn đứng đòn phá đám từ ${String(msg.fromNickname ?? 'đối thủ')}!`);
        window.setTimeout(() => setPowerUpNotice(null), 3500);
        return;
      }
      if (msg.type === 'game:powerup_ack') {
        setPowerUpNotice(String(msg.message ?? 'Đã kích hoạt đạo cụ!'));
        audioEngine.playPowerUp();
        window.setTimeout(() => setPowerUpNotice(null), 3200);
        return;
      }
      if (msg.type === 'game:frozen') {
        const by = String(msg.byNickname ?? 'Đối thủ');
        setFrozenNotice(`${by} vừa Đóng băng bạn trong 4 giây!`);
        audioEngine.playFreeze();
        window.setTimeout(() => setFrozenNotice(null), 4000);
        return;
      }
      if (msg.type === 'room:state') {
        const nextSnap = msg.snapshot as RoomSnapshot;
        // Ignore stale or broadcast updates for any room the user has already left!
        if (!activeRoomCodeRef.current || nextSnap.code !== activeRoomCodeRef.current) {
          return;
        }
        setSnapshot(nextSnap);
        if (Array.isArray(nextSnap.chatMessages)) {
          setChatMessages(nextSnap.chatMessages);
        }
        setErrorBanner(null);

        if (nextSnap.status === 'LOBBY' || nextSnap.status === 'COUNTDOWN') {
          if (nextSnap.status === 'COUNTDOWN') audioEngine.playStart();
          setView('lobby');
        } else if (nextSnap.status === 'PLAYING') {
          setView(nextSnap.settings.mode === 'exam' ? 'exam' : 'arena');
        } else if (nextSnap.status === 'FINISHED') {
          setView('results');
        }
      }
    });
    return () => {
      unsub();
    };
  }, []);

  // Save finished match into online history (if logged in) + localStorage fallback
  useEffect(() => {
    if (!snapshot || snapshot.status !== 'FINISHED') return;
    const key = `${snapshot.code}_${snapshot.startedAt ?? 0}`;
    if (savedHistoryRoomRef.current === key) return;
    const sub = snapshot.submissions[profile.id];
    if (!sub) return;
    savedHistoryRoomRef.current = key;

    const ranked = [...snapshot.players].sort((a, b) => {
      if (snapshot.settings.mode === 'peak' && b.step !== a.step) return b.step - a.step;
      return b.score - a.score;
    });
    const rank = Math.max(1, ranked.findIndex((p) => p.id === profile.id) + 1);
    const wrongQuestions = snapshot.questions.filter(
      (q) => q.type !== 'essay' && sub.results[q.id] && !sub.results[q.id].isCorrect
    );

    const entry: HistoryEntry = {
      id: `h_${Date.now()}`,
      roomCode: snapshot.code,
      examTitle: snapshot.examTitle,
      examSubject: snapshot.examSubject,
      mode: snapshot.settings.mode,
      playedAt: Date.now(),
      score: sub.score,
      maxScore: sub.maxScore,
      correctCount: sub.correctCount,
      totalQuestions: snapshot.questions.length,
      rank,
      totalPlayers: snapshot.players.length,
      wrongQuestions,
      answers: sub.answers,
      results: sub.results,
    };

    if (snapshot.settings.mode === 'peak') {
      setAchievementStats(bumpAchievementStat('peakFinishes', 1));
    }
    if (sub.maxStreak > 0) {
      setAchievementStats(updateAchievementMax('maxStreak', sub.maxStreak));
    }

    if (googleUser) {
      saveCloudHistory(googleUser.uid, entry).catch((err) =>
        console.error('saveCloudHistory failed:', err)
      );
      if (authUser) saveOnlineHistory(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 40));
    } else if (authUser) {
      saveOnlineHistory(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 40));
    } else {
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        saveHistory(next);
        return next;
      });
    }
  }, [snapshot, profile.id, authUser, googleUser]);

  const handleUpdateProfile = (next: PlayerProfile) => {
    setProfile(next);
    savePlayerProfile(next);
    if (googleUser) {
      updateCloudProfile(googleUser.uid, {
        nickname: next.nickname,
        avatarId: next.avatarId,
        color: next.color,
      })
        .then(() =>
          setGoogleUser((cur) =>
            cur
              ? { ...cur, nickname: next.nickname, avatarId: next.avatarId, color: next.color }
              : cur
          )
        )
        .catch(() => {});
    }
    if (authUser) {
      updateAccountProfile({
        nickname: next.nickname,
        avatarId: next.avatarId,
        color: next.color,
      })
        .then((u) => setAuthUser(u))
        .catch(() => {});
    }
  };

  const handleSaveExam = async (exam: Exam) => {
    if (googleUser) {
      try {
        const saved = await saveCloudExam(googleUser.uid, exam);
        setExams((prev) => {
          const exists = prev.some((e) => e.id === saved.id);
          return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [saved, ...prev];
        });
        if (authUser) saveOnlineExam(saved).catch(() => {});
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? `Không thể lưu đề lên Google Firebase: ${err.message}`
            : 'Không thể lưu đề lên đám mây.'
        );
      }
    } else if (authUser) {
      try {
        const saved = await saveOnlineExam(exam);
        setExams((prev) => {
          const exists = prev.some((e) => e.id === saved.id);
          return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [saved, ...prev];
        });
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Không thể lưu đề trực tuyến.');
      }
    } else {
      setExams((prev) => {
        const exists = prev.some((e) => e.id === exam.id);
        const next = exists ? prev.map((e) => (e.id === exam.id ? exam : e)) : [exam, ...prev];
        saveExams(next);
        return next;
      });
    }
    setEditingExam(undefined);
    setView('home');
  };

  const handleDeleteExam = async (examId: string) => {
    if (googleUser) {
      await deleteCloudExam(googleUser.uid, examId).catch(() => {});
      if (authUser) await deleteOnlineExam(examId).catch(() => {});
      setExams((prev) => prev.filter((e) => e.id !== examId));
    } else if (authUser) {
      await deleteOnlineExam(examId).catch(() => {});
      setExams((prev) => prev.filter((e) => e.id !== examId));
    } else {
      setExams((prev) => {
        const next = prev.filter((e) => e.id !== examId);
        saveExams(next);
        return next;
      });
    }
  };

  const handleUploadExamFile = async (file: File) => {
    const isJson = /\.json$/i.test(file.name);
    if (!isJson && !hasAiKey()) {
      setKeyPromptFeature('Đọc file đề thi (PDF / DOCX / Ảnh / TXT)');
      return;
    }

    setUploadingFile(true);
    setErrorBanner(null);
    try {
      let converted: Exam;
      if (isJson) {
        const parsed = JSON.parse(await file.text()) as Partial<Exam>;
        if (!Array.isArray(parsed.questions)) throw new Error('File JSON không đúng định dạng đề thi.');
        converted = {
          id: `exam_${Date.now().toString(36)}`,
          title: parsed.title || file.name.replace(/\.json$/i, ''),
          subject: parsed.subject || 'Tổng hợp',
          description: parsed.description || '',
          durationMinutes: Number(parsed.durationMinutes) || 15,
          questions: parsed.questions,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
      } else {
        const res = await parseExamFileWithUserAi(file);
        if (!res.questions || res.questions.length === 0) {
          throw new Error('Không tìm thấy câu hỏi nào trong file.');
        }
        converted = {
          id: `exam_${Date.now().toString(36)}`,
          title: res.title || file.name.replace(/\.[^.]+$/, ''),
          subject: res.subject || 'Tổng hợp',
          description: `Chuyển đổi từ file ${file.name} bằng AI Key riêng`,
          durationMinutes: 15,
          questions: res.questions,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
      }
      await handleSaveExam(converted);
    } catch (err) {
      if (err instanceof Error && err.message === 'MISSING_AI_KEY') {
        setKeyPromptFeature('Đọc file đề thi (PDF / DOCX / Ảnh / TXT)');
      } else {
        setErrorBanner(err instanceof Error ? err.message : 'Không thể chuyển đổi file đề.');
      }
    } finally {
      setUploadingFile(false);
    }
  };

  const handleCreateRoom = (exam: Exam, mode: GameMode) => {
    setErrorBanner(null);
    const settings: RoomSettings = {
      mode,
      mountainSteps: 10,
      shuffleQuestions: mode !== 'exam',
      shuffleOptions: mode !== 'exam',
      enablePowerUps: true,
      durationMinutes: exam.durationMinutes || 10,
      allowInstantFeedback: true,
      antiCheatEnabled: true,
      slipOnWrong: true,
    };
    realtimeClient.send({ type: 'room:create', exam, player: profile, settings });
  };

  const handleJoinRoom = (code: string) => {
    setErrorBanner(null);
    realtimeClient.send({ type: 'room:join', code, player: profile });
  };

  const handleSendChat = useCallback((text: string) => {
    realtimeClient.send({ type: 'room:chat', text });
    setAchievementStats(bumpAchievementStat('chatsSent', 1));
  }, []);

  const clearShareParam = () => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('share')) {
        url.searchParams.delete('share');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
  };

  const clearUrlParam = (key: string) => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
  };

  const leaveRoomSilently = () => {
    if (activeRoomCodeRef.current || snapshot) {
      realtimeClient.send({ type: 'room:leave' });
    }
    activeRoomCodeRef.current = null;
    setSnapshot(null);
    setChatMessages([]);
    setInkBlobs([]);
    setSabotageBanner(null);
    setFrozenNotice(null);
    setPowerUpNotice(null);
    setLastArenaFeedback(null);
    clearUrlParam('room');
  };

  const handleLeaveRoom = () => {
    leaveRoomSilently();
    setView('home');
  };

  const navigateTopLevel = (target: 'home' | 'studio' | 'history') => {
    if (view === 'results' || view === 'practice' || view === 'flashcard') {
      leaveRoomSilently();
    }
    setView(target);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  };

  const clearFeedback = useCallback(() => setLastArenaFeedback(null), []);

  const handleRetryWrong = (questions: Question[]) => {
    leaveRoomSilently();
    setPracticeQuestions(questions);
    setView('practice');
  };

  const handleEssayGraded = (
    targetPlayerId: string,
    questionId: string,
    essayGrade: EssayGradeResult
  ) => {
    realtimeClient.send({
      type: 'room:essay_graded',
      targetPlayerId,
      questionId,
      essayGrade,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FC] dark:bg-[#0F172A] text-[#22324A] dark:text-[#E8EFFA] transition-colors">
      <input
        ref={fileImportRef}
        type="file"
        accept=".pdf,.docx,.txt,.md,.csv,.json,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadExamFile(f);
          e.target.value = '';
        }}
      />

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F4F7FC]/90 dark:bg-[#0F172A]/90 backdrop-blur border-b border-[#DCE6F3] dark:border-[#1E2B42]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => (snapshot && view === 'lobby' ? setView('lobby') : navigateTopLevel('home'))}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#4A6FA5] dark:text-[#8FB2E5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Blueberry Exam Arena
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-[#526580] dark:text-[#A9BAD3]">
            <button
              type="button"
              onClick={() => navigateTopLevel('home')}
              className={`whitespace-nowrap shrink-0 hover:text-[#4A6FA5] cursor-pointer ${
                view === 'home' ? 'text-[#4A6FA5] dark:text-[#F1F5FB] underline underline-offset-8 decoration-2' : ''
              }`}
            >
              Trang chủ
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingExam(undefined);
                setStudioOpenAi(false);
                navigateTopLevel('studio');
              }}
              className={`whitespace-nowrap shrink-0 hover:text-[#4A6FA5] cursor-pointer ${
                view === 'studio' ? 'text-[#4A6FA5] dark:text-[#F1F5FB] underline underline-offset-8 decoration-2' : ''
              }`}
            >
              Tạo đề
            </button>
            <button
              type="button"
              onClick={() => navigateTopLevel('history')}
              className={`whitespace-nowrap shrink-0 hover:text-[#4A6FA5] cursor-pointer ${
                view === 'history' ? 'text-[#4A6FA5] dark:text-[#F1F5FB] underline underline-offset-8 decoration-2' : ''
              }`}
            >
              Lịch sử
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowOnboarding(true)}
              title="Hướng dẫn từ A–Z"
              className="btn-tactile h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#D4DFEE] border-b-[#B5C8E3] dark:border-[#2A3A57] text-[#4A6FA5] dark:text-[#8FB2E5] text-xs font-bold flex items-center gap-1.5 hover:border-[#4A6FA5] whitespace-nowrap cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              <span className="hidden lg:inline">Hướng dẫn</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAchievements(true)}
              title="Huy hiệu & Thành tích"
              className="btn-tactile h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#D4DFEE] border-b-[#B5C8E3] dark:border-[#2A3A57] text-[#D99B00] text-xs font-bold flex items-center gap-1.5 hover:border-[#D99B00] whitespace-nowrap cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span className="hidden lg:inline">Huy hiệu</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAiSettingsModal(true)}
              className={`btn-tactile h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                hasCustomAiKey
                  ? 'bg-[#E8F7EC] border-[#6BB884] text-[#1E4D2D]'
                  : 'bg-[#FFF7D6] border-[#D4A900] text-[#5A4200]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">{hasCustomAiKey ? 'AI sẵn sàng' : 'Cài đặt AI'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsDrawer(true)}
              className="btn-tactile h-10 px-3.5 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#D4DFEE] border-b-[#B5C8E3] dark:border-[#2A3A57] text-[#22324A] dark:text-[#E8EFFA] text-xs font-bold flex items-center gap-1.5 hover:border-[#4A6FA5] whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">Cài đặt</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {view === 'home' && (
          <HomeView
            authUser={authUser}
            googleUser={googleUser}
            cloudSyncing={cloudSyncing || !authReady}
            profile={profile}
            onUpdateProfile={handleUpdateProfile}
            onOpenAuth={(tab = 'login') => setAuthModalTab(tab)}
            onGoogleSignIn={() => {
              handleGoogleSignIn().catch(() => {});
            }}
            onLinkGoogle={() => {
              handleLinkGoogle().catch(() => {});
            }}
            onLogout={handleLogout}
            exams={exams}
            initialJoinCode={initialJoinCode}
            onJoinRoom={handleJoinRoom}
            onCreateRoom={handleCreateRoom}
            onOpenStudio={(exam, openAi) => {
              setEditingExam(exam);
              setStudioOpenAi(Boolean(openAi));
              setView('studio');
            }}
            onDeleteExam={handleDeleteExam}
            onExportExam={exportExamAsJson}
            onShareExam={(exam) => setSharingExam(exam)}
            onOpenOmr={(exam) => setOmrExam(exam)}
            onOpenFlashcards={(exam) => {
              setFlashcardExam(exam);
              setView('flashcard');
            }}
            onUploadExamFileClick={() => fileImportRef.current?.click()}
            onOpenAiGenerate={() => {
              if (!hasAiKey()) setKeyPromptFeature('AI tự tạo đề thi theo chủ đề');
              else setShowAiGenerateModal(true);
            }}
            onOpenAiSettings={() => setShowAiSettingsModal(true)}
            hasCustomAiKey={hasCustomAiKey}
            uploadingFile={uploadingFile}
            uploadElapsedSec={uploadElapsedSec}
            errorMessage={errorBanner}
          />
        )}

        {view === 'studio' && (
          <CreatorStudio
            initialExam={editingExam}
            openAiInitially={studioOpenAi}
            onSave={handleSaveExam}
            onBack={() => setView('home')}
            onExportExam={exportExamAsJson}
            onRequireKey={(featureName) => setKeyPromptFeature(featureName)}
          />
        )}

        {view === 'lobby' && snapshot && (
          <LobbyView
            snapshot={snapshot}
            currentPlayerId={profile.id}
            reactions={reactions}
            chatMessages={chatMessages}
            onUpdateSettings={(settings) =>
              realtimeClient.send({ type: 'room:update_settings', settings })
            }
            onToggleLock={() => realtimeClient.send({ type: 'room:toggle_lock' })}
            onKick={(targetId) => realtimeClient.send({ type: 'room:kick', targetId })}
            onSwitchTeam={() => realtimeClient.send({ type: 'room:switch_team' })}
            onSendReaction={(kind) => realtimeClient.send({ type: 'room:reaction', kind })}
            onSendSticker={(stickerId, text) =>
              realtimeClient.send({ type: 'room:sticker', stickerId, text })
            }
            onSendChat={handleSendChat}
            onStart={() => realtimeClient.send({ type: 'room:start' })}
            onLeave={handleLeaveRoom}
          />
        )}

        {view === 'exam' && snapshot && (
          <ExamModeView
            snapshot={snapshot}
            currentPlayerId={profile.id}
            onProgress={(currentQuestionIndex, answeredCount) =>
              realtimeClient.send({ type: 'exam:progress', currentQuestionIndex, answeredCount })
            }
            onViolation={(reason) => realtimeClient.send({ type: 'exam:violation', reason })}
            onSubmit={(answers: Record<string, AnswerValue>) =>
              realtimeClient.send({ type: 'exam:submit', answers })
            }
            onHostEndExam={() => realtimeClient.send({ type: 'room:end' })}
            onLeaveRoom={handleLeaveRoom}
            onRequireKey={(featureName) => setKeyPromptFeature(featureName)}
          />
        )}

        {view === 'arena' && snapshot && (
          <ArenaGameView
            snapshot={snapshot}
            currentPlayerId={profile.id}
            lastFeedback={lastArenaFeedback}
            reactions={reactions}
            chatMessages={chatMessages}
            inkBlobs={inkBlobs}
            onWipeInkBlob={(blobId) =>
              setInkBlobs((prev) =>
                prev
                  .map((b) => (b.id === blobId ? { ...b, clicksLeft: b.clicksLeft - 1 } : b))
                  .filter((b) => b.clicksLeft > 0)
              )
            }
            sabotageBanner={sabotageBanner}
            frozenNotice={frozenNotice}
            powerUpNotice={powerUpNotice}
            onSubmitAnswer={(questionId, answer, elapsedMs, timedOut) =>
              realtimeClient.send({ type: 'game:answer', questionId, answer, elapsedMs, timedOut })
            }
            onUsePowerUp={(powerUpId: PowerUpId, questionId: string, targetId?: string) =>
              realtimeClient.send({ type: 'game:use_powerup', powerUpId, questionId, targetId })
            }
            onSendReaction={(kind) => realtimeClient.send({ type: 'room:reaction', kind })}
            onSendChat={handleSendChat}
            onHostEndGame={() => realtimeClient.send({ type: 'room:end' })}
            onClearFeedback={clearFeedback}
          />
        )}

        {view === 'results' && snapshot && (
          <ResultsView
            snapshot={snapshot}
            currentPlayerId={profile.id}
            onRetryWrong={handleRetryWrong}
            onBackToLobby={() => realtimeClient.send({ type: 'room:reset_to_lobby' })}
            onGoHome={handleLeaveRoom}
            onEssayGraded={handleEssayGraded}
            onRequireKey={(featureName) => setKeyPromptFeature(featureName)}
          />
        )}

        {view === 'history' && (
          <HistoryView
            entries={history}
            onRetryWrong={handleRetryWrong}
            onClearHistory={() => {
              if (googleUser) clearCloudHistory(googleUser.uid).catch(() => {});
              if (authUser) clearOnlineHistory();
              if (!googleUser && !authUser) saveHistory([]);
              setHistory([]);
            }}
            onBack={() => setView('home')}
          />
        )}

        {view === 'practice' && (
          <PracticeWrongView questions={practiceQuestions} onDone={() => setView('home')} />
        )}

        {view === 'flashcard' && flashcardExam && (
          <FlashcardView
            exam={flashcardExam}
            onCardReviewed={() => setAchievementStats(bumpAchievementStat('flashcardsReviewed', 1))}
            onBack={() => setView('home')}
          />
        )}
      </main>

      {/* Quick Floating Lofi Toggle */}
      <button
        type="button"
        onClick={() => setAudioPrefs((p) => ({ ...p, lofiEnabled: !p.lofiEnabled }))}
        title={audioPrefs.lofiEnabled ? 'Tắt nhạc Lofi' : 'Bật nhạc Lofi'}
        className={`fixed bottom-4 right-4 z-30 h-11 px-3.5 rounded-full border shadow-md flex items-center gap-2 text-xs font-bold cursor-pointer ${
          audioPrefs.lofiEnabled
            ? 'bg-[#4A6FA5] border-[#3A5B8C] text-white'
            : 'bg-white dark:bg-[#182235] border-[#D4DFEE] dark:border-[#2A3A57] text-[#365480] dark:text-[#C5D6EE]'
        }`}
      >
        <Music className="w-4 h-4" />
        <span className="hidden sm:inline">{audioPrefs.lofiEnabled ? 'Lofi: Bật' : 'Lofi'}</span>
      </button>

      {/* Auth Modal (Google Sign-In + Register / Login with username & password) */}
      {authModalTab && (
        <AuthModal
          defaultTab={authModalTab}
          onClose={() => setAuthModalTab(null)}
          onSuccess={handleAuthSuccess}
          onGoogleSignIn={handleGoogleSignIn}
        />
      )}

      {/* AI Exam Generator Modal */}
      {showAiGenerateModal && (
        <AiGenerateExamModal
          onClose={() => setShowAiGenerateModal(false)}
          onRequireKey={(featureName) => setKeyPromptFeature(featureName)}
          onGenerated={async (exam) => {
            setShowAiGenerateModal(false);
            await handleSaveExam(exam);
          }}
        />
      )}

      {/* BYOK AI Settings Modal */}
      {showAiSettingsModal && (
        <AiSettingsModal
          onClose={() => setShowAiSettingsModal(false)}
          onSaved={(cfg) => setHasCustomAiKey(cfg.apiKey.trim().length > 0)}
        />
      )}

      {/* Missing API Key Prompt Popup */}
      {keyPromptFeature && (
        <AiKeyPromptModal
          featureName={keyPromptFeature}
          onClose={() => setKeyPromptFeature(null)}
          onOpenSettings={() => setShowAiSettingsModal(true)}
        />
      )}

      {/* A-Z Onboarding Guide for New Users */}
      {showOnboarding && (
        <OnboardingTourModal
          onClose={() => setShowOnboarding(false)}
          onComplete={() => {
            saveOnboardingDone(true);
            setAchievementStats(markAchievementFlag('onboardingDone', true));
          }}
          onOpenAiSettings={() => setShowAiSettingsModal(true)}
          onOpenAiGenerate={() => {
            if (!hasAiKey()) setKeyPromptFeature('AI tự tạo đề thi theo chủ đề');
            else setShowAiGenerateModal(true);
          }}
        />
      )}

      {/* Share Exam Link & QR Modal */}
      {sharingExam && (
        <ShareExamModal
          exam={sharingExam}
          authorName={profile.nickname || googleUser?.nickname || 'Học viên Blueberry'}
          googleUid={googleUser?.uid}
          onShared={() => setAchievementStats(bumpAchievementStat('examsShared', 1))}
          onClose={() => setSharingExam(null)}
        />
      )}

      {/* Printable 4-Corner OMR & Multi-Page Essay Scanner Modal */}
      {omrExam && (
        <OmrSheetScannerModal
          exam={omrExam}
          onClose={() => setOmrExam(null)}
          onRequireKey={(featureName) => setKeyPromptFeature(featureName)}
        />
      )}

      {/* Shared Exam Preview / Import Modal (?share=<id>) */}
      {sharedImportOpen && (
        <ImportSharedExamModal
          loading={sharedImportLoading}
          error={sharedImportError}
          sharedExam={sharedImportData}
          saving={sharedImportSaving}
          onSaveToLibrary={async (examCopy) => {
            setSharedImportSaving(true);
            await handleSaveExam(examCopy);
            setAchievementStats(bumpAchievementStat('examsImported', 1));
            setSharedImportSaving(false);
            setSharedImportOpen(false);
            clearShareParam();
          }}
          onSaveAndPlay={async (examCopy) => {
            setSharedImportSaving(true);
            await handleSaveExam(examCopy);
            setAchievementStats(bumpAchievementStat('examsImported', 1));
            setSharedImportSaving(false);
            setSharedImportOpen(false);
            clearShareParam();
            if (!profile.nickname.trim()) {
              setErrorBanner('Đã lưu bộ đề! Hãy nhập biệt danh hoặc đăng nhập để mở phòng Leo Núi.');
            } else {
              handleCreateRoom(examCopy, 'peak');
            }
          }}
          onClose={() => {
            setSharedImportOpen(false);
            clearShareParam();
          }}
        />
      )}

      {/* Blueberry Achievements Modal */}
      {showAchievements && (
        <AchievementsModal
          stats={achievementStats}
          exams={exams}
          history={history}
          onClose={() => setShowAchievements(false)}
        />
      )}

      {/* Settings Drawer */}
      {showSettingsDrawer && (
        <div className="fixed inset-0 z-50 bg-[#1B2B44]/50 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-sm bg-white dark:bg-[#182235] h-full p-6 shadow-2xl border-l border-[#DCE6F3] dark:border-[#26344E] flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#EDF2F9] dark:border-[#24324A] pb-4">
                <h2 className="text-lg font-bold">Cài đặt &amp; Tài khoản</h2>
                <button
                  type="button"
                  onClick={() => setShowSettingsDrawer(false)}
                  className="p-2 rounded-lg hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold flex items-center gap-2 min-w-0 truncate">
                    <UserCheck className="w-4 h-4 text-[#4A6FA5] shrink-0" />
                    <span className="truncate">
                      {googleUser
                        ? googleUser.email
                        : authUser
                          ? `@${authUser.username}`
                          : 'Chưa đăng nhập'}
                    </span>
                  </span>
                  {googleUser || authUser ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleLogout();
                        setShowSettingsDrawer(false);
                      }}
                      className="text-xs font-bold text-[#B53440] underline cursor-pointer shrink-0"
                    >
                      Đăng xuất
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSettingsDrawer(false);
                        setAuthModalTab('login');
                      }}
                      className="text-xs font-bold text-[#4A6FA5] underline cursor-pointer shrink-0"
                    >
                      Đăng nhập
                    </button>
                  )}
                </div>
                {authUser && !googleUser && (
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => {
                      setShowSettingsDrawer(false);
                      handleLinkGoogle().catch(() => {});
                    }}
                    className="w-full h-9 rounded-lg bg-white dark:bg-[#182235] border border-[#6BB884] text-[#1E4D2D] dark:text-[#98D8AA] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Liên kết Google để lưu đề vĩnh viễn
                  </button>
                )}
                {googleUser && (
                  <p className="text-[11px] font-semibold text-[#3D6E4C] dark:text-[#98D8AA]">
                    Đã đồng bộ đề thi &amp; lịch sử trên Firebase
                    {authUser ? ` (liên kết @${authUser.username})` : ''}.
                  </p>
                )}
              </div>

              <div className="md:hidden grid grid-cols-3 gap-2">
                <button type="button" onClick={() => { navigateTopLevel('home'); setShowSettingsDrawer(false); }} className="h-9 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] text-xs font-bold cursor-pointer">Trang chủ</button>
                <button type="button" onClick={() => { setEditingExam(undefined); navigateTopLevel('studio'); setShowSettingsDrawer(false); }} className="h-9 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] text-xs font-bold cursor-pointer">Tạo đề</button>
                <button type="button" onClick={() => { navigateTopLevel('history'); setShowSettingsDrawer(false); }} className="h-9 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] text-xs font-bold cursor-pointer">Lịch sử</button>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Giao diện</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setTheme('light')} className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${theme === 'light' ? 'bg-[#4A6FA5] text-white border-[#4A6FA5]' : 'bg-[#F4F7FC] dark:bg-[#101726] border-[#DCE6F3] dark:border-[#24324A]'}`}>
                    <Sun className="w-4 h-4" /><span>Blueberry Day</span>
                  </button>
                  <button type="button" onClick={() => setTheme('dark')} className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${theme === 'dark' ? 'bg-[#4A6FA5] text-white border-[#4A6FA5]' : 'bg-[#F4F7FC] dark:bg-[#101726] border-[#DCE6F3] dark:border-[#24324A]'}`}>
                    <Moon className="w-4 h-4" /><span>Blueberry Night</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Âm thanh</p>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Nhạc Lofi chill</span>
                    <button type="button" onClick={() => setAudioPrefs((p) => ({ ...p, lofiEnabled: !p.lofiEnabled }))} className="text-[#4A6FA5] font-bold cursor-pointer">
                      {audioPrefs.lofiEnabled ? 'Đang bật' : 'Đang tắt'}
                    </button>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={audioPrefs.lofiVolume} onChange={(e) => setAudioPrefs((p) => ({ ...p, lofiVolume: Number(e.target.value) }))} className="w-full accent-[#4A6FA5]" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="flex items-center gap-1.5">
                      {audioPrefs.sfxEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      Âm thanh 8-bit
                    </span>
                    <button type="button" onClick={() => setAudioPrefs((p) => ({ ...p, sfxEnabled: !p.sfxEnabled }))} className="text-[#4A6FA5] font-bold cursor-pointer">
                      {audioPrefs.sfxEnabled ? 'Đang bật' : 'Đang tắt'}
                    </button>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={audioPrefs.sfxVolume} onChange={(e) => setAudioPrefs((p) => ({ ...p, sfxVolume: Number(e.target.value) }))} className="w-full accent-[#6BB884]" />
                </div>
              </div>

              <button type="button" onClick={toggleFullscreen} className="w-full h-11 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                <span>{isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowSettingsDrawer(false);
                  setShowAiSettingsModal(true);
                }}
                className="btn-tactile w-full h-11 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] border-[#D4A900] text-[#22324A] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{hasCustomAiKey ? 'Quản lý AI Key (Đã gắn)' : 'Dán API Key AI (BYOK)'}</span>
              </button>

              <div className="p-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A] text-xs text-[#526580] dark:text-[#A9BAD3] leading-relaxed">
                Key AI riêng (Gemini / OpenAI / Groq / DeepSeek / OpenRouter) chỉ lưu trên trình duyệt của bạn.
              </div>
            </div>
            <p className="text-[11px] text-[#6B7E99]">Blueberry Exam Arena · 4 chế độ chơi · BYOK AI</p>
          </div>
        </div>
      )}

      <footer className="border-t border-[#DCE6F3] dark:border-[#1E2B42] py-5 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B7E99] dark:text-[#96A9C6]">
          <span>Blueberry Exam Arena · Blueberry Study</span>
          <span>BYOK AI (Gemini / OpenAI / Groq / DeepSeek) · 4 Chế độ chơi chất lượng cao</span>
        </div>
      </footer>
    </div>
  );
}
