import type { Goal } from "@/lib/scoring";
import type { ActivityLevel, Sex } from "@/lib/health";

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  age: number | null;
  sex: Sex;
  activity_level: ActivityLevel;
  goal: Goal;
  target_weight_kg: number | null;
  daily_calorie_target: number | null;
  step_goal: number;
  phone_budget_minutes: number;
  burn_target: number;
  current_streak: number;
  longest_streak: number;
  onboarded: boolean;
  leaderboard_opt_in: boolean;
  created_at: string;
  updated_at: string;
}

export interface DailyLog {
  id: string;
  user_id: string;
  log_date: string;
  steps: number;
  phone_minutes: number;
  sleep_minutes: number;
  calories_in: number;
  calories_out: number;
  score: number;
  score_breakdown: unknown;
  created_at: string;
  updated_at: string;
}

export interface LeaderboardRow {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  weekly_points: number;
  best_score: number;
  streak: number;
  rank: number;
  is_me: boolean;
}

export interface MyRank {
  display_name: string;
  avatar_url: string | null;
  weekly_points: number;
  streak: number;
  rank: number;
  total_players: number;
}

/** Shape the AI returns for a daily analysis. Validated with zod on arrival. */
export interface DailyAnalysis {
  headline: string;
  summary: string;
  biggestWin: string;
  weakestLink: string;
  recommendations: { title: string; body: string; icon: string }[];
  tomorrowFocus: string;
}

export interface WeightPlanNarrative {
  strategy: string;
  reasoning: string;
  milestones: string[];
}
