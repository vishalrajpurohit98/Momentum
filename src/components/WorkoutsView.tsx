import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Dumbbell,
  FileSpreadsheet,
  HelpCircle,
  Pause,
  Play,
  Plus,
  Search,
  SkipForward,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import { EX_LIBRARY, EXERCISE_GROUPS, HIIT_PRESETS, MEASURE_META } from '../constants';
import type {
  AppState,
  Exercise,
  ExerciseGroup,
  ExerciseLibraryItem,
  ExerciseMeasureType,
  HIITConfig,
} from '../types';
import { niceDate, todayStr } from '../utils/date';
import { exportWorkoutsExcel } from '../utils/excel';
import { workoutDaysInRange } from '../utils/insights';
import { playTone, triggerHaptic } from '../utils/sound';
import { ExerciseSvg } from './ExerciseSvg';
import { RangeExcelExportModal } from './ExportModals';
import { Modal } from './ui/Modal';

interface WorkoutsViewProps {
  state: AppState;
  onAddExercise: (ex: Exercise) => void;
  onDeleteExercise: (exId: string) => void;
  onSaveQuickLog: (exId: string, sets: number[]) => void;
  onSetLinkedHabit: (habitId: string) => void;
  onSaveHiitCfg: (cfg: HIITConfig) => void;
  onToast: (msg: string) => void;
}

interface HiitStep {
  phase: 'prep' | 'work' | 'rest';
  sec: number;
  round: number;
}

