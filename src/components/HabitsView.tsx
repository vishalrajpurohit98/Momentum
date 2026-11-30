import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Flame,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  Search,
  Snowflake,
  Trash2,
} from 'lucide-react';
import {
  HABIT_CATEGORIES,
  HABIT_COLORS,
  HABIT_EMOJIS,
  HABIT_TEMPLATES,
  MILESTONE_COPY,
} from '../constants';
import type {
  AppState,
  Habit,
  HabitCategory,
  HabitSection,
  HabitType,
  ScheduleKind,
} from '../types';
import { addDays, fmtDate, fmtDurationSec, formatTime12, shortDate, todayStr } from '../utils/date';
import { exportHabitsExcel } from '../utils/excel';
import {
  bestStreakOf,
  dueOn,
  habitRateInRange,
  isDone,
  isFrozen,
  isOnVacation,
  notDueReason,
  scheduleLabel,
  streakOf,
  targetOf,
  valOf,
} from '../utils/habits';
import { RangeExcelExportModal } from './ExportModals';
import { ConfirmModal, Modal } from './ui/Modal';

interface HabitsViewProps {
  state: AppState;
  selectedHabitId: string | null;
  onSelectHabitId: (id: string | null) => void;
  editorOpen: boolean;
  editingHabitId: string | null;
  onOpenEditor: (habitId: string | null) => void;
  onCloseEditor: () => void;
  onToggleDate: (habit: Habit, ds: string) => void;
  onSetHabitVal: (habitId: string, ds: string, val: number) => void;
  onFreezeDate: (habitId: string, ds: string) => void;
  onSaveDailyNote: (habitId: string, ds: string, note: string) => void;
  onSaveHabit: (habit: Habit, isNew: boolean) => void;
  onDuplicateHabit: (habit: Habit) => void;
  onArchiveHabit: (habitId: string) => void;
  onDeleteHabit: (habitId: string) => void;
  onTimerToggle: (habitId: string) => void;
  onTimerLogMinutes: (habitId: string) => void;
  milestoneModal: { habit: Habit; days: number } | null;
  onCloseMilestone: () => void;
  onToast: (msg: string) => void;
}

