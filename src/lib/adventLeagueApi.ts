import { apiDelete, apiGet, apiPatch, apiPost, apiPostAdventFast, type ApiResponse } from "@/lib/api";
import type { AdventLeaderboardEntry } from "@/lib/adventLeagueLeaderboard";

export const ADVENT_QUESTIONS_PER_DAY = 10;

export type AdventClientQuestion = {
  index: number;
  questionText: string;
  type?: "choice" | "text" | "distance";
  timeLimitSec?: number;
  category?: string | null;
  bonus?: boolean;
  unit?: string | null;
  options: { id: string; text: string }[];
};

export type AdventAnsweredQuestion = {
  questionIndex: number;
  selectedAnswer: string;
  correct: boolean;
  score: number;
  durationMs: number;
  answerId?: number;
  questionText?: string;
  correctAnswerLabel?: string | null;
  reportStatus?: "open" | "accepted" | "rejected" | null;
};

export type AdventIntegrityReviewNotice = {
  title: string;
  message: string;
  threshold?: number;
  totalScore?: number;
};

export type AdventStartPayload = {
  attemptId: number;
  dayKey: string;
  dayNumber: number;
  questions: AdventClientQuestion[];
  answered: AdventAnsweredQuestion[];
  completed: boolean;
  totalQuestions: number;
  pendingQuestionOpened?: boolean;
  questionOpenedAt?: string | null;
  integrityReviewNotice?: AdventIntegrityReviewNotice | null;
  serverNow: string;
};

export type AdventAnswerResult = {
  questionIndex: number;
  correct: boolean;
  score: number;
  breakdown: { baseScore: number; timeBonus: number };
  explanation?: string | null;
  detail?: string | null;
  suggestion?: string | null;
  suggestionLabel?: string | null;
  correctAnswerLabel?: string | null;
  timedOut?: boolean;
  progress: {
    answered: number;
    total: number;
    correctCount: number;
    totalScore: number;
  };
};

export type AdventCompletePayload = {
  dayKey: string;
  dayNumber?: number;
  totalScore: number;
  questionsCorrect: number;
  questionsAnswered: number;
  totalDurationMs: number;
  answers: AdventAnsweredQuestion[];
};

export type AdventMetaPayload = {
  season: {
    year: number;
    startDate: string;
    quizEndDate?: string;
    endDate: string;
    timezone: string;
    scoringVersion: number;
  };
  todayKey: string;
  active: boolean;
  quizActive?: boolean;
  totalDays: number;
  questionsPerDay: number;
  serverNow: string;
  localTest?: boolean;
  localTestDayKey?: string | null;
};

export type AdventPrizeDrawStatus = {
  entered: boolean;
  joinedAt?: string | null;
};

export type AdventMePayload = {
  totalScore: number;
  daysPlayed: number;
  playedDays: string[];
  scoresByDay: Record<string, number>;
  seasonRank?: number | null;
  catchUpDayKey?: string | null;
  joinDayKey?: string | null;
  prizeDraw?: AdventPrizeDrawStatus;
  startReminder?: { optedIn: boolean; sent: boolean };
};

export type AdventProfileBadge = {
  id: string;
  title: string;
  description: string;
  emoji: string;
  earned: boolean;
};

export type AdventProfileCalendarDay = {
  dayNumber: number;
  dayKey: string;
  status:
    | "locked"
    | "available"
    | "played"
    | "missed"
    | "in_progress"
    | "catch_up"
    | "before_join"
    | "pre_season"
    | "christmas"
    | "final_list"
    | "after_season";
  score?: number;
  label?: string;
};

export type AdventProfileDailyResult = {
  dayKey: string;
  dayNumber: number | null;
  totalScore: number;
  questionsCorrect: number;
  questionsAnswered: number;
  submittedAt: string | null;
  startedAt: string | null;
  completed: boolean;
};

export type AdventProfilePayload = {
  season: {
    year: number;
    startDate: string;
    endDate: string;
    timezone: string;
    totalDays: number;
  };
  todayKey: string;
  totalScore: number;
  seasonRank: number | null;
  daysPlayed: number;
  quizzesCompleted: number;
  quizzesStarted: number;
  currentStreak: number;
  bestStreak: number;
  playedDays: string[];
  scoresByDay: Record<string, number>;
  badges: AdventProfileBadge[];
  calendarDays: AdventProfileCalendarDay[];
  dailyResults: AdventProfileDailyResult[];
};

export async function adventFetchMeta() {
  return apiGet<AdventMetaPayload>("/api/advent/meta");
}

export async function adventFetchMe() {
  return apiGet<AdventMePayload>("/api/advent/me");
}

