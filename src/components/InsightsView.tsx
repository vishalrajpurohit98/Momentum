import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Heart,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { MOODS } from '../constants';
import type { AppState } from '../types';
import { addDays, fmtDate, niceDate, todayStr } from '../utils/date';
import { bestStreakOf, dueOn, habitRateInRange, isDone, isFrozen, streakOf } from '../utils/habits';
import { buildTrendSeries, detectPatterns, workoutDaysInRange } from '../utils/insights';

interface InsightsViewProps {
  state: AppState;
  onOpenHabitDetail: (habitId: string) => void;
}

type InsightsSubTab = 'overview' | 'habits' | 'wellness';
type RangeDays = 7 | 30 | 90 | 365;

export const InsightsView: React.FC<InsightsViewProps> = ({ state, onOpenHabitDetail }) => {
  const [subTab, setSubTab] = useState<InsightsSubTab>('overview');
  const [rangeDays, setRangeDays] = useState<RangeDays>(30);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const now = new Date();
  const t = todayStr();
  const [calMonth, setCalMonth] = useState<{ year: number; month: number }>({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [selectedDate, setSelectedDate] = useState<string>(t);

  const activeHabits = useMemo(() => state.habits.filter((h) => !h.arch), [state.habits]);

  // Top KPI Metrics
  const kpis = useMemo(() => {
    let bestCurrent = 0;
    let bestAllTime = 0;
    let sumRates = 0;

    for (const h of activeHabits) {
      const cur = streakOf(h, state.set, t);
      const best = bestStreakOf(h, state.set);
      if (cur > bestCurrent) bestCurrent = cur;
      if (best > bestAllTime) bestAllTime = best;
      sumRates += habitRateInRange(h, state.set, 30, t);
    }
    const avgRate = activeHabits.length ? Math.round(sumRates / activeHabits.length) : 0;

    // 30D Average mood
    let moodSum = 0;
    let moodCnt = 0;
    for (let i = 0; i < 30; i++) {
      const ds = fmtDate(addDays(now, -i));
      const mi = state.mood[ds];
      if (typeof mi === 'number' && mi >= 0 && mi < MOODS.length) {
        moodSum += MOODS[mi].score;
        moodCnt++;
      }
    }
    const avgMood = moodCnt ? (moodSum / moodCnt).toFixed(1) : '—';
    const wk30 = workoutDaysInRange(state, 30, t);

    return { bestCurrent, bestAllTime, avgRate, avgMood, moodCnt, wk30 };
  }, [activeHabits, state, t]);

  const series = useMemo(() => buildTrendSeries(state, rangeDays), [state, rangeDays]);
  const patterns = useMemo(() => detectPatterns(state), [state]);

  // Habit rankings
  const habitMetrics = useMemo(() => {
    return activeHabits
      .map((h) => ({
        habit: h,
        rate30: habitRateInRange(h, state.set, 30, t),
        streak: streakOf(h, state.set, t),
        best: bestStreakOf(h, state.set),
      }))
      .sort((a, b) => b.rate30 - a.rate30);
  }, [activeHabits, state.set, t]);

  const topHabit = habitMetrics[0] || null;
  const improveHabit =
    habitMetrics.length > 0
      ? habitMetrics[habitMetrics.length - 1]
      : null;

  // Mood distribution & drivers (last 60 days)
  const moodStats = useMemo(() => {
    const counts = MOODS.map(() => 0);
    const driverMap: Record<string, number> = {};
    let total = 0;
    for (let i = 0; i < 60; i++) {
      const ds = fmtDate(addDays(now, -i));
      const mi = state.mood[ds];
      if (typeof mi === 'number' && mi >= 0 && mi < MOODS.length) {
        counts[mi]++;
        total++;
      }
      const note = state.moodNotes[ds];
      if (note) {
        for (const part of note.split(',')) {
          const clean = part.trim();
          if (clean) driverMap[clean] = (driverMap[clean] || 0) + 1;
        }
      }
    }
    const topDrivers = Object.entries(driverMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    return { counts, total, topDrivers };
  }, [state.mood, state.moodNotes]);

  // Exercise PRs
  const exercisePrs = useMemo(() => {
    return state.exs
      .filter((e) => e.active)
      .map((ex) => {
        const logs = state.wlog.filter((w) => w.exId === ex.id);
        let maxVal = 0;
        for (const l of logs) {
          for (const v of l.sets) {
            if (v > maxVal) maxVal = v;
          }
        }
        return { ex, maxVal, sessions: logs.length };
      })
      .filter((x) => x.sessions > 0)
      .sort((a, b) => b.sessions - a.sessions);
  }, [state.exs, state.wlog]);

  // SVG Chart Geometry
  const chartGeom = useMemo(() => {
    const w = 640;
    const h = 210;
    const padL = 34;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = series.length;

    const xOf = (idx: number) =>
      n <= 1 ? padL + plotW / 2 : padL + (idx / (n - 1)) * plotW;
    const yOfPct = (pct: number) => padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;
    const yOfMood = (score: number) => padT + plotH - ((score - 1) / 6) * plotH;

    const linePath = series
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOfPct(p.habitPct).toFixed(1)}`)
      .join(' ');
    const areaPath =
      series.length > 0
        ? `${linePath} L ${xOf(series.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';

    const moodPts = series
      .map((p, i) => (p.moodScore !== null ? { idx: i, x: xOf(i), y: yOfMood(p.moodScore) } : null))
      .filter((p): p is { idx: number; x: number; y: number } => p !== null);

    const moodPath = moodPts
      .map((pt, k) => `${k === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    return { w, h, padL, padR, padT, padB, plotH, xOf, yOfPct, linePath, areaPath, moodPts, moodPath };
  }, [series]);

  const activePoint =
    hoverIdx !== null && series[hoverIdx]
      ? series[hoverIdx]
      : series[series.length - 1] || null;

  // Cross-activity calendar cells
  const workoutDateSet = useMemo(
    () => new Set(state.wlog.filter((w) => w.sets.length > 0).map((w) => w.d)),
    [state.wlog]
  );

  const calCells = useMemo(() => {
    const first = new Date(calMonth.year, calMonth.month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Mon=0
    const daysInMon = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
    const cells: {
      ds: string;
      day: number;
      hasHabit: boolean;
      hasMood: boolean;
      hasWorkout: boolean;
    }[] = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ ds: '', day: 0, hasHabit: false, hasMood: false, hasWorkout: false });
    }
    for (let d = 1; d <= daysInMon; d++) {
      const ds = `${calMonth.year}-${String(calMonth.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasHabit = activeHabits.some((h) => isDone(h, ds) || isFrozen(h, ds));
      const hasMood = typeof state.mood[ds] === 'number';
      const hasWorkout = workoutDateSet.has(ds);
      cells.push({ ds, day: d, hasHabit, hasMood, hasWorkout });
    }
    return cells;
  }, [calMonth, activeHabits, state.mood, workoutDateSet]);

  const selectedBreakdown = useMemo(() => {
    const dObj = new Date(`${selectedDate}T12:00:00`);
    const due = activeHabits.filter((h) => dueOn(h, dObj));
    const done = due.filter((h) => isDone(h, selectedDate) || isFrozen(h, selectedDate));
    const mi = typeof state.mood[selectedDate] === 'number' ? state.mood[selectedDate] : -1;
    const mood = mi >= 0 && mi < MOODS.length ? MOODS[mi] : null;
    const moodNote = state.moodNotes[selectedDate] || '';
    const workouts = state.wlog.filter((w) => w.d === selectedDate);
    const journals = state.jr.filter((j) => j.date === selectedDate);
    return { due, done, mood, moodNote, workouts, journals };
  }, [selectedDate, activeHabits, state.mood, state.moodNotes, state.wlog, state.jr]);

  const monthLabel = new Date(calMonth.year, calMonth.month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      {/* Header + Segmented View Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b-[3px] border-[var(--border-strong)]">
        <div className="min-w-0">
          <div className="brutal-label">05 · Trends &amp; Focus</div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight leading-none text-[var(--ink)] mt-2.5">
            Insights
          </h1>
          <p className="font-mono-num text-xs text-[var(--muted)] mt-2">
            Personal trends across habits, mood, and training.
          </p>
        </div>

        <div
          className="grid grid-cols-3 sm:inline-grid border-[3px] border-[var(--border-strong)] bg-[var(--surface)] w-full sm:w-auto shrink-0"
          role="tablist"
          aria-label="Insights sections"
        >
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'habits', label: 'Habits' },
              { id: 'wellness', label: 'Wellness' },
            ] as { id: InsightsSubTab; label: string }[]
          ).map((tab, idx) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3 sm:px-4 py-2.5 min-h-[42px] font-display text-xs sm:text-sm font-bold uppercase tracking-wide transition-colors whitespace-nowrap ${
                idx > 0 ? 'border-l-2 border-[var(--border-strong)]' : ''
              } ${
                subTab === tab.id
                  ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                  : 'text-[var(--ink)] hover:bg-[var(--surface-2)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="brutal-panel p-4">
          <div className="flex items-center justify-between font-mono-num text-[11px] font-bold uppercase text-[var(--muted)]">
            <span>Best streak</span>
            <Flame className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            {kpis.bestCurrent}d
          </div>
          <p className="font-mono-num text-[11px] text-[var(--muted)] mt-1">
            All-time: {kpis.bestAllTime}d
          </p>
        </div>

        <div className="brutal-panel p-4">
          <div className="flex items-center justify-between font-mono-num text-[11px] font-bold uppercase text-[var(--muted)]">
            <span>30D rate</span>
            <TrendingUp className="w-4 h-4 text-[var(--good)]" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            {kpis.avgRate}%
          </div>
          <p className="font-mono-num text-[11px] text-[var(--muted)] mt-1">
            {activeHabits.length} active
          </p>
        </div>

        <div className="brutal-panel p-4">
          <div className="flex items-center justify-between font-mono-num text-[11px] font-bold uppercase text-[var(--muted)]">
            <span>30D mood</span>
            <Heart className="w-4 h-4 text-[var(--violet)]" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            {kpis.avgMood}
            {kpis.avgMood !== '—' && <span className="text-sm font-normal text-[var(--muted)]"> / 7</span>}
          </div>
          <p className="font-mono-num text-[11px] text-[var(--muted)] mt-1">
            {kpis.moodCnt} check-in{kpis.moodCnt === 1 ? '' : 's'}
          </p>
        </div>

        <div className="brutal-panel p-4">
          <div className="flex items-center justify-between font-mono-num text-[11px] font-bold uppercase text-[var(--muted)]">
            <span>30D training</span>
            <Dumbbell className="w-4 h-4 text-[var(--info)]" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            {kpis.wk30}
          </div>
          <p className="font-mono-num text-[11px] text-[var(--muted)] mt-1">
            {state.wlog.length} logged sets
          </p>
        </div>
      </div>

      {/* Overview Subtab */}
      {subTab === 'overview' && (
        <div className="space-y-5 sm:space-y-6">
          {/* Interactive Trend Chart */}
          <div className="brutal-panel p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                  Consistency &amp; Mood Trend
                </h2>
                {activePoint && (
                  <p className="text-xs text-[var(--muted)] mt-0.5 font-mono-num">
                    {activePoint.label} · Habits {activePoint.habitPct}%
                    {activePoint.moodScore !== null ? ` · Mood ${activePoint.moodScore}/7` : ''}
                    {activePoint.workoutCount > 0 ? ` · ${activePoint.workoutCount} workout log` : ''}
                  </p>
                )}
              </div>

              <div className="inline-flex border-2 border-[var(--border-strong)] bg-[var(--surface-2)] self-start shrink-0">
                {(
                  [
                    { d: 7, label: '7D' },
                    { d: 30, label: '30D' },
                    { d: 90, label: '3M' },
                    { d: 365, label: '1Y' },
                  ] as { d: RangeDays; label: string }[]
                ).map((r, idx) => (
                  <button
                    key={r.d}
                    type="button"
                    onClick={() => {
                      setRangeDays(r.d);
                      setHoverIdx(null);
                    }}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-mono-num font-bold transition-colors ${
                      idx > 0 ? 'border-l-2 border-[var(--border-strong)]' : ''
                    } ${
                      rangeDays === r.d
                        ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                        : 'text-[var(--ink)] hover:bg-[var(--surface-3)]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`}
                className="w-full h-48 sm:h-52 select-none"
                role="img"
                aria-label="Habit completion and mood trend chart"
                onMouseLeave={() => setHoverIdx(null)}
              >
                <defs>
                  <linearGradient id="momentumAreaGrad" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Lines */}
                {[0, 50, 100].map((pctVal) => {
                  const y = chartGeom.yOfPct(pctVal);
                  return (
                    <g key={pctVal}>
                      <line
                        x1={chartGeom.padL}
                        x2={chartGeom.w - chartGeom.padR}
                        y1={y}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={chartGeom.padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--muted)"
                        className="font-mono-num"
                      >
                        {pctVal}%
                      </text>
                    </g>
                  );
                })}

                {/* Area + Line */}
                {chartGeom.areaPath && <path d={chartGeom.areaPath} fill="url(#momentumAreaGrad)" />}
                {chartGeom.linePath && (
                  <path
                    d={chartGeom.linePath}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Mood overlay line */}
                {chartGeom.moodPath && (
                  <path
                    d={chartGeom.moodPath}
                    fill="none"
                    stroke="var(--violet)"
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                  />
                )}

                {/* Workout dots along baseline */}
                {series.map((pt, i) =>
                  pt.workoutCount > 0 ? (
                    <circle
                      key={`wk_${pt.date}`}
                      cx={chartGeom.xOf(i)}
                      cy={chartGeom.padT + chartGeom.plotH + 10}
                      r={rangeDays > 90 ? 2.2 : 3.2}
                      fill="var(--info)"
                    />
                  ) : null
                )}

                {/* Active Hover Indicator */}
                {hoverIdx !== null && series[hoverIdx] && (
                  <g>
                    <line
                      x1={chartGeom.xOf(hoverIdx)}
                      x2={chartGeom.xOf(hoverIdx)}
                      y1={chartGeom.padT}
                      y2={chartGeom.padT + chartGeom.plotH}
                      stroke="var(--border-strong)"
                      strokeWidth="1"
                    />
                    <circle
                      cx={chartGeom.xOf(hoverIdx)}
                      cy={chartGeom.yOfPct(series[hoverIdx].habitPct)}
                      r="4.5"
                      fill="var(--accent)"
                      stroke="var(--surface)"
                      strokeWidth="2"
                    />
                  </g>
                )}

                {/* Invisible Interactive Columns */}
                {series.map((pt, i) => {
                  const step = (chartGeom.w - chartGeom.padL - chartGeom.padR) / Math.max(1, series.length);
                  return (
                    <rect
                      key={`hit_${pt.date}`}
                      x={chartGeom.xOf(i) - step / 2}
                      y={0}
                      width={Math.max(4, step)}
                      height={chartGeom.h}
                      fill="transparent"
                      onMouseEnter={() => setHoverIdx(i)}
                      onClick={() => setHoverIdx(i)}
                    />
                  );
                })}

                {/* X-axis Start / End */}
                {series.length > 0 && (
                  <>
                    <text
                      x={chartGeom.padL}
                      y={chartGeom.h - 4}
                      fontSize="10"
                      fill="var(--muted)"
                      className="font-mono-num"
                    >
                      {series[0].label}
                    </text>
                    <text
                      x={chartGeom.w - chartGeom.padR}
                      y={chartGeom.h - 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--muted)"
                      className="font-mono-num"
                    >
                      {series[series.length - 1].label}
                    </text>
                  </>
                )}
              </svg>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 font-mono-num text-[11px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[var(--accent)]" />
                Habit %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[var(--violet)]" />
                Mood (/7)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 bg-[var(--info)]" />
                Workout
              </span>
            </div>
          </div>

          {/* Focused Insights (Max 3) + Habit to Improve */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            <div className="brutal-panel p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                  Key Insights
                </h2>
              </div>
              <div className="space-y-2.5">
                {patterns.map((pat) => {
                  const content = (
                    <>
                      <p className="text-sm font-bold text-[var(--ink)]">{pat.title}</p>
                      <p className="text-xs text-[var(--ink-2)] mt-1 leading-relaxed">{pat.text}</p>
                    </>
                  );
                  return pat.habitId ? (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => onOpenHabitDetail(pat.habitId!)}
                      className="w-full text-left border-2 border-[var(--border-strong)] bg-[var(--warn-soft)] px-3.5 py-3 hover:opacity-90 transition-opacity"
                    >
                      {content}
                    </button>
                  ) : (
                    <div
                      key={pat.id}
                      className="border-2 border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-3"
                    >
                      {content}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Habit Spotlight: Strongest + Habit to Improve */}
            <div className="brutal-panel p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[var(--good)]" />
                <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                  Habit Spotlight
                </h2>
              </div>

              {habitMetrics.length === 0 ? (
                <p className="text-sm text-[var(--muted)] py-4">
                  Add habits to see your strongest performer and which habit needs attention.
                </p>
              ) : (
                <div className="space-y-3">
                  {improveHabit && improveHabit.rate30 < 85 && (
                    <button
                      type="button"
                      onClick={() => onOpenHabitDetail(improveHabit.habit.id)}
                      className="w-full text-left border-2 border-[var(--border-strong)] bg-[var(--warn-soft)] p-3.5 hover:opacity-90 transition-opacity"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-[11px] font-bold uppercase text-[var(--warn)]">
                          Habit to improve
                        </span>
                        <span className="font-mono-num text-sm font-bold text-[var(--ink)]">
                          {improveHabit.rate30}%
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-lg">{improveHabit.habit.emoji}</span>
                        <span className="font-bold text-[var(--ink)] truncate">
                          {improveHabit.habit.name}
                        </span>
                        <span className="ml-auto text-xs text-[var(--muted)] font-mono-num shrink-0">
                          Best {improveHabit.best}d
                        </span>
                      </div>
                    </button>
                  )}

                  {topHabit && (
                    <button
                      type="button"
                      onClick={() => onOpenHabitDetail(topHabit.habit.id)}
                      className="w-full text-left border-2 border-[var(--border-strong)] bg-[var(--good-soft)] p-3.5 hover:opacity-90 transition-opacity"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-[11px] font-bold uppercase text-[var(--good)]">
                          Strongest (30D)
                        </span>
                        <span className="font-mono-num text-sm font-bold text-[var(--ink)]">
                          {topHabit.rate30}%
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-lg">{topHabit.habit.emoji}</span>
                        <span className="font-bold text-[var(--ink)] truncate">
                          {topHabit.habit.name}
                        </span>
                        <span className="ml-auto text-xs text-[var(--muted)] font-mono-num shrink-0">
                          {topHabit.streak}d streak
                        </span>
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Monthly Cross-Activity Calendar */}
          <div className="brutal-panel p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                  Activity Calendar
                </h2>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() =>
                    setCalMonth((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                  className="p-2 min-h-[36px] min-w-[36px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] flex items-center justify-center text-[var(--ink)]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-display text-sm font-bold uppercase text-[var(--ink)] min-w-[120px] text-center">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() =>
                    setCalMonth((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                  className="p-2 min-h-[36px] min-w-[36px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] flex items-center justify-center text-[var(--ink)]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7">
                <div className="grid grid-cols-7 gap-1 text-center font-mono-num text-[11px] font-bold text-[var(--muted)] mb-1.5">
                  {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                    <div key={i} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {calCells.map((cell, idx) =>
                    cell.ds === '' ? (
                      <div key={`empty_${idx}`} className="h-10 sm:h-11" />
                    ) : (
                      <button
                        key={cell.ds}
                        type="button"
                        onClick={() => setSelectedDate(cell.ds)}
                        className={`h-10 sm:h-11 flex flex-col items-center justify-center gap-1 border transition-colors ${
                          selectedDate === cell.ds
                            ? 'border-2 border-[var(--border-strong)] bg-[var(--accent)] text-[var(--on-accent)]'
                            : cell.ds === t
                            ? 'border-2 border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--ink)]'
                            : 'border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-2)] text-[var(--ink)]'
                        }`}
                      >
                        <span className="text-xs font-mono-num font-bold leading-none">{cell.day}</span>
                        <span className="flex items-center gap-1 h-1.5">
                          {cell.hasHabit && <span className="w-1.5 h-1.5 bg-[var(--good)]" />}
                          {cell.hasMood && <span className="w-1.5 h-1.5 bg-[var(--violet)]" />}
                          {cell.hasWorkout && <span className="w-1.5 h-1.5 bg-[var(--info)]" />}
                        </span>
                      </button>
                    )
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-4 font-mono-num text-[11px] text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-[var(--good)]" />
                    Habits
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-[var(--violet)]" />
                    Mood
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-[var(--info)]" />
                    Workouts
                  </span>
                </div>
              </div>

              {/* Day Breakdown Panel */}
              <div className="lg:col-span-5 border-2 border-[var(--border-strong)] bg-[var(--surface-2)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="brutal-label">Selected day</div>
                  <h3 className="font-display text-lg font-bold uppercase text-[var(--ink)] mt-2">
                    {niceDate(selectedDate)}
                  </h3>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ink-2)]">Habits completed</span>
                    <span className="font-mono-num font-bold text-[var(--ink)]">
                      {selectedBreakdown.done.length} / {selectedBreakdown.due.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ink-2)]">Mood check-in</span>
                    <span className="font-bold text-[var(--ink)]">
                      {selectedBreakdown.mood
                        ? `${selectedBreakdown.mood.emoji} ${selectedBreakdown.mood.label}`
                        : 'Not logged'}
                    </span>
                  </div>
                  {selectedBreakdown.moodNote && (
                    <p className="text-xs text-[var(--muted)] bg-[var(--surface)] border border-[var(--border-strong)] px-2.5 py-1.5">
                      Drivers: {selectedBreakdown.moodNote}
                    </p>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ink-2)]">Workout logs</span>
                    <span className="font-mono-num font-bold text-[var(--ink)]">
                      {selectedBreakdown.workouts.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ink-2)]">Journal entries</span>
                    <span className="font-mono-num font-bold text-[var(--ink)]">
                      {selectedBreakdown.journals.length}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Habits Subtab */}
      {subTab === 'habits' && (
        <div className="brutal-panel p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
              30-Day Habit Performance
            </h2>
            <span className="font-mono-num text-xs text-[var(--muted)]">
              {habitMetrics.length} active
            </span>
          </div>

          {habitMetrics.length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-6 text-center">
              Create habits in the Habits tab to compare their 30-day completion rates and streaks.
            </p>
          ) : (
            <div className="space-y-3">
              {habitMetrics.map(({ habit, rate30, streak, best }) => (
                <button
                  key={habit.id}
                  type="button"
                  onClick={() => onOpenHabitDetail(habit.id)}
                  className="w-full text-left border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] p-3.5 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-lg shrink-0">{habit.emoji}</span>
                      <span className="font-bold text-[var(--ink)] truncate">{habit.name}</span>
                      <span className="text-xs text-[var(--muted)] hidden sm:inline">
                        · {habit.cat}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono-num text-xs">
                      <span className="text-[var(--muted)]">
                        {streak}d streak · best {best}d
                      </span>
                      <span className="font-bold text-sm text-[var(--ink)]">{rate30}%</span>
                    </div>
                  </div>
                  <div className="h-2.5 border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{ width: `${rate30}%`, backgroundColor: habit.color }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Wellness Subtab (Mood, Journal & Training) */}
      {subTab === 'wellness' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Mood Breakdown */}
          <div className="brutal-panel p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                  60-Day Mood
                </h2>
              </div>
              <span className="font-mono-num text-xs text-[var(--muted)]">
                {moodStats.total} check-ins
              </span>
            </div>

            <div className="space-y-2.5">
              {MOODS.map((m, idx) => {
                const count = moodStats.counts[idx];
                const pct = moodStats.total ? Math.round((count / moodStats.total) * 100) : 0;
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-[var(--ink)] font-semibold">
                        <span>{m.emoji}</span>
                        <span>{m.label}</span>
                      </span>
                      <span className="font-mono-num text-[var(--muted)]">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 border border-[var(--border-strong)] bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className="h-full"
                        style={{ width: `${pct}%`, backgroundColor: m.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {moodStats.topDrivers.length > 0 && (
              <div className="pt-3 border-t-2 border-[var(--border-strong)]">
                <p className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-2">
                  Top mood drivers
                </p>
                <div className="flex flex-wrap gap-2 text-xs text-[var(--ink)]">
                  {moodStats.topDrivers.map(([driver, cnt]) => (
                    <span
                      key={driver}
                      className="border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-1 font-semibold"
                    >
                      {driver} · <span className="font-mono-num text-[var(--muted)]">{cnt}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Training Personal Bests & Reflection Cadence */}
          <div className="space-y-5">
            <div className="brutal-panel p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-[var(--info)]" />
                <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                  Personal Bests
                </h2>
              </div>

              {exercisePrs.length === 0 ? (
                <p className="text-sm text-[var(--muted)] py-3">
                  Log workouts to track personal records across your active exercises.
                </p>
              ) : (
                <div className="space-y-2">
                  {exercisePrs.slice(0, 6).map(({ ex, maxVal, sessions }) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between border-2 border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--ink)] truncate">{ex.name}</p>
                        <p className="font-mono-num text-xs text-[var(--muted)]">
                          {ex.group} · {sessions} log{sessions === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="font-mono-num text-sm font-bold text-[var(--accent)] shrink-0">
                        {maxVal} {ex.unit}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="brutal-panel p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 border-2 border-[var(--border-strong)] bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold uppercase text-[var(--ink)]">Journal Archive</p>
                  <p className="font-mono-num text-xs text-[var(--muted)]">
                    Across {state.jrBooks.length} notebooks
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-2xl font-bold text-[var(--ink)]">
                {state.jr.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