export const HabitsView: React.FC<HabitsViewProps> = ({
  state,
  selectedHabitId,
  onSelectHabitId,
  editorOpen,
  editingHabitId,
  onOpenEditor,
  onCloseEditor,
  onToggleDate,
  onSetHabitVal,
  onFreezeDate,
  onSaveDailyNote,
  onSaveHabit,
  onDuplicateHabit,
  onArchiveHabit,
  onDeleteHabit,
  onTimerToggle,
  onTimerLogMinutes,
  milestoneModal,
  onCloseMilestone,
  onToast,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | HabitCategory>('all');
  const [showDone, setShowDone] = useState(false);
  const [stackOpen, setStackOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Detail modal state
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const [selectedMissedDay, setSelectedMissedDay] = useState<string>('');
  const [noteInput, setNoteInput] = useState('');
  const [valInput, setValInput] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [tickNow, setTickNow] = useState(Date.now());

  const t = todayStr();
  const now = new Date();
  const onVac = isOnVacation(state.set, t);
  const earliestHabitDate = useMemo(() => {
    const dates = state.habits.map((h) => h.start || h.created).filter(Boolean);
    return dates.length ? dates.reduce((min, d) => (d < min ? d : min), dates[0]) : t;
  }, [state.habits, t]);

  const activeHabits = useMemo(() => state.habits.filter((h) => !h.arch), [state.habits]);

  // 7-day strip (Mon..Sun or rolling last 7 days ending today)
  const last7 = useMemo(() => {
    const out: { ds: string; dow: string; day: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(now, -i);
      out.push({
        ds: fmtDate(d),
        dow: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
        day: d.getDate(),
      });
    }
    return out;
  }, [t]);

  const filteredHabits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeHabits.filter((h) => {
      if (catFilter !== 'all' && h.cat !== catFilter) return false;
      if (q && !h.name.toLowerCase().includes(q) && !h.cat.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeHabits, catFilter, query]);

  const { pendingHabits, completedTodayHabits } = useMemo(() => {
    const pending: Habit[] = [];
    const done: Habit[] = [];
    for (const h of filteredHabits) {
      if (isDone(h, t)) done.push(h);
      else pending.push(h);
    }
    return { pendingHabits: pending, completedTodayHabits: done };
  }, [filteredHabits, t]);

  const detailHabit = useMemo(
    () => state.habits.find((h) => h.id === selectedHabitId) || null,
    [state.habits, selectedHabitId]
  );

  // Tick timer display when detail modal has a running timer
  useEffect(() => {
    if (!detailHabit || detailHabit.type !== 'time') return;
    const tmr = state.timers[detailHabit.id];
    if (!tmr?.start) return;
    const iv = setInterval(() => setTickNow(Date.now()), 500);
    return () => clearInterval(iv);
  }, [detailHabit, state.timers]);

  useEffect(() => {
    if (detailHabit) {
      setCalMonthOffset(0);
      setSelectedMissedDay('');
      setNoteInput(detailHabit.dnotes?.[t] || '');
      setValInput(String(valOf(detailHabit, t) || ''));
    }
  }, [detailHabit?.id, t]);

  // Editor form state
  const [form, setForm] = useState<{
    name: string;
    emoji: string;
    color: string;
    cat: HabitCategory;
    type: HabitType;
    target: number;
    unit: string;
    schedKind: ScheduleKind;
    dows: number[];
    x: number;
    quota: number;
    section: HabitSection;
    remTime: string;
    notes: string;
    quote: string;
  }>({
    name: '',
    emoji: '⭐',
    color: HABIT_COLORS[0],
    cat: 'Health',
    type: 'check',
    target: 1,
    unit: '',
    schedKind: 'daily',
    dows: [1, 2, 3, 4, 5],
    x: 2,
    quota: 3,
    section: 'any',
    remTime: '',
    notes: '',
    quote: '',
  });

  useEffect(() => {
    if (!editorOpen) return;
    const existing = editingHabitId ? state.habits.find((h) => h.id === editingHabitId) : null;
    if (existing) {
      setForm({
        name: existing.name,
        emoji: existing.emoji,
        color: existing.color,
        cat: existing.cat,
        type: existing.type,
        target: existing.target,
        unit: existing.unit,
        schedKind: existing.sched.kind,
        dows: existing.sched.dows,
        x: existing.sched.x,
        quota: existing.sched.quota,
        section: existing.section,
        remTime: existing.remTimes[0] || '',
        notes: existing.notes,
        quote: existing.quote,
      });
    } else {
      setForm({
        name: '',
        emoji: '💧',
        color: HABIT_COLORS[0],
        cat: 'Health',
        type: 'check',
        target: 1,
        unit: '',
        schedKind: 'daily',
        dows: [1, 2, 3, 4, 5],
        x: 2,
        quota: 3,
        section: 'any',
        remTime: '',
        notes: '',
        quote: '',
      });
    }
  }, [editorOpen, editingHabitId, state.habits]);

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) {
      onToast('Give your habit a name');
      return;
    }
    const existing = editingHabitId ? state.habits.find((h) => h.id === editingHabitId) : null;
    const nextHabit: Habit = {
      id: existing?.id || `hb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 48),
      emoji: form.emoji,
      color: form.color,
      cat: form.cat,
      notes: form.notes.trim(),
      quote: form.quote.trim(),
      type: form.type,
      target: form.type === 'check' || form.type === 'neg' ? 1 : Math.max(1, Number(form.target) || 1),
      unit: form.type === 'time' ? form.unit || 'min' : form.type === 'count' ? form.unit.trim() : '',
      sched: {
        kind: form.schedKind,
        dows: form.dows.length ? form.dows : [1, 2, 3, 4, 5],
        x: Math.max(2, Number(form.x) || 2),
        quota: Math.max(1, Number(form.quota) || 3),
      },
      section: form.section,
      remTimes: form.remTime ? [form.remTime] : [],
      created: existing?.created || t,
      start: existing?.start || t,
      end: existing?.end || '',
      done: existing?.done || {},
      frozen: existing?.frozen || {},
      dnotes: existing?.dnotes || {},
      fz: existing?.fz ?? 1,
      arch: existing?.arch || false,
      archAt: existing?.archAt || '',
    };
    onSaveHabit(nextHabit, !existing);
    onCloseEditor();
  };

  const shareMilestoneCard = (habit: Habit, days: number) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#0c0d10';
      ctx.fillRect(0, 0, 1080, 1350);
      const grad = ctx.createRadialGradient(540, 320, 40, 540, 520, 900);
      grad.addColorStop(0, habit.color || '#F59E0B');
      grad.addColorStop(1, '#0c0d10');
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1350);
      ctx.globalAlpha = 1;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 120px sans-serif';
      ctx.fillText(habit.emoji, 540, 380);
      ctx.font = '800 280px sans-serif';
      ctx.fillText(String(days), 540, 710);
      ctx.font = '600 58px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText('day streak', 540, 800);
      ctx.font = '700 66px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(habit.name.slice(0, 26), 540, 950);
      ctx.font = '500 38px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText('Momentum', 540, 1230);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `momentum-streak-${days}.png`;
      a.click();
      onToast('Milestone card saved');
    } catch {
      onToast('Could not generate card');
    }
  };

  // Detail modal monthly grid
  const detailCalendar = useMemo(() => {
    if (!detailHabit) return null;
    const base = new Date(now.getFullYear(), now.getMonth() + calMonthOffset, 1);
    const y = base.getFullYear();
    const m = base.getMonth();
    const title = base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const firstDow = (base.getDay() + 6) % 7; // Monday = 0
    const daysInMon = new Date(y, m + 1, 0).getDate();
    const cells: { ds: string; dayNum: number; status: 'done' | 'frozen' | 'miss' | 'off' | 'future' }[] = [];
    for (let day = 1; day <= daysInMon; day++) {
      const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dObj = new Date(y, m, day);
      let status: 'done' | 'frozen' | 'miss' | 'off' | 'future' = 'off';
      if (ds > t) status = 'future';
      else if (isDone(detailHabit, ds)) status = 'done';
      else if (isFrozen(detailHabit, ds)) status = 'frozen';
      else if (dueOn(detailHabit, dObj) && ds >= (detailHabit.start || detailHabit.created) && ds < t && !isOnVacation(state.set, ds)) {
        status = 'miss';
      }
      cells.push({ ds, dayNum: day, status });
    }
    return { title, firstDow, cells };
  }, [detailHabit, calMonthOffset, state.set, t]);

  // 20-week heatmap for detail modal
  const detailHeatmap = useMemo(() => {
    if (!detailHabit) return [];
    const weeks = 20;
    const end = new Date();
    const cells: { ds: string; level: 0 | 1 | 2 | 3 }[] = [];
    for (let i = weeks * 7 - 1; i >= 0; i--) {
      const d = addDays(end, -i);
      const ds = fmtDate(d);
      let level: 0 | 1 | 2 | 3 = 0;
      if (isFrozen(detailHabit, ds)) level = 1;
      else if (isDone(detailHabit, ds)) level = 3;
      else if (valOf(detailHabit, ds) > 0) level = 2;
      cells.push({ ds, level });
    }
    return cells;
  }, [detailHabit]);

  const renderHabitRow = (h: Habit) => {
    const doneToday = isDone(h, t);
    const val = valOf(h, t);
    const targ = targetOf(h);
    const s = streakOf(h, state.set, t);
    const due = dueOn(h, now);

    return (
      <div
        key={h.id}
        className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-[var(--card-shadow)] transition-opacity ${
          doneToday ? 'opacity-80' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectHabitId(h.id)}
            className="flex items-start gap-3.5 min-w-0 flex-1 text-left"
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0"
              style={{ backgroundColor: `${h.color}22` }}
            >
              {h.emoji}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className={`font-semibold text-base text-[var(--ink)] truncate ${doneToday ? 'line-through text-[var(--muted)]' : ''}`}>
                  {h.name}
                </h3>
              </div>
              <div className="text-xs text-[var(--muted)] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                <span>{h.cat}</span>
                <span aria-hidden="true">·</span>
                <span>{scheduleLabel(h)}</span>
                {s > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--accent)] font-semibold">{s}d streak</span>
                  </>
                )}
                {!due && !doneToday && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{notDueReason(h, now)}</span>
                  </>
                )}
                {h.remTimes[0] && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatTime12(h.remTimes[0])}</span>
                  </>
                )}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onToggleDate(h, t)}
            aria-label={doneToday ? `Mark ${h.name} undone` : `Complete ${h.name}`}
            className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border-2 flex items-center justify-center font-mono-num text-xs font-bold transition-all shrink-0 ${
              doneToday
                ? 'border-transparent text-[var(--on-accent)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--ink)] hover:border-[var(--accent)]'
            }`}
            style={doneToday ? { backgroundColor: h.color } : undefined}
          >
            {h.type === 'count' || h.type === 'time' ? (
              <span>
                {val}/{targ}
              </span>
            ) : (
              <Check className={`w-5 h-5 ${doneToday ? 'opacity-100' : 'opacity-30'}`} />
            )}
          </button>
        </div>

        {/* 7-day interactive strip */}
        <div className="mt-4 pt-3 border-t border-[var(--border)] grid grid-cols-7 gap-1.5">
          {last7.map((d) => {
            const dDone = isDone(h, d.ds);
            const dFrozen = isFrozen(h, d.ds);
            const isT = d.ds === t;
            return (
              <button
                key={d.ds}
                type="button"
                onClick={() => onToggleDate(h, d.ds)}
                title={`${d.ds}`}
                className={`flex flex-col items-center justify-center py-1.5 min-h-[44px] rounded-xl border text-center transition-colors ${
                  dDone
                    ? 'border-transparent text-white font-semibold'
                    : dFrozen
                    ? 'border-[var(--info)] bg-[var(--info-soft)] text-[var(--info)]'
                    : isT
                    ? 'border-[var(--accent)] bg-[var(--surface-2)] text-[var(--ink)]'
                    : 'border-transparent bg-[var(--surface-2)] text-[var(--muted)] hover:bg-[var(--surface-3)]'
                }`}
                style={dDone ? { backgroundColor: h.color } : undefined}
              >
                <span className="text-[10px] leading-none opacity-80">{d.dow}</span>
                <span className="font-mono-num text-xs mt-1 leading-none">{dFrozen ? '❄' : d.day}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-[var(--border)]">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink)]">Habits</h1>
          <p className="text-sm text-[var(--muted)] mt-1 tabular-nums">
            {activeHabits.length} active · {completedTodayHabits.length} completed today
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            disabled={state.habits.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)] transition-colors whitespace-nowrap disabled:opacity-40"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => setStackOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)] transition-colors whitespace-nowrap"
          >
            <Layers className="w-4 h-4" />
            Routine stack
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen((s) => !s)}
            aria-label="Filter habits"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors ${
              searchOpen
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenEditor(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95 transition-opacity whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New habit
          </button>
        </div>
      </div>

      {/* Vacation Banner */}
      {onVac && (
        <div className="rounded-xl border border-[var(--info)] bg-[var(--info-soft)] px-4 py-3 text-sm text-[var(--ink)]">
          Vacation mode is active until <span className="font-semibold">{state.set.vacUntil}</span>. Streaks stay protected automatically.
        </div>
      )}

      {/* Search & Category Filter */}
      {(searchOpen || catFilter !== 'all') && (
        <div className="space-y-3">
          {searchOpen && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter habits by name or category..."
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-strong)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          )}
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['all', ...HABIT_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  catFilter === cat
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {cat === 'all' ? 'All' : cat}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Habit List */}
      {activeHabits.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">No habits yet</h2>
          <p className="text-sm text-[var(--muted)] mt-2 max-w-md mx-auto">
            Start with one small daily habit — check-ins, counters, timed focus, or avoidance streaks.
          </p>
          <button
            type="button"
            onClick={() => onOpenEditor(null)}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-[var(--accent)] text-[var(--on-accent)]"
          >
            <Plus className="w-4 h-4" />
            Create first habit
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingHabits.map(renderHabitRow)}
          </div>

          {completedTodayHabits.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowDone((s) => !s)}
                className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] py-2"
              >
                <ChevronDown className={`w-4 h-4 transition-transform ${showDone ? 'rotate-180' : ''}`} />
                <span>Completed today ({completedTodayHabits.length})</span>
              </button>
              {showDone && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {completedTodayHabits.map(renderHabitRow)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Routine Stack Modal */}
      <Modal
        open={stackOpen}
        onClose={() => setStackOpen(false)}
        title="Routine Stack"
        subtitle="Morning, daytime, and evening habits in sequence"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-5">
          {(['morning', 'any', 'evening'] as HabitSection[]).map((sec) => {
            const list = activeHabits.filter((h) => h.section === sec);
            if (!list.length) return null;
            const title = sec === 'morning' ? 'Morning Routine' : sec === 'evening' ? 'Evening Wind-down' : 'Anytime';
            return (
              <div key={sec}>
                <h3 className="text-xs font-semibold text-[var(--muted)] mb-2">{title}</h3>
                <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
                  {list.map((h) => {
                    const done = isDone(h, t);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => onToggleDate(h, t)}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-3 min-h-[48px] text-left hover:bg-[var(--surface-3)] transition-colors first:rounded-t-xl last:rounded-b-xl"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-lg">{h.emoji}</span>
                          <span className={`text-sm font-semibold truncate ${done ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)]'}`}>
                            {h.name}
                          </span>
                        </div>
                        <span className={`text-xs font-semibold ${done ? 'text-[var(--good)]' : 'text-[var(--muted)]'}`}>
                          {done ? 'Done' : 'Check off'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {activeHabits.length === 0 && (
            <p className="text-sm text-[var(--muted)] text-center py-4">Add habits to organize your daily routine stack.</p>
          )}
        </div>
      </Modal>

      {/* Habit Detail Modal */}
      <Modal
        open={Boolean(detailHabit)}
        onClose={() => onSelectHabitId(null)}
        title={detailHabit ? `${detailHabit.emoji} ${detailHabit.name}` : ''}
        subtitle={detailHabit ? `${detailHabit.cat} · ${scheduleLabel(detailHabit)}` : ''}
        maxWidthClass="sm:max-w-xl"
      >
        {detailHabit && (
          <div className="space-y-5">
            {detailHabit.quote && (
              <p className="text-sm italic text-[var(--muted)]">&ldquo;{detailHabit.quote}&rdquo;</p>
            )}

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[var(--surface-2)] p-3 text-center">
                <div className="font-mono-num text-xl font-bold text-[var(--ink)]">
                  {streakOf(detailHabit, state.set, t)}
                </div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">Current streak</div>
              </div>
              <div className="rounded-xl bg-[var(--surface-2)] p-3 text-center">
                <div className="font-mono-num text-xl font-bold text-[var(--ink)]">
                  {bestStreakOf(detailHabit, state.set)}
                </div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">Best streak</div>
              </div>
              <div className="rounded-xl bg-[var(--surface-2)] p-3 text-center">
                <div className="font-mono-num text-xl font-bold text-[var(--ink)]">
                  {habitRateInRange(detailHabit, state.set, 30, t)}%
                </div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">30-day rate</div>
              </div>
            </div>

            {/* Streak Freezes */}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--info-soft)] border border-[var(--info)]/30 px-3.5 py-2.5 text-xs text-[var(--ink)]">
              <div className="flex items-center gap-2">
                <Snowflake className="w-4 h-4 text-[var(--info)] shrink-0" />
                <span>
                  <strong className="font-mono-num">{detailHabit.fz}</strong> streak{' '}
                  {detailHabit.fz === 1 ? 'freeze' : 'freezes'} available (tap any missed red day below)
                </span>
              </div>
            </div>

            {/* Count / Numeric Quick Input */}
            {(detailHabit.type === 'count' || detailHabit.type === 'time') && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                <div className="text-xs font-semibold text-[var(--muted)] mb-2">
                  Today&apos;s progress (target {targetOf(detailHabit)} {detailHabit.unit})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0, valOf(detailHabit, t) - 1);
                      onSetHabitVal(detailHabit.id, t, next);
                      setValInput(String(next));
                    }}
                    aria-label="Decrease value"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={valInput}
                    onChange={(e) => setValInput(e.target.value)}
                    aria-label="Habit value"
                    className="flex-1 px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-mono-num text-center text-base font-bold text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = valOf(detailHabit, t) + 1;
                      onSetHabitVal(detailHabit.id, t, next);
                      setValInput(String(next));
                    }}
                    aria-label="Increase value"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const num = Math.max(0, parseFloat(valInput) || 0);
                      onSetHabitVal(detailHabit.id, t, num);
                    }}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--on-accent)]"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* Live Stopwatch Timer for Time Habits */}
            {detailHabit.type === 'time' && (() => {
              const tmr = state.timers[detailHabit.id] || { start: 0, acc: 0 };
              const secs = tmr.acc + (tmr.start ? Math.floor((tickNow - tmr.start) / 1000) : 0);
              const running = Boolean(tmr.start);
              return (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-[var(--muted)] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> Focus timer
                    </div>
                    <div className="font-mono-num text-2xl font-bold text-[var(--ink)] mt-0.5">
                      {fmtDurationSec(secs)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onTimerToggle(detailHabit.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--ink)]"
                    >
                      {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {running ? 'Pause' : 'Start'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTimerLogMinutes(detailHabit.id)}
                      disabled={secs < 60}
                      className="px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
                    >
                      Log min
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Monthly Calendar */}
            {detailCalendar && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <button
                    type="button"
                    onClick={() => setCalMonthOffset((o) => o - 1)}
                    aria-label="Previous month"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-[var(--surface-2)] flex items-center justify-center"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-display text-sm font-bold text-[var(--ink)]">
                    {detailCalendar.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalMonthOffset((o) => Math.min(0, o + 1))}
                    disabled={calMonthOffset >= 0}
                    aria-label="Next month"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-[var(--surface-2)] flex items-center justify-center disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[var(--muted)] mb-1">
                  {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: detailCalendar.firstDow }).map((_, i) => (
                    <div key={`b_${i}`} />
                  ))}
                  {detailCalendar.cells.map((c) => {
                    const cls =
                      c.status === 'done'
                        ? 'text-white font-bold'
                        : c.status === 'frozen'
                        ? 'bg-[var(--info)] text-white font-bold'
                        : c.status === 'miss'
                        ? 'bg-[var(--danger-soft)] border border-[var(--danger)] text-[var(--ink)]'
                        : c.status === 'future'
                        ? 'opacity-25 bg-[var(--surface-2)] text-[var(--muted)]'
                        : 'bg-[var(--surface-2)] text-[var(--muted)]';
                    return (
                      <button
                        key={c.ds}
                        type="button"
                        disabled={c.status === 'future'}
                        onClick={() => {
                          if (c.status === 'miss') {
                            setSelectedMissedDay(c.ds === selectedMissedDay ? '' : c.ds);
                          } else {
                            onToggleDate(detailHabit, c.ds);
                          }
                        }}
                        style={c.status === 'done' ? { backgroundColor: detailHabit.color } : undefined}
                        className={`aspect-square rounded-lg text-xs font-mono-num flex items-center justify-center ${cls} ${
                          c.ds === t ? 'ring-2 ring-[var(--ink)]' : ''
                        }`}
                      >
                        {c.status === 'frozen' ? '❄' : c.dayNum}
                      </button>
                    );
                  })}
                </div>

                {selectedMissedDay && (
                  <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="text-xs text-[var(--ink)]">
                      Missed on <strong>{shortDate(selectedMissedDay)}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onFreezeDate(detailHabit.id, selectedMissedDay);
                          setSelectedMissedDay('');
                        }}
                        disabled={detailHabit.fz <= 0}
                        className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-[var(--info-soft)] text-[var(--info)] disabled:opacity-40"
                      >
                        Use freeze ({detailHabit.fz})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onToggleDate(detailHabit, selectedMissedDay);
                          setSelectedMissedDay('');
                        }}
                        className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--on-accent)]"
                      >
                        Mark done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 20-Week Activity Heatmap */}
            <div>
              <div className="text-xs font-semibold text-[var(--muted)] mb-2">20-week activity</div>
              <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-1">
                {detailHeatmap.map((c) => (
                  <div
                    key={c.ds}
                    title={c.ds}
                    className="w-3 h-3 rounded-[3px]"
                    style={{
                      backgroundColor:
                        c.level === 3
                          ? detailHabit.color
                          : c.level === 2
                          ? `${detailHabit.color}88`
                          : c.level === 1
                          ? 'var(--info)'
                          : 'var(--surface-2)',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Today's Note */}
            <div>
              <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitDailyNote">
                Note for today
              </label>
              <div className="flex gap-2">
                <input
                  id="habitDailyNote"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="How did it go today?"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)]"
                />
                <button
                  type="button"
                  onClick={() => onSaveDailyNote(detailHabit.id, t, noteInput)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--ink)]"
                >
                  Save
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = detailHabit.id;
                  onSelectHabitId(null);
                  onOpenEditor(id);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-[var(--surface-2)] text-[var(--ink)]"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  onDuplicateHabit(detailHabit);
                  onSelectHabitId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-[var(--surface-2)] text-[var(--ink)]"
              >
                <Copy className="w-3.5 h-3.5" /> Duplicate
              </button>
              <button
                type="button"
                onClick={() => {
                  onArchiveHabit(detailHabit.id);
                  onSelectHabitId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-[var(--surface-2)] text-[var(--ink)]"
              >
                <Archive className="w-3.5 h-3.5" /> Archive
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(detailHabit.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-[var(--danger-soft)] text-[var(--danger)] ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Habit Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={onCloseEditor}
        title={editingHabitId ? 'Edit habit' : 'New habit'}
        maxWidthClass="sm:max-w-lg"
      >
        <form onSubmit={handleSaveEditor} className="space-y-4">
          {!editingHabitId && (
            <div>
              <div className="text-xs font-semibold text-[var(--muted)] mb-2">Quick templates</div>
              <div className="flex flex-wrap gap-1.5">
                {HABIT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        name: tpl.name,
                        emoji: tpl.emoji,
                        type: tpl.type,
                        target: tpl.target,
                        unit: tpl.unit,
                        cat: tpl.cat,
                        section: tpl.section,
                        schedKind: tpl.schedKind || 'daily',
                        quota: tpl.quota || 3,
                      }))
                    }
                    className="px-3 py-1.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-medium text-[var(--ink)]"
                  >
                    {tpl.emoji} {tpl.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitNameIn">
              Habit name
            </label>
            <input
              id="habitNameIn"
              type="text"
              required
              maxLength={48}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Morning meditation"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitCatIn">
                Category
              </label>
              <select
                id="habitCatIn"
                value={form.cat}
                onChange={(e) => setForm((f) => ({ ...f, cat: e.target.value as HabitCategory }))}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)]"
              >
                {HABIT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitSecIn">
                Routine window
              </label>
              <select
                id="habitSecIn"
                value={form.section}
                onChange={(e) => setForm((f) => ({ ...f, section: e.target.value as HabitSection }))}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)]"
              >
                <option value="morning">Morning</option>
                <option value="any">Anytime</option>
                <option value="evening">Evening</option>
              </select>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--muted)] mb-1.5">Tracking type</div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'check', label: 'Check' },
                  { id: 'count', label: 'Count' },
                  { id: 'time', label: 'Timed' },
                  { id: 'neg', label: 'Avoid' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      type: opt.id,
                      target: opt.id === 'time' ? Math.max(5, f.target) : opt.id === 'count' ? Math.max(2, f.target) : 1,
                      unit: opt.id === 'time' ? 'min' : opt.id === 'count' ? f.unit || 'times' : '',
                    }))
                  }
                  className={`py-2 min-h-[40px] rounded-xl text-xs font-semibold ${
                    form.type === opt.id
                      ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'bg-[var(--surface-2)] text-[var(--muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {(form.type === 'count' || form.type === 'time') && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitTargetIn">
                  Daily target
                </label>
                <input
                  id="habitTargetIn"
                  type="number"
                  min={1}
                  max={9999}
                  value={form.target}
                  onChange={(e) => setForm((f) => ({ ...f, target: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] font-mono-num text-sm text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitUnitIn">
                  Unit
                </label>
                <input
                  id="habitUnitIn"
                  type="text"
                  maxLength={16}
                  value={form.unit}
                  onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                  placeholder={form.type === 'time' ? 'min' : 'cups / pages'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitSchedIn">
              Schedule
            </label>
            <select
              id="habitSchedIn"
              value={form.schedKind}
              onChange={(e) => setForm((f) => ({ ...f, schedKind: e.target.value as ScheduleKind }))}
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)]"
            >
              <option value="daily">Every day</option>
              <option value="dow">Specific weekdays</option>
              <option value="wquota">Weekly target (X times / week)</option>
              <option value="mquota">Monthly target (X times / month)</option>
              <option value="everyx">Every N days</option>
              <option value="weekend">Weekends only</option>
            </select>

            {form.schedKind === 'dow' && (
              <div className="flex gap-1.5 mt-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((lbl, idx) => {
                  const sel = form.dows.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          dows: sel ? f.dows.filter((d) => d !== idx) : [...f.dows, idx],
                        }))
                      }
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold ${
                        sel ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}

            {(form.schedKind === 'wquota' || form.schedKind === 'mquota') && (
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="number"
                  min={1}
                  max={form.schedKind === 'wquota' ? 7 : 31}
                  value={form.quota}
                  onChange={(e) => setForm((f) => ({ ...f, quota: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-20 px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] font-mono-num text-sm text-[var(--ink)]"
                />
                <span className="text-xs text-[var(--muted)]">
                  times per {form.schedKind === 'wquota' ? 'week' : 'month'}
                </span>
              </div>
            )}

            {form.schedKind === 'everyx' && (
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={form.x}
                  onChange={(e) => setForm((f) => ({ ...f, x: Math.max(2, Number(e.target.value) || 2) }))}
                  className="w-20 px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] font-mono-num text-sm text-[var(--ink)]"
                />
                <span className="text-xs text-[var(--muted)]">days interval</span>
              </div>
            )}
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--muted)] mb-1.5">Icon</div>
            <div className="grid grid-cols-8 gap-1.5">
              {HABIT_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, emoji: em }))}
                  className={`py-2 rounded-xl text-lg ${
                    form.emoji === em
                      ? 'bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]'
                      : 'bg-[var(--surface-2)] hover:bg-[var(--surface-3)]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--muted)] mb-1.5">Color</div>
            <div className="flex flex-wrap gap-2.5">
              {HABIT_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, color: col }))}
                  aria-label={`Color ${col}`}
                  className={`w-8 h-8 rounded-full transition-transform ${
                    form.color === col ? 'ring-2 ring-offset-2 ring-[var(--ink)] scale-110' : ''
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5" htmlFor="habitRemIn">
              Preferred time (optional)
            </label>
            <input
              id="habitRemIn"
              type="time"
              value={form.remTime}
              onChange={(e) => setForm((f) => ({ ...f, remTime: e.target.value }))}
              className="w-40 px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCloseEditor}
              className="px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-medium bg-[var(--surface-2)] text-[var(--ink)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-[var(--accent)] text-[var(--on-accent)]"
            >
              {editingHabitId ? 'Save changes' : 'Create habit'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Milestone Celebration Modal */}
      <Modal
        open={Boolean(milestoneModal)}
        onClose={onCloseMilestone}
        maxWidthClass="sm:max-w-sm"
      >
        {milestoneModal && (
          <div className="text-center py-4">
            <div className="text-5xl mb-3">{milestoneModal.habit.emoji}</div>
            <div className="font-mono-num text-6xl font-extrabold text-[var(--accent)]">
              {milestoneModal.days}
            </div>
            <div className="text-xs font-semibold uppercase tracking-widest text-[var(--muted)] mt-1">
              Day streak
            </div>
            <h3 className="font-display text-xl font-bold text-[var(--ink)] mt-4">
              {milestoneModal.habit.name}
            </h3>
            <p className="text-sm text-[var(--muted)] mt-2">
              {MILESTONE_COPY[milestoneModal.days] || 'Consistency builds lasting change.'}
            </p>
            <div className="mt-6 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => shareMilestoneCard(milestoneModal.habit, milestoneModal.days)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-medium bg-[var(--surface-2)] text-[var(--ink)]"
              >
                <Download className="w-4 h-4" /> Save card
              </button>
              <button
                type="button"
                onClick={onCloseMilestone}
                className="px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-[var(--accent)] text-[var(--on-accent)]"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </Modal>

      <RangeExcelExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Habits (Excel)"
        subtitle="Includes summary completion metrics, streaks, and a daily log sheet."
        earliestDate={earliestHabitDate}
        itemCountLabel={`${state.habits.length} ${state.habits.length === 1 ? 'habit' : 'habits'} will be included`}
        onExport={(from, to) => {
          exportHabitsExcel(state, from, to);
          onToast('Habits Excel (.xlsx) downloaded.');
        }}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteId)}
        title="Move habit to Recently Deleted?"
        description="You can restore deleted habits for up to 30 days from Settings."
        confirmLabel="Delete habit"
        danger
        onConfirm={() => {
          if (confirmDeleteId) {
            onDeleteHabit(confirmDeleteId);
            setConfirmDeleteId(null);
            onSelectHabitId(null);
          }
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
};