export const WorkoutsView: React.FC<WorkoutsViewProps> = ({
  state,
  onAddExercise,
  onDeleteExercise,
  onSaveQuickLog,
  onSetLinkedHabit,
  onSaveHiitCfg,
  onToast,
}) => {
  const t = todayStr();
  const activeExercises = useMemo(() => state.exs.filter((e) => e.active), [state.exs]);
  const weekSessions = useMemo(() => workoutDaysInRange(state, 7, t), [state, t]);
  const monthSessions = useMemo(() => workoutDaysInRange(state, 30, t), [state, t]);
  const earliestWorkoutDate = useMemo(() => {
    const dates = state.wlog.map((w) => w.d).filter(Boolean);
    return dates.length ? dates.reduce((min, d) => (d < min ? d : min), dates[0]) : t;
  }, [state.wlog, t]);

  // Modals
  const [libOpen, setLibOpen] = useState(false);
  const [libSearch, setLibSearch] = useState('');
  const [libGroup, setLibGroup] = useState<'All' | ExerciseGroup>('All');
  const [customExOpen, setCustomExOpen] = useState(false);
  const [howItem, setHowItem] = useState<ExerciseLibraryItem | null>(null);
  const [progEx, setProgEx] = useState<Exercise | null>(null);
  const [logEx, setLogEx] = useState<Exercise | null>(null);
  const [habitLinkOpen, setHabitLinkOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Quick log state
  const [quickSets, setQuickSets] = useState<number[]>([10, 10, 10]);

  // Custom exercise state
  const [exName, setExName] = useState('');
  const [exGroup, setExGroup] = useState<ExerciseGroup>('Full body');
  const [exType, setExType] = useState<ExerciseMeasureType>('reps');
  const [exUnit, setExUnit] = useState('reps');
  const [exGoal, setExGoal] = useState(20);
  const [exUseSets, setExUseSets] = useState(true);

  // HIIT Interval timer overlay
  const [hiitOpen, setHiitOpen] = useState(false);
  const [hiitCfg, setHiitCfg] = useState<HIITConfig>(state.set.hiit);
  const [hiitRun, setHiitRun] = useState<{
    plan: HiitStep[];
    index: number;
    left: number;
    paused: boolean;
    startedStepAt: number;
    beeped: Record<string, boolean>;
    done: boolean;
  } | null>(null);

  // Linked habit resolution
  const linkedHabit = useMemo(() => {
    if (state.set.wkHabitId === 'none') return null;
    if (state.set.wkHabitId) {
      return state.habits.find((h) => h.id === state.set.wkHabitId && !h.arch) || null;
    }
    return (
      state.habits.find((h) => !h.arch && /workout|gym|exercise|train|run\b|lift/i.test(h.name)) || null
    );
  }, [state.habits, state.set.wkHabitId]);

  // HIIT timer loop
  useEffect(() => {
    if (!hiitRun || hiitRun.paused || hiitRun.done) return;
    const iv = setInterval(() => {
      const now = Date.now();
      setHiitRun((prev) => {
        if (!prev || prev.paused || prev.done) return prev;
        const step = prev.plan[prev.index];
        const elapsed = (now - prev.startedStepAt) / 1000;
        const left = Math.ceil(step.sec - elapsed);
        const beepKey = `${prev.index}:${left}`;
        if (left <= 3 && left > 0 && !prev.beeped[beepKey]) {
          playTone(880, 0.08, 0.08);
          prev.beeped[beepKey] = true;
        }
        if (left <= 0) {
          const nextIdx = prev.index + 1;
          if (nextIdx >= prev.plan.length) {
            playTone(1318, 0.45, 0.14);
            triggerHaptic([250, 90, 250]);
            return { ...prev, left: 0, done: true };
          }
          const nextStep = prev.plan[nextIdx];
          playTone(nextStep.phase === 'work' ? 1046 : 523, 0.28, 0.12);
          triggerHaptic(nextStep.phase === 'work' ? [180, 60, 180] : 120);
          return {
            ...prev,
            index: nextIdx,
            left: nextStep.sec,
            startedStepAt: now,
            beeped: {},
          };
        }
        return { ...prev, left };
      });
    }, 200);
    return () => clearInterval(iv);
  }, [hiitRun?.paused, hiitRun?.done]);

  const startHiit = () => {
    onSaveHiitCfg(hiitCfg);
    const plan: HiitStep[] = [];
    if (hiitCfg.prep > 0) plan.push({ phase: 'prep', sec: hiitCfg.prep, round: 0 });
    for (let r = 1; r <= hiitCfg.rounds; r++) {
      plan.push({ phase: 'work', sec: hiitCfg.w, round: r });
      if (hiitCfg.r > 0 && r < hiitCfg.rounds) {
        plan.push({ phase: 'rest', sec: hiitCfg.r, round: r });
      }
    }
    playTone(660, 0.2, 0.1);
    setHiitRun({
      plan,
      index: 0,
      left: plan[0]?.sec || 20,
      paused: false,
      startedStepAt: Date.now(),
      beeped: {},
      done: false,
    });
  };

  const openQuickLog = (ex: Exercise) => {
    const todayEntry = state.wlog.find((w) => w.exId === ex.id && w.d === t);
    const latest = state.wlog.filter((w) => w.exId === ex.id).sort((a, b) => b.ts - a.ts)[0];
    setQuickSets(
      todayEntry?.sets.length
        ? [...todayEntry.sets]
        : latest?.sets.length
        ? [...latest.sets]
        : ex.sets
        ? [ex.goal || 10, ex.goal || 10, ex.goal || 10]
        : [ex.goal || 5]
    );
    setLogEx(ex);
  };

  const getLibInfo = (ex: Exercise): ExerciseLibraryItem | null => {
    if (ex.lib) {
      const found = EX_LIBRARY.find((x) => x.id === ex.lib);
      if (found) return found;
    }
    return EX_LIBRARY.find((x) => x.name.toLowerCase() === ex.name.toLowerCase()) || null;
  };

  const getLastStats = (ex: Exercise) => {
    const logs = state.wlog
      .filter((w) => w.exId === ex.id && w.sets.length > 0)
      .sort((a, b) => (a.d < b.d ? 1 : -1));
    const todayLog = logs.find((w) => w.d === t);
    const latest = logs[0];
    const best = logs.reduce((max, l) => {
      const v = ex.mtype === 'weight' ? Math.max(...l.sets) : l.sets.reduce((s, x) => s + x, 0);
      return v > max ? v : max;
    }, 0);
    const todayVal = todayLog
      ? ex.mtype === 'weight'
        ? Math.max(...todayLog.sets)
        : todayLog.sets.reduce((s, x) => s + x, 0)
      : 0;
    return { logs, latest, best, todayVal };
  };

  const filteredLib = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return EX_LIBRARY.filter((x) => {
      if (libGroup !== 'All' && x.group !== libGroup) return false;
      if (q && !x.name.toLowerCase().includes(q) && !x.group.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [libSearch, libGroup]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b-[3px] border-[var(--border-strong)]">
        <div className="min-w-0">
          <div className="brutal-label">04 · Strength &amp; Cardio</div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight leading-none text-[var(--ink)] mt-2.5">
            Workouts
          </h1>
          <p className="font-mono-num text-xs text-[var(--muted)] mt-2 tabular-nums">
            {weekSessions} days this week · {monthSessions} in 30 days
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="brutal-btn inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </button>
          <button
            type="button"
            onClick={() => setLibOpen(true)}
            className="brutal-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold whitespace-nowrap"
          >
            <Search className="w-4 h-4" /> Library
          </button>
          <button
            type="button"
            onClick={() => setCustomExOpen(true)}
            className="brutal-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Custom
          </button>
          <button
            type="button"
            onClick={() => setHiitOpen(true)}
            className="brutal-btn-dark inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold whitespace-nowrap"
          >
            <Timer className="w-4 h-4" /> Intervals
          </button>
        </div>
      </div>

      {/* Weekly Target & Linked Habit Bar */}
      <section className="brutal-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between font-mono-num text-xs text-[var(--muted)] mb-2">
            <span className="uppercase font-bold">Weekly training target</span>
            <span className="font-bold text-[var(--ink)]">{weekSessions} / 4 days</span>
          </div>
          <div className="h-3 border-2 border-[var(--border-strong)] bg-[var(--surface-2)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all"
              style={{ width: `${Math.min(100, (weekSessions / 4) * 100)}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHabitLinkOpen(true)}
          className="px-3.5 py-2.5 min-h-[44px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs text-left shrink-0 transition-colors"
        >
          <div className="font-mono-num text-[10px] uppercase text-[var(--muted)]">
            Auto-tick habit on log
          </div>
          <div className="font-bold text-[var(--ink)] mt-0.5 truncate max-w-[220px]">
            {linkedHabit ? `${linkedHabit.emoji} ${linkedHabit.name}` : 'None selected'}
          </div>
        </button>
      </section>

      {/* Active Exercise Grid */}
      {activeExercises.length === 0 ? (
        <div className="brutal-panel p-8 sm:p-10 text-center">
          <Dumbbell className="w-8 h-8 text-[var(--muted)] mx-auto mb-2" />
          <h2 className="font-display text-xl font-bold uppercase text-[var(--ink)]">
            No exercises added yet
          </h2>
          <p className="text-sm text-[var(--muted)] mt-1 max-w-md mx-auto">
            Browse the built-in exercise library or create your own exercise to start tracking sets and PRs.
          </p>
          <button
            type="button"
            onClick={() => setLibOpen(true)}
            className="brutal-btn-dark mt-4 px-5 py-2.5 min-h-[44px] text-sm font-bold"
          >
            Browse library
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {activeExercises.map((ex) => {
            const { latest, best, todayVal } = getLastStats(ex);
            const lib = getLibInfo(ex);
            const pct = ex.goal ? Math.min(100, Math.round((todayVal / ex.goal) * 100)) : 0;

            return (
              <div
                key={ex.id}
                className="brutal-panel p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono-num text-[11px] uppercase text-[var(--muted)]">
                        {ex.group} · {MEASURE_META[ex.mtype].label}
                      </div>
                      <h3 className="font-display text-xl font-bold uppercase text-[var(--ink)] mt-0.5 truncate">
                        {ex.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setProgEx(ex)}
                        aria-label={`${ex.name} progress`}
                        className="min-h-[38px] min-w-[38px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] flex items-center justify-center text-[var(--ink)]"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                      {lib && (
                        <button
                          type="button"
                          onClick={() => setHowItem(lib)}
                          aria-label={`How to do ${ex.name}`}
                          className="min-h-[38px] min-w-[38px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] flex items-center justify-center text-[var(--ink)]"
                        >
                          <HelpCircle className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteExercise(ex.id);
                          onToast(`${ex.name} removed`);
                        }}
                        aria-label={`Remove ${ex.name}`}
                        className="min-h-[38px] min-w-[38px] border-2 border-[var(--border-strong)] hover:bg-[var(--danger-soft)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num text-xs text-[var(--muted)] tabular-nums">
                    <span>
                      Today: <strong className="text-[var(--ink)]">{todayVal} {ex.unit}</strong>
                    </span>
                    <span>
                      Goal: <strong className="text-[var(--ink)]">{ex.goal || '—'} {ex.unit}</strong>
                    </span>
                    <span>
                      Best: <strong className="text-[var(--accent)]">{best} {ex.unit}</strong>
                    </span>
                  </div>

                  {ex.goal > 0 && (
                    <div className="mt-2.5 h-2 border border-[var(--border-strong)] bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pct >= 100 ? 'var(--good)' : 'var(--accent)',
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t-2 border-[var(--border-strong)]">
                  <span className="font-mono-num text-xs text-[var(--muted)] truncate tabular-nums">
                    {latest
                      ? `Last (${niceDate(latest.d)}): ${latest.sets.join(' · ')} ${ex.unit}`
                      : 'No logs yet'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openQuickLog(ex)}
                    className="brutal-btn-dark px-4 py-2 min-h-[40px] text-xs font-bold shrink-0 whitespace-nowrap"
                  >
                    Log sets
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* HIIT Interval Timer Modal */}
      <Modal
        open={hiitOpen}
        onClose={() => {
          setHiitRun(null);
          setHiitOpen(false);
        }}
        title="Interval timer"
        subtitle="Audio cues at 3-2-1 and on every transition"
        maxWidthClass="sm:max-w-md"
      >
        {!hiitRun ? (
          <div className="space-y-4">
            <div>
              <div className="font-mono-num text-xs font-bold uppercase text-[var(--muted)] mb-2">
                Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HIIT_PRESETS.map((p) => {
                  const sel =
                    p.cfg.w === hiitCfg.w && p.cfg.r === hiitCfg.r && p.cfg.rounds === hiitCfg.rounds;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => setHiitCfg(p.cfg)}
                      className={`px-3 py-1.5 border border-[var(--border-strong)] text-xs font-bold ${
                        sel
                          ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                          : 'bg-[var(--surface-2)] text-[var(--ink)]'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { key: 'w' as const, label: 'Work (sec)' },
                { key: 'r' as const, label: 'Rest (sec)' },
                { key: 'rounds' as const, label: 'Rounds' },
                { key: 'prep' as const, label: 'Get ready (sec)' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    min={field.key === 'rounds' ? 1 : 0}
                    value={hiitCfg[field.key]}
                    onChange={(e) =>
                      setHiitCfg((c) => ({ ...c, [field.key]: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="w-full px-3 py-2.5 bg-[var(--surface-2)] font-mono-num text-sm text-[var(--ink)]"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={startHiit}
              className="brutal-btn-dark w-full py-3 min-h-[48px] text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" /> Start intervals
            </button>
          </div>
        ) : (
          <div className="text-center py-4 space-y-5">
            {hiitRun.done ? (
              <>
                <div className="font-mono-num text-xs font-bold uppercase tracking-widest text-[var(--good)]">
                  Workout complete
                </div>
                <div className="font-mono-num text-5xl font-extrabold text-[var(--ink)]">Done</div>
                <button
                  type="button"
                  onClick={() => setHiitRun(null)}
                  className="brutal-btn-dark px-5 py-2.5 min-h-[44px] text-sm font-bold"
                >
                  Back to presets
                </button>
              </>
            ) : (
              <>
                <div
                  className={`font-mono-num text-xs font-bold uppercase tracking-widest ${
                    hiitRun.plan[hiitRun.index].phase === 'work'
                      ? 'text-[var(--accent)]'
                      : hiitRun.plan[hiitRun.index].phase === 'rest'
                      ? 'text-[var(--good)]'
                      : 'text-[var(--info)]'
                  }`}
                >
                  {hiitRun.plan[hiitRun.index].phase === 'prep'
                    ? 'Get ready'
                    : hiitRun.plan[hiitRun.index].phase === 'work'
                    ? 'Work'
                    : 'Rest'}
                </div>
                <div className="font-mono-num text-7xl font-extrabold text-[var(--ink)]">
                  {hiitRun.left}
                </div>
                <div className="font-mono-num text-sm text-[var(--muted)] tabular-nums">
                  {hiitRun.plan[hiitRun.index].round > 0
                    ? `Round ${hiitRun.plan[hiitRun.index].round} of ${hiitCfg.rounds}`
                    : 'Starting soon'}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHiitRun((prev) => {
                        if (!prev) return null;
                        const nextIdx = prev.index + 1;
                        if (nextIdx >= prev.plan.length) return { ...prev, left: 0, done: true };
                        return {
                          ...prev,
                          index: nextIdx,
                          left: prev.plan[nextIdx].sec,
                          startedStepAt: Date.now(),
                          beeped: {},
                        };
                      });
                    }}
                    className="brutal-btn inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-bold"
                  >
                    <SkipForward className="w-4 h-4" /> Skip
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHiitRun((prev) => {
                        if (!prev) return null;
                        if (prev.paused) {
                          const step = prev.plan[prev.index];
                          return {
                            ...prev,
                            paused: false,
                            startedStepAt: Date.now() - (step.sec - prev.left) * 1000,
                          };
                        }
                        return { ...prev, paused: true };
                      })
                    }
                    className="brutal-btn-dark inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] text-sm font-bold"
                  >
                    {hiitRun.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    {hiitRun.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHiitRun(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] border-2 border-[var(--border-strong)] text-xs font-bold uppercase bg-[var(--danger-soft)] text-[var(--danger)]"
                  >
                    <Square className="w-3.5 h-3.5" /> Stop
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Exercise Library Modal */}
      <Modal
        open={libOpen}
        onClose={() => setLibOpen(false)}
        title="Exercise library"
        subtitle="Add movements with form guides to your active tracker"
        maxWidthClass="sm:max-w-2xl"
      >
        <div className="space-y-4">
          <input
            type="search"
            value={libSearch}
            onChange={(e) => setLibSearch(e.target.value)}
            placeholder="Search exercises or muscle groups..."
            className="w-full px-3.5 py-2.5 bg-[var(--surface-2)] text-sm text-[var(--ink)]"
          />

          <div className="flex flex-wrap gap-1.5">
            {(['All', ...EXERCISE_GROUPS] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setLibGroup(g)}
                className={`px-3 py-1.5 border border-[var(--border-strong)] text-xs font-bold ${
                  libGroup === g
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'bg-[var(--surface-2)] text-[var(--muted)]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[var(--border)] border-2 border-[var(--border-strong)]">
            {filteredLib.map((item) => {
              const alreadyAdded = activeExercises.some(
                (e) => e.lib === item.id || e.name.toLowerCase() === item.name.toLowerCase()
              );
              return (
                <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--ink)] truncate">{item.name}</div>
                    <div className="font-mono-num text-xs text-[var(--muted)]">
                      {item.group} · {MEASURE_META[item.type].label} · goal {item.goal}{' '}
                      {MEASURE_META[item.type].unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setHowItem(item)}
                      className="px-3 py-1.5 min-h-[38px] border border-[var(--border-strong)] text-xs font-bold bg-[var(--surface-2)] text-[var(--ink)]"
                    >
                      Form
                    </button>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        onAddExercise({
                          id: `ex_${Date.now().toString(36)}_${item.id}`,
                          name: item.name,
                          group: item.group,
                          mtype: item.type,
                          unit: MEASURE_META[item.type].unit,
                          sets: MEASURE_META[item.type].setDefault,
                          goal: item.goal,
                          active: true,
                          created: Date.now(),
                          lib: item.id,
                        })
                      }
                      className="px-3.5 py-1.5 min-h-[38px] border border-[var(--border-strong)] text-xs font-bold bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
                    >
                      {alreadyAdded ? 'Added' : 'Add'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* Form Guide (How-to) Modal */}
      <Modal
        open={Boolean(howItem)}
        onClose={() => setHowItem(null)}
        title={howItem?.name || ''}
        subtitle={howItem ? `${howItem.group} · ${MEASURE_META[howItem.type].label}` : ''}
        maxWidthClass="sm:max-w-lg"
      >
        {howItem && (
          <div className="space-y-4">
            <ExerciseSvg group={howItem.group} />
            <div>
              <h3 className="font-mono-num text-xs font-bold uppercase text-[var(--muted)] mb-2">
                Execution steps
              </h3>
              <ol className="list-decimal list-inside space-y-2 text-sm text-[var(--ink)] leading-relaxed">
                {howItem.how.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
            <div>
              <h3 className="font-mono-num text-xs font-bold uppercase text-[var(--muted)] mb-2">
                Coaching cues
              </h3>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-[var(--ink-2)] leading-relaxed">
                {howItem.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* Quick Log Modal */}
      <Modal
        open={Boolean(logEx)}
        onClose={() => setLogEx(null)}
        title={logEx ? `Log ${logEx.name}` : ''}
        subtitle={logEx ? `Today (${niceDate(t)}) · ${logEx.unit}` : ''}
        maxWidthClass="sm:max-w-sm"
      >
        {logEx && (
          <div className="space-y-4">
            <div className="space-y-2">
              {quickSets.map((v, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold text-[var(--muted)] w-12 shrink-0">
                    Set {idx + 1}
                  </span>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={v}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setQuickSets((prev) => prev.map((x, i) => (i === idx ? val : x)));
                    }}
                    className="min-w-0 flex-1 px-3 py-2 bg-[var(--surface-2)] font-mono-num text-sm text-[var(--ink)]"
                  />
                  {quickSets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuickSets((prev) => prev.filter((_, i) => i !== idx))}
                      className="px-2.5 py-2 border border-[var(--border-strong)] text-xs font-bold text-[var(--danger)] hover:bg-[var(--danger-soft)] shrink-0"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            {logEx.sets && (
              <button
                type="button"
                onClick={() => setQuickSets((prev) => [...prev, prev[prev.length - 1] || logEx.goal || 10])}
                className="brutal-btn w-full py-2 min-h-[40px] text-xs font-bold"
              >
                + Add set
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const validSets = quickSets.filter((n) => n > 0);
                if (validSets.length === 0) {
                  onToast('Enter a value above 0 to log');
                  return;
                }
                onSaveQuickLog(logEx.id, validSets);
                setLogEx(null);
              }}
              className="brutal-btn-dark w-full py-2.5 min-h-[44px] text-sm font-bold"
            >
              Save log
            </button>
          </div>
        )}
      </Modal>

      {/* Exercise Progress Modal */}
      <Modal
        open={Boolean(progEx)}
        onClose={() => setProgEx(null)}
        title={progEx?.name || ''}
        subtitle="History & personal best"
        maxWidthClass="sm:max-w-md"
      >
        {progEx && (() => {
          const { logs, best } = getLastStats(progEx);
          const recent = [...logs].reverse().slice(-12);
          const vals = recent.map((l) =>
            progEx.mtype === 'weight' ? Math.max(...l.sets) : l.sets.reduce((a, b) => a + b, 0)
          );
          const maxVal = Math.max(...vals, progEx.goal || 1, 1);

          return (
            <div className="space-y-4">
              {recent.length >= 2 ? (
                <div className="border-2 border-[var(--border-strong)] bg-[var(--surface-2)] p-4">
                  <svg viewBox="0 0 300 100" className="w-full h-28">
                    {recent.map((l, idx) => {
                      const val = vals[idx];
                      const h = (val / maxVal) * 80;
                      const w = 280 / recent.length;
                      return (
                        <rect
                          key={l.id}
                          x={10 + idx * w + 2}
                          y={90 - h}
                          width={Math.max(4, w - 4)}
                          height={Math.max(3, h)}
                          fill={val >= best ? 'var(--accent)' : 'var(--muted)'}
                          opacity={val >= best ? 1 : 0.45}
                        />
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)] text-center py-4 bg-[var(--surface-2)] border-2 border-[var(--border-strong)]">
                  Log at least two workouts to see a bar trend.
                </p>
              )}

              <div className="divide-y divide-[var(--border)]">
                {logs.slice(0, 8).map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="text-[var(--muted)]">{niceDate(l.d)}</span>
                    <span className="font-mono-num font-bold text-[var(--ink)]">
                      {l.sets.join(' · ')} {progEx.unit}
                    </span>
                  </div>
                ))}
                {logs.length === 0 && (
                  <p className="text-sm text-[var(--muted)] text-center py-4">No workouts logged yet.</p>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Custom Exercise Modal */}
      <Modal
        open={customExOpen}
        onClose={() => setCustomExOpen(false)}
        title="Custom exercise"
        maxWidthClass="sm:max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!exName.trim()) return;
            onAddExercise({
              id: `ex_${Date.now().toString(36)}`,
              name: exName.trim().slice(0, 40),
              group: exGroup,
              mtype: exType,
              unit: exUnit.trim() || MEASURE_META[exType].unit,
              sets: exUseSets,
              goal: Math.max(0, Number(exGoal) || 0),
              active: true,
              created: Date.now(),
            });
            setExName('');
            setCustomExOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
              Exercise name
            </label>
            <input
              type="text"
              required
              value={exName}
              onChange={(e) => setExName(e.target.value)}
              placeholder="e.g. Kettlebell clean"
              className="w-full px-3.5 py-2.5 bg-[var(--surface-2)] text-sm text-[var(--ink)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
                Group
              </label>
              <select
                value={exGroup}
                onChange={(e) => setExGroup(e.target.value as ExerciseGroup)}
                className="w-full px-3 py-2.5 bg-[var(--surface-2)] text-sm text-[var(--ink)]"
              >
                {EXERCISE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
                Measure
              </label>
              <select
                value={exType}
                onChange={(e) => {
                  const next = e.target.value as ExerciseMeasureType;
                  setExType(next);
                  setExUnit(MEASURE_META[next].unit);
                }}
                className="w-full px-3 py-2.5 bg-[var(--surface-2)] text-sm text-[var(--ink)]"
              >
                {Object.entries(MEASURE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
                Unit
              </label>
              <input
                type="text"
                value={exUnit}
                onChange={(e) => setExUnit(e.target.value)}
                className="w-full px-3 py-2.5 bg-[var(--surface-2)] text-sm text-[var(--ink)]"
              />
            </div>
            <div>
              <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
                Daily goal
              </label>
              <input
                type="number"
                min={0}
                value={exGoal}
                onChange={(e) => setExGoal(Number(e.target.value) || 0)}
                className="w-full px-3 py-2.5 bg-[var(--surface-2)] font-mono-num text-sm text-[var(--ink)]"
              />
            </div>
          </div>
          <label className="flex items-center justify-between text-sm text-[var(--ink)] py-1 cursor-pointer">
            <span>Track multiple sets</span>
            <input
              type="checkbox"
              checked={exUseSets}
              onChange={(e) => setExUseSets(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
          </label>
          <button
            type="submit"
            className="brutal-btn-dark w-full py-2.5 min-h-[44px] text-sm font-bold"
          >
            Save exercise
          </button>
        </form>
      </Modal>

      {/* Link Habit Modal */}
      <Modal
        open={habitLinkOpen}
        onClose={() => setHabitLinkOpen(false)}
        title="Auto-complete habit on workout"
        subtitle="Automatically tick a fitness habit when logging sets"
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onSetLinkedHabit('none');
              setHabitLinkOpen(false);
            }}
            className={`w-full text-left px-3.5 py-2.5 min-h-[44px] border-2 border-[var(--border-strong)] text-sm font-bold ${
              state.set.wkHabitId === 'none'
                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                : 'bg-[var(--surface-2)] text-[var(--ink)]'
            }`}
          >
            Don&apos;t link a habit
          </button>
          {state.habits
            .filter((h) => !h.arch)
            .map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  onSetLinkedHabit(h.id);
                  setHabitLinkOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 min-h-[44px] border-2 border-[var(--border-strong)] text-sm font-bold ${
                  linkedHabit?.id === h.id
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'bg-[var(--surface-2)] text-[var(--ink)]'
                }`}
              >
                {h.emoji} {h.name}
              </button>
            ))}
        </div>
      </Modal>

      <RangeExcelExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Workouts (Excel)"
        subtitle="Includes exercise summary (totals & PRs) and detailed set logs."
        earliestDate={earliestWorkoutDate}
        itemCountLabel={`${state.wlog.length} total workout ${state.wlog.length === 1 ? 'log' : 'logs'} recorded`}
        onExport={(from, to) => {
          exportWorkoutsExcel(state, from, to);
          onToast('Workouts Excel (.xlsx) downloaded.');
        }}
      />
    </div>
  );
};
