import type { Profile } from "@/lib/supabase/types";
import { DEFAULT_TARGETS, type ScoringTargets } from "@/lib/scoring";

/**
 * Turns a stored profile into the targets the scoring engine expects,
 * falling back to defaults for anything onboarding has not filled in yet.
 */
export function targetsForProfile(profile: Pick<
  Profile,
  "step_goal" | "phone_budget_minutes" | "burn_target" | "daily_calorie_target"
>): ScoringTargets {
  return {
    ...DEFAULT_TARGETS,
    stepGoal: profile.step_goal || DEFAULT_TARGETS.stepGoal,
    phoneBudgetMinutes: profile.phone_budget_minutes || DEFAULT_TARGETS.phoneBudgetMinutes,
    burnTarget: profile.burn_target || DEFAULT_TARGETS.burnTarget,
    calorieTarget: profile.daily_calorie_target || DEFAULT_TARGETS.calorieTarget,
  };
}
