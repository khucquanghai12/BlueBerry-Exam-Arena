export type QuestionType =
  | 'mcq_single'
  | 'mcq_multi'
  | 'true_false'
  | 'short_answer'
  | 'essay';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface TrueFalseStatement {
  id: string;
  text: string;
  isTrue: boolean;
}

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  points: number;
  options?: QuestionOption[];
  correctOptionIds?: string[];
  subStatements?: TrueFalseStatement[];
  shortAnswers?: string[];
  numericTolerance?: number;
  rubric?: string;
  sampleSolution?: string;
  explanation?: string;
  timeLimitSec?: number;
}

export interface Exam {
  id: string;
  ownerId?: string;
  title: string;
  subject: string;
  description: string;
  durationMinutes: number;
  questions: Question[];
  createdAt: number;
  updatedAt: number;
}

export type GameMode = 'exam' | 'peak' | 'race' | 'survival';

export type PowerUpId = 'earthquake' | 'ink_splat' | 'freeze' | 'shuffle_trap' | 'shield';

export interface SabotageEvent {
  id: string;
  kind: PowerUpId;
  fromId: string;
  fromNickname: string;
  targetId: string;
  targetNickname: string;
  blockedByShield: boolean;
  message: string;
  timestamp: number;
}

export type AvatarId =
  | 'scholar'
  | 'crown'
  | 'leaf'
  | 'glasses'
  | 'cap'
  | 'star'
  | 'sleepy'
  | 'chef';

export interface AuthUser {
  id: string;
  username: string;
  nickname: string;
  avatarId: AvatarId;
  color: string;
  createdAt: number;
}

export interface PlayerProfile {
  id: string;
  nickname: string;
  avatarId: AvatarId;
  color: string;
  username?: string;
}

export interface RoomSettings {
  mode: GameMode;
  mountainSteps: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  enablePowerUps: boolean;
  durationMinutes: number;
  allowInstantFeedback: boolean;
  antiCheatEnabled: boolean;
  slipOnWrong: boolean;
}

export interface ViolationLog {
  id: string;
  playerId: string;
  nickname: string;
  reason: 'tab_switch' | 'fullscreen_exit' | 'window_blur';
  timestamp: number;
}

export interface ChatStickerMessage {
  id: string;
  playerId: string;
  nickname: string;
  avatarId: AvatarId;
  stickerId: string;
  text: string;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  nickname: string;
  avatarId: AvatarId;
  text: string;
  kind: 'text' | 'sticker' | 'system';
  timestamp: number;
}

export interface SharedExam {
  id: string;
  ownerId?: string;
  authorName: string;
  title: string;
  subject: string;
  description: string;
  durationMinutes: number;
  questions: Question[];
  visibility: 'link';
  createdAt: number;
}

export interface ReactionBurst {
  id: string;
  playerId: string;
  nickname: string;
  kind: 'heart' | 'clap' | 'laugh' | 'fire' | 'berry' | 'wow';
  timestamp: number;
}

export interface AnswerValue {
  selectedOptionIds?: string[];
  trueFalseMap?: Record<string, boolean>;
  shortText?: string;
  essayText?: string;
  essayImageBase64?: string;
  essayImageMime?: string;
}

export interface EssayBreakdownItem {
  criterion: string;
  earned: number;
  max: number;
  comment: string;
}

export interface EssayGradeResult {
  score: number;
  maxPoints: number;
  breakdown: EssayBreakdownItem[];
  mistakes: string[];
  missingKeywords: string[];
  modelAnswer: string;
  encouragement: string;
}

export interface QuestionResult {
  questionId: string;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
  autoGraded: boolean;
  essayGrade?: EssayGradeResult;
  explanation?: string;
}

export interface RoomPlayer {
  id: string;
  nickname: string;
  avatarId: AvatarId;
  color: string;
  isHost: boolean;
  connected: boolean;
  // Team assignment (for tug_of_war)
  team: 'blue' | 'gold';
  // Progress & scoring
  score: number;
  step: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  wrongCount: number;
  answeredCount: number;
  currentQuestionIndex: number;
  submitted: boolean;
  submittedAt?: number;
  violationsCount: number;
  // Survival mode lives
  lives: number;
  eliminated: boolean;
  // Quick Race progress (0 to 1000 meters)
  raceDistance: number;
  nitroActive: boolean;
  // Boss / gold kept optional for legacy history compatibility
  bossDamage: number;
  gold: number;
  // Active defenses & sabotage statuses
  shieldActive: boolean;
  doubleActive: boolean;
  frozenUntil: number;
  earthquakeUntil: number;
  shuffleTrapUntil: number;
  dazedUntil: number;
  powerUps: Record<PowerUpId, number>;
}

export type RoomStatus = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'FINISHED';

export interface QuestionStat {
  questionId: string;
  prompt: string;
  type: QuestionType;
  attempts: number;
  correct: number;
  accuracy: number;
}

export interface PlayerSubmissionSummary {
  playerId: string;
  nickname: string;
  avatarId: AvatarId;
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  step: number;
  maxStreak: number;
  submittedAt?: number;
  violationsCount: number;
  answers: Record<string, AnswerValue>;
  results: Record<string, QuestionResult>;
}

export interface RoomSnapshot {
  code: string;
  hostId: string;
  status: RoomStatus;
  locked: boolean;
  examTitle: string;
  examSubject: string;
  totalQuestions: number;
  filteredOutEssayCount: number;
  settings: RoomSettings;
  players: RoomPlayer[];
  questions: Question[];
  countdownEndsAt?: number;
  startedAt?: number;
  endsAt?: number;
  winnerId?: string;
  winnerTeam?: 'blue' | 'gold' | 'draw';
  // Mode-specific server-authoritative arena state
  tugPosition: number;
  bossHp: number;
  bossMaxHp: number;
  tileMultipliers: Record<string, number>;
  sabotageFeed: SabotageEvent[];
  stickers: ChatStickerMessage[];
  chatMessages: ChatMessage[];
  violations: ViolationLog[];
  questionStats: QuestionStat[];
  submissions: Record<string, PlayerSubmissionSummary>;
  serverTime: number;
}

export interface HistoryEntry {
  id: string;
  roomCode: string;
  examTitle: string;
  examSubject: string;
  mode: GameMode;
  playedAt: number;
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  rank: number;
  totalPlayers: number;
  wrongQuestions: Question[];
  answers: Record<string, AnswerValue>;
  results: Record<string, QuestionResult>;
}

export type ActiveView =
  | 'home'
  | 'studio'
  | 'lobby'
  | 'exam'
  | 'arena'
  | 'results'
  | 'history'
  | 'practice'
  | 'flashcard';
