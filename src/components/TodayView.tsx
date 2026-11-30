import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Plus,
  X,
} from 'lucide-react';
import { MOODS, QUOTES } from '../constants';
import type { AppState, AppTab, Habit } from '../types';
import { addDays, fmtDate, formatTime12, shortDate, todayStr, weekStart } from '../utils/date';
import { dueOn, isDone, isOnVacation, streakOf, targetOf, valOf } from '../utils/habits';
import { detectPatterns, workoutDaysInRange } from '../utils/insights';

interface TodayViewProps {
  state: AppState;
  onToggleHabitToday: (habit: Habit) => void;
  onSetMoodToday: (moodIndex: number) => void;
  onOpenHabitDetail: (habitId: string) => void;
  onOpenNewHabit: () => void;
  onOpenNewJournal: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onDismissRecap: (weekIso: string) => void;
  onLoadStarterDemo: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  onToggleHabitToday,
  onSetMoodToday,
  onOpenHabitDetail,
  onOpenNewHabit,
  onOpenNewJournal,
  onNavigateTab,
  onDismissRecap,
  onLoadStarterDemo,
}) => {
  const now = new Date();
  const t = todayStr();
  const hour = now.getHours();
  const moment = hour >= 5 && hour < 12 ? 'morning' : hour >= 17 || hour < 5 ? 'evening' : 'day';

  const greetingText = useMemo(() => {
    const base = moment === 'morning' ? 'Good morning' : moment === 'evening' ? 'Good evening' : 'Good afternoon';
    return state.set.uname ? `${base}, ${state.set.uname}` : base;
  }, [moment, state.set.uname]);

  const quote = useMemo(() => {
    const dayIndex = Math.floor(now.getTime() / 86400000);
    return QUOTES[dayIndex % QUOTES.length];
  }, []);

  const activeHabits = useMemo(() => state.habits.filter((h) => !h.arch), [state.habits]);
  const onVac = isOnVacation(state.set, t);

  const { dueHabits, doneHabits, remainingHabits, pct, bestStreak } = useMemo(() => {
    const due = activeHabits.filter((h) => dueOn(h, now));
    const done = due.filter((h) => isDone(h, t));
    const rem = due.filter((h) => !isDone(h, t));
    const p = due.length ? Math.round((done.length / due.length) * 100) : 0;
    let best = 0;
    for (const h of activeHabits) {
      const s = streakOf(h, state.set, t);
      if (s > best) best = s;
    }
    return { dueHabits: due, doneHabits: done, remainingHabits: rem, pct: p, bestStreak: best };
  }, [activeHabits, state.set, t, now]);

  const focusHabits = useMemo(() => {
    if (moment === 'morning') {
      const morning = remainingHabits.filter((h) => h.section === 'morning');
      return (morning.length ? morning : remainingHabits).slice(0, 4);
    }
    if (moment === 'evening') {
      const evening = remainingHabits.filter((h) => h.section === 'evening');
      return (evening.length ? evening : remainingHabits).slice(0, 4);
    }
    return remainingHabits.slice(0, 4);
  }, [moment, remainingHabits]);

  const todayJournal = useMemo(
    () => state.jr.filter((e) => e.date === t).sort((a, b) => b.createdAt - a.createdAt),
    [state.jr, t]
  );

  const weekWorkouts = useMemo(() => workoutDaysInRange(state, 7, t), [state, t]);
  const insights = useMemo(() => detectPatterns(state), [state]);
  const primaryInsight = insights[0] && insights[0].id !== 'starter' ? insights[0] : null;

  const todayMoodIdx = typeof state.mood[t] === 'number' ? state.mood[t] : -1;

  // Sunday / end-of-week recap
  const curWeekIso = fmtDate(weekStart(now));
  const showRecap = now.getDay() === 0 && state.set.recapHiddenWeek !== curWeekIso && activeHabits.length > 0;
  const weeklyRecap = useMemo(() => {
    if (!showRecap) return null;
    const ws = weekStart(now);
    let totalDue = 0;
    let totalDone = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      const ds = fmtDate(d);
      if (ds > t) break;
      for (const h of activeHabits) {
        if (dueOn(h, d)) {
          totalDue++;
          if (isDone(h, ds)) totalDone++;
        }
      }
    }
    const rate = totalDue ? Math.round((totalDone / totalDue) * 100) : 0;
    const jrCount = state.jr.filter((e) => e.date >= curWeekIso && e.date <= t).length;
    return { rate, jrCount, weekWorkouts };
  }, [showRecap, activeHabits, state.jr, curWeekIso, t, weekWorkouts, now]);

  const isFreshEmpty = activeHabits.length === 0 && state.jr.length === 0 && state.wlog.length === 0;

  return (
    <div className="space-y-7">
      {/* Page Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-5 border-b-[3px] border-[var(--border-strong)]">
        <div className="min-w-0">
          <div className="brutal-label">
            {now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
            {onVac ? ' · VACATION ACTIVE' : ''}
          </div>
          <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-bold uppercase tracking-tight leading-[0.95] text-[var(--ink)] mt-3">
            {greetingText}
          </h1>
          <p className="font-mono-num text-xs sm:text-sm text-[var(--ink-2)] mt-3 max-w-xl border-y border-[var(--border)] py-2">
            &ldquo;{quote}&rdquo;
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenNewHabit}
            className="brutal-btn-dark inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-sm sm:text-base font-bold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New habit</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewJournal}
            className="brutal-btn inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-sm sm:text-base font-bold whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            <span>Write</span>
          </button>
        </div>
      </div>

      {/* Empty Starter Banner if completely fresh */}
      {isFreshEmpty && (
        <section className="brutal-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="brutal-label">Get started</div>
            <h2 className="font-display text-2xl font-bold uppercase text-[var(--ink)] mt-2">
              Start building daily momentum
            </h2>
            <p className="font-mono-num text-xs text-[var(--muted)] mt-1 max-w-xl">
              Create your first habit, write a journal reflection, or load sample data to explore immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoadStarterDemo}
              className="brutal-btn px-4 py-2.5 min-h-[44px] text-sm font-bold whitespace-nowrap"
            >
              Load sample data
            </button>
            <button
              type="button"
              onClick={onOpenNewHabit}
              className="brutal-btn-dark px-4 py-2.5 min-h-[44px] text-sm font-bold whitespace-nowrap"
            >
              Create habit
            </button>
          </div>
        </section>
      )}

      {/* Weekly Recap (Sundays) */}
      {weeklyRecap && (
        <section className="brutal-panel p-5 flex items-center justify-between gap-4">
          <div>
            <div className="brutal-label">Weekly recap</div>
            <p className="font-mono-num text-sm text-[var(--ink)] mt-2">
              <span className="font-bold">{weeklyRecap.rate}%</span> habit consistency ·{' '}
              <span className="font-bold">{weeklyRecap.jrCount}</span> journal entries ·{' '}
              <span className="font-bold">{weeklyRecap.weekWorkouts}</span> workout days this week
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDismissRecap(curWeekIso)}
            aria-label="Dismiss weekly recap"
            className="min-h-[40px] min-w-[40px] border-2 border-[var(--border-strong)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--surface-2)]"
          >
            <X className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Primary Asymmetric Grid: Left (7 cols) + Right (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-7 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-6 sm:space-y-7">
          {/* Core Metric: Daily Habits Panel */}
          <section className="brutal-panel p-5 sm:p-8">
            <div className="brutal-label">Core metric · Daily habits</div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-6 my-5 sm:my-6">
              <div
                className="w-28 h-28 sm:w-36 sm:h-36 shrink-0 mx-auto sm:mx-0 border-[8px] sm:border-[10px] border-[var(--border-strong)] bg-[var(--surface)] flex flex-col items-center justify-center"
                role="img"
                aria-label={`${pct}% of habits completed`}
              >
                <span className="font-display text-4xl sm:text-5xl font-bold tabular-nums text-[var(--ink)] leading-none">
                  {pct}%
                </span>
                <span className="font-mono-num text-[10px] font-bold uppercase text-[var(--muted)] mt-1">
                  complete
                </span>
              </div>

              <div className="flex-1 min-w-0 text-center sm:text-left">
                <div className="font-display text-4xl sm:text-5xl font-bold tabular-nums text-[var(--ink)] leading-none">
                  {doneHabits.length}/{dueHabits.length}
                </div>
                <div className="font-display text-base sm:text-lg font-bold uppercase tracking-wide text-[var(--ink)] mt-2">
                  Habits completed today
                </div>

                <div className="mt-2.5 font-mono-num text-xs text-[var(--muted)] uppercase">
                  Streak: {String(bestStreak).padStart(2, '0')}D · Active:{' '}
                  {String(activeHabits.length).padStart(2, '0')} ·{' '}
                  {moment === 'morning'
                    ? 'Morning'
                    : moment === 'evening'
                    ? 'Evening'
                    : 'Midday'}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab('habits')}
                  className="mt-3 inline-flex items-center gap-1.5 font-mono-num text-xs font-bold uppercase text-[var(--ink)] border-b-2 border-[var(--ink)] hover:opacity-75"
                >
                  <span>Open habits</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="h-[3px] bg-[var(--border-strong)] my-5 sm:my-6" />

            {/* Queue List */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="brutal-label">
                  {remainingHabits.length > 0 ? 'Queue' : 'Cleared'}
                </div>
                {dueHabits.length > 0 && (
                  <span className="font-mono-num text-xs font-bold uppercase text-[var(--muted)]">
                    {remainingHabits.length} remaining
                  </span>
                )}
              </div>

              {dueHabits.length === 0 ? (
                <div className="py-3 font-mono-num text-xs text-[var(--muted)] flex flex-wrap items-center justify-between gap-3">
                  <span>No habits scheduled for {shortDate(t)}.</span>
                  <button
                    type="button"
                    onClick={onOpenNewHabit}
                    className="font-bold uppercase text-[var(--ink)] border-b-2 border-[var(--ink)] whitespace-nowrap"
                  >
                    + Add habit
                  </button>
                </div>
              ) : remainingHabits.length === 0 ? (
                <div className="py-3 font-mono-num text-xs font-bold uppercase text-[var(--good)]">
                  All scheduled habits cleared today.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {focusHabits.map((h) => {
                    const val = valOf(h, t);
                    const target = targetOf(h);
                    const s = streakOf(h, state.set, t);
                    return (
                      <div
                        key={h.id}
                        className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0"
                      >
                        <button
                          type="button"
                          onClick={() => onToggleHabitToday(h)}
                          aria-label={`Log ${h.name}`}
                          className="w-11 h-11 border-[3px] border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--ink)] hover:text-[var(--surface)] flex items-center justify-center font-mono-num text-xs font-bold transition-colors shrink-0"
                        >
                          {h.type === 'count' || h.type === 'time' ? (
                            <span>
                              {val}/{target}
                            </span>
                          ) : (
                            <Check className="w-5 h-5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenHabitDetail(h.id)}
                          className="flex-1 min-w-0 text-left hover:opacity-75 transition-opacity"
                        >
                          <div className="font-display text-base sm:text-lg font-bold uppercase text-[var(--ink)] truncate">
                            {h.emoji} {h.name}
                          </div>
                          <div className="font-mono-num text-[11px] uppercase text-[var(--muted)] truncate mt-0.5">
                            Type: {h.cat}
                            {h.remTimes[0] ? ` · ${formatTime12(h.remTimes[0])}` : ''}
                            {s > 0 ? ` · Streak: ${s}D` : ''}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Inverted Stark Contrast Pattern Insight Card (only shown when real insights exist) */}
          {primaryInsight && (
            <section className="brutal-panel-inverted p-5 sm:p-7 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="brutal-label-inverted">Pattern insight</div>
                <h3 className="font-display text-xl sm:text-2xl font-bold uppercase mt-3 leading-tight">
                  {primaryInsight.title}
                </h3>
                <p className="font-mono-num text-xs sm:text-sm opacity-85 mt-2 leading-relaxed">
                  {primaryInsight.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('insights')}
                className="px-4 py-2.5 min-h-[42px] border-2 border-[var(--surface)] bg-[var(--surface)] text-[var(--ink)] font-display text-sm font-bold uppercase tracking-wide hover:opacity-90 shrink-0 self-start whitespace-nowrap"
              >
                Insights
              </button>
            </section>
          )}
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Mood Status Input */}
          <section className="brutal-panel p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="brutal-label">Status input</div>
                <h2 className="font-display text-xl sm:text-2xl font-bold uppercase text-[var(--ink)] mt-3">
                  How are you feeling?
                </h2>
                <p className="font-mono-num text-xs uppercase text-[var(--muted)] mt-1">
                  {todayMoodIdx >= 0
                    ? `Current: ${MOODS[todayMoodIdx].emoji} ${MOODS[todayMoodIdx].label}`
                    : 'Tap once to log today'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('journal')}
                className="font-mono-num text-xs font-bold uppercase text-[var(--ink)] border-b-2 border-[var(--ink)] whitespace-nowrap"
              >
                History
              </button>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mt-4">
              {MOODS.map((m, idx) => {
                const selected = todayMoodIdx === idx;
                return (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => onSetMoodToday(idx)}
                    title={m.label}
                    aria-label={m.label}
                    aria-pressed={selected}
                    className={`flex flex-col items-center justify-center py-2.5 min-h-[52px] border transition-colors ${
                      selected
                        ? 'border-[3px] border-[var(--border-strong)] bg-[var(--ink)] text-[var(--surface)]'
                        : 'border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <span className="text-xl leading-none">{m.emoji}</span>
                    <span
                      className={`font-mono-num text-[9px] uppercase mt-1 truncate max-w-full px-0.5 ${
                        selected ? 'text-[var(--surface)]' : 'text-[var(--muted)]'
                      }`}
                    >
                      {m.label.slice(0, 4)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Journal & Workouts Split Glance */}
          <div className="grid grid-cols-2 gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => onNavigateTab('journal')}
              className="brutal-panel text-left p-4 sm:p-5 hover:translate-x-[-2px] hover:translate-y-[-2px] transition-transform"
            >
              <div className="brutal-label">Log</div>
              <div className="font-display text-xl sm:text-2xl font-bold uppercase text-[var(--ink)] mt-3">
                Journal
              </div>
              <div className="font-mono-num text-[11px] sm:text-xs uppercase text-[var(--muted)] mt-1 truncate">
                {todayJournal.length > 0
                  ? `${todayJournal.length} logged today`
                  : `${state.jr.length} entries`}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('workouts')}
              className="brutal-panel text-left p-4 sm:p-5 hover:translate-x-[-2px] hover:translate-y-[-2px] transition-transform"
            >
              <div className="brutal-label">Training</div>
              <div className="font-display text-xl sm:text-2xl font-bold uppercase text-[var(--ink)] mt-3">
                Workouts
              </div>
              <div className="font-mono-num text-[11px] sm:text-xs uppercase text-[var(--muted)] mt-1">
                {weekWorkouts}/4 this wk
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