export async function adventOptInStartReminder() {
  return apiPost<{ optedIn: boolean; sent: boolean }>("/api/advent/remind-me", {});
}

export async function adventFetchProfile() {
  return apiGet<AdventProfilePayload>("/api/advent/profile");
}

export async function adventStartDay(dayKey: string) {
  // Bez CORS preflighta — start inače čeka OPTIONS+POST na Renderu.
  return apiPostAdventFast<AdventStartPayload>("/api/advent/start", { dayKey }, { timeoutMs: 25_000 });
}

export async function adventOpenQuestion(params: { attemptId: number; dayKey: string; questionIndex: number }) {
  return apiPostAdventFast<{ openedAt: string; serverNow: string; timeLimitSec: number; questionIndex: number }>(
    "/api/advent/question-open",
    params,
    { timeoutMs: 12_000 },
  );
}

export async function adventAcceptSuggestion(params: {
  attemptId: number;
  dayKey: string;
  questionIndex: number;
}) {
  return apiPostAdventFast<AdventAnswerResult>("/api/advent/answer/accept-suggestion", params, {
    timeoutMs: 18_000,
  });
}

export async function adventSubmitAnswer(params: {
  attemptId: number;
  dayKey: string;
  questionIndex: number;
  selectedAnswer: string;
  questionStartedAt?: string | null;
  questionShownAt?: string | null;
  answeredAt?: string | null;
  timedOut?: boolean;
}) {
  return apiPostAdventFast<AdventAnswerResult>("/api/advent/answer", params, { timeoutMs: 18_000 });
}

export async function adventWarmDb() {
  return apiGet<{ ok: boolean; serverNow: string }>("/api/advent/warm", { timeoutMs: 8_000 });
}

export async function adventCompleteDay(params: { attemptId: number; dayKey: string }) {
  // Ista brza putanja kao answer — bez CORS preflighta koji na Renderu često uspori završetak.
  return apiPostAdventFast<AdventCompletePayload>("/api/advent/complete", params, { timeoutMs: 25_000 });
}

export async function adventReportAnswer(answerId: number) {
  return apiPost<{ id: number; status: string; created: boolean }>("/api/advent/reports", { answerId });
}

export async function adventFetchPrizeDrawMe() {
  return apiGet<AdventPrizeDrawStatus>("/api/advent/draw/me");
}

export async function adventEnterPrizeDraw() {
  return apiPost<{ entered: boolean; already?: boolean; joinedAt?: string }>("/api/advent/draw/enter", {});
}

export type AdventPrivateLeague = {
  id: number;
  name: string;
  code: string;
  createdAt: string;
  isOwner?: boolean;
  memberCount?: number;
};

export type AdventPrivateLeagueMember = {
  memberId: number;
  username: string;
  joinedAt: string;
  isOwner: boolean;
  isYou: boolean;
};

export type AdventPrivateLeagueScope = "season" | "day";

export type AdventPrivateLeagueDetail = {
  league: AdventPrivateLeague;
  members: AdventPrivateLeagueMember[];
  leaderboard: {
    scope: AdventPrivateLeagueScope;
    dayKey: string | null;
    dayAvailable: boolean;
    entries: AdventLeaderboardEntry[];
    self: AdventLeaderboardEntry | null;
  };
  updatedAt: string;
};

export async function adventFetchMyLeagues() {
  return apiGet<{ leagues: AdventPrivateLeague[] }>("/api/advent/leagues/mine");
}

export async function adventCreateLeague(name: string) {
  return apiPost<{ league: AdventPrivateLeague }>("/api/advent/leagues", { name });
}

export async function adventJoinLeague(code: string) {
  return apiPost<{ league: AdventPrivateLeague; alreadyMember: boolean }>("/api/advent/leagues/join", { code });
}

export async function adventFetchLeagueDetail(leagueId: number, scope: AdventPrivateLeagueScope = "season") {
  return apiGet<AdventPrivateLeagueDetail>(`/api/advent/leagues/${leagueId}?scope=${scope}`);
}

export async function adventRenameLeague(leagueId: number, name: string) {
  return apiPatch<{ league: { id: number; name: string } }>(`/api/advent/leagues/${leagueId}`, { name });
}

export async function adventRemoveLeagueMember(leagueId: number, memberId: number) {
  return apiDelete<{ removed: boolean; username: string }>(`/api/advent/leagues/${leagueId}/members/${memberId}`);
}

export async function adventLeaveLeague(leagueId: number) {
  return apiPost<{ left: boolean; deleted: boolean; newOwner: string | null }>(
    `/api/advent/leagues/${leagueId}/leave`,
    {},
  );
}

export function isApiError<T>(res: ApiResponse<T>): res is { success: false; message: string; code?: string } {
  return !res.success;
}