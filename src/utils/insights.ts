import { MOODS } from '../constants';
import type { AppState, Habit } from '../types';
import { addDays, fmtDate, todayStr } from './date';
import { dueOn, habitRateInRange, isDone, isFrozen, isOnVacation } from './habits';

export interface DetectedInsight {
  id: string;
  title: string;
  text: string;
  tone: 'pos' | 'warn' | 'info';
  habitId?: string;
}

export interface TrendPoint {
  date: string;
  label: string;
  habitPct: number; // 0..100
  moodScore: number | null; // 1..7
  workoutCount: number;
}

export function buildTrendSeries(state: AppState, days: number): TrendPoint[] {
  const end = new Date();
  const active = state.habits.filter((h) => !h.arch);
  const wDays: Record<string, number> = {};
  for (const w of state.wlog) {
    if (w.sets.length) wDays[w.d] = (wDays[w.d] || 0) + 1;
  }

  const pts: TrendPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(end, -i);
    const ds = fmtDate(d);
    let due = 0;
    let done = 0;
    for (const h of active) {
      if (!dueOn(h, d) || isOnVacation(state.set, ds)) continue;
      due++;
      if (isDone(h, ds) || isFrozen(h, ds)) done++;
    }
    const mi = typeof state.mood[ds] === 'number' ? state.mood[ds] : -1;
    const moodScore = mi >= 0 && mi < MOODS.length ? MOODS[mi].score : null;
    pts.push({
      date: ds,
      label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      habitPct: due ? Math.round((done / due) * 100) : 0,
      moodScore,
      workoutCount: wDays[ds] || 0,
    });
  }
  return pts;
}

export function detectPatterns(state: AppState): DetectedInsight[] {
  const out: DetectedInsight[] = [];
  const active = state.habits.filter((h) => !h.arch);
  const end = new Date();
  const t = todayStr();

  // 1. Habit to improve (lowest 14-day rate below 80%)
  if (active.length > 0) {
    let weakestHabit: Habit | null = null;
    let weakestRate = 101;
    for (const h of active) {
      const rate14 = habitRateInRange(h, state.set, 14, t);
      if (rate14 < weakestRate) {
        weakestRate = rate14;
        weakestHabit = h;
      }
    }
    if (weakestHabit && weakestRate < 80) {
      out.push({
        id: 'habit-improve',
        title: `Habit to improve: ${weakestHabit.emoji} ${weakestHabit.name}`,
        text: `At ${weakestRate}% over the last 14 days. Try lowering the daily target or pairing it with an existing morning or evening routine.`,
        tone: 'warn',
        habitId: weakestHabit.id,
      });
    }
  }

  // 2. Mood on strong habit days vs lighter days
  const goodHabitMoods: number[] = [];
  const lowHabitMoods: number[] = [];
  for (let i = 0; i < 45; i++) {
    const d = addDays(end, -i);
    const ds = fmtDate(d);
    const mi = state.mood[ds];
    if (typeof mi !== 'number' || mi < 0 || mi >= MOODS.length) continue;
    let due = 0;
    let done = 0;
    for (const h of active) {
      if (dueOn(h, d)) {
        due++;
        if (isDone(h, ds)) done++;
      }
    }
    if (!due) continue;
    if (done / due >= 0.7) goodHabitMoods.push(MOODS[mi].score);
    else lowHabitMoods.push(MOODS[mi].score);
  }
  if (goodHabitMoods.length >= 3 && lowHabitMoods.length >= 2) {
    const avgGood = goodHabitMoods.reduce((a, b) => a + b, 0) / goodHabitMoods.length;
    const avgLow = lowHabitMoods.reduce((a, b) => a + b, 0) / lowHabitMoods.length;
    if (avgGood - avgLow >= 0.4) {
      out.push({
        id: 'habit-mood',
        title: 'Habits lift your mood',
        text: `On days you complete 70%+ of habits, mood averages ${avgGood.toFixed(1)}/7 vs ${avgLow.toFixed(1)}/7 on lighter days.`,
        tone: 'pos',
      });
    }
  }

  // 3. Best & weakest weekday for habit completion
  if (active.length > 0 && out.length < 3) {
    const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const sums = [0, 0, 0, 0, 0, 0, 0];
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 35; i++) {
      const d = addDays(end, -i);
      const ds = fmtDate(d);
      let due = 0;
      let done = 0;
      for (const h of active) {
        if (dueOn(h, d)) {
          due++;
          if (isDone(h, ds) || isFrozen(h, ds)) done++;
        }
      }
      if (due > 0) {
        const wd = d.getDay();
        sums[wd] += done / due;
        counts[wd]++;
      }
    }
    let bestDay = -1;
    let bestPct = -1;
    let weakDay = -1;
    let weakPct = 2;
    for (let w = 0; w < 7; w++) {
      if (counts[w] < 2) continue;
      const avg = sums[w] / counts[w];
      if (avg > bestPct) {
        bestPct = avg;
        bestDay = w;
      }
      if (avg < weakPct) {
        weakPct = avg;
        weakDay = w;
      }
    }
    if (bestDay >= 0 && bestPct > 0) {
      out.push({
        id: 'best-day',
        title: `${weekdayNames[bestDay]} is your anchor day`,
        text: `You hit ${Math.round(bestPct * 100)}% of scheduled habits on ${weekdayNames[bestDay]}s${
          weakDay >= 0 && weakDay !== bestDay && weakPct < 0.75
            ? `, while ${weekdayNames[weakDay]}s tend to dip (${Math.round(weakPct * 100)}%).`
            : '.'
        }`,
        tone: 'info',
      });
    }
  }

  if (out.length === 0) {
    out.push({
      id: 'starter',
      title: 'Insights appear as you log',
      text: 'Check off a few habits, log your daily mood, or record a workout to surface habits to improve.',
      tone: 'info',
    });
  }

  return out.slice(0, 3);
}

export function workoutDaysInRange(state: AppState, days: number, endIso = todayStr()): number {
  const minIso = fmtDate(addDays(new Date(`${endIso}T12:00:00`), -(days - 1)));
  const set = new Set<string>();
  for (const w of state.wlog) {
    if (w.d >= minIso && w.d <= endIso && w.sets.length > 0) {
      set.add(w.d);
    }
  }
  return set.size;
}
