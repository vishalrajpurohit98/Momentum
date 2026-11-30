import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Dumbbell,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { HabitsView } from './components/HabitsView';
import { InsightsView } from './components/InsightsView';
import { JournalView } from './components/JournalView';
import { SearchModal } from './components/SearchModal';
import { SettingsView } from './components/SettingsView';
import { TodayView } from './components/TodayView';
import { WorkoutsView } from './components/WorkoutsView';
import { createEmptyState, createStarterDemoState, DEFAULT_NOTEBOOKS } from './constants';
import {
  loadAppState,
  saveAppState,
} from './storage';
import type {
  AppSettings,
  AppState,
  AppTab,
  Exercise,
  Habit,
  HIITConfig,
  JournalEntry,
  JournalNotebook,
  WorkoutLogEntry,
} from './types';
import { todayStr } from './utils/date';
import { checkNewMilestone, isDone, targetOf, valOf } from './utils/habits';
import { playTone, triggerHaptic } from './utils/sound';

const PRIMARY_NAV: { id: AppTab; num: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', num: '01.', label: 'Today', icon: Sun },
  { id: 'habits', num: '02.', label: 'Habits', icon: CheckCircle2 },
  { id: 'journal', num: '03.', label: 'Journal', icon: BookOpen },
  { id: 'workouts', num: '04.', label: 'Workouts', icon: Dumbbell },
];

const SECONDARY_NAV: { id: AppTab; num: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'insights', num: '05.', label: 'Insights', icon: BarChart3 },
  { id: 'settings', num: '06.', label: 'Settings', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Habits modal routing state
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [habitEditorOpen, setHabitEditorOpen] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [milestoneModal, setMilestoneModal] = useState<{ habit: Habit; days: number } | null>(null);

  // Journal modal routing state
  const [readingEntryId, setReadingEntryId] = useState<string | null>(null);
  const [journalEditorOpen, setJournalEditorOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  // Persist to localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Synchronize theme, palette, font, paper grain & greyscale on <html>
  useEffect(() => {
    const root = document.documentElement;
    const applyAppearance = () => {
      const { theme, palette, font, greyscale, paperGrain, density } = state.set;
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const isDark = theme === 'dark' || theme === 'amoled' || (theme === 'auto' && prefersDark);

      root.classList.toggle('dark', isDark);
      root.classList.toggle('amoled', theme === 'amoled');
      root.classList.toggle('greyscale', Boolean(greyscale));
      root.classList.toggle('paper-grain', Boolean(paperGrain));
      root.setAttribute('data-palette', palette || 'mono');
      root.setAttribute('data-font', font || 'oswald');
      root.setAttribute('data-density', density || 'default');
    };

    applyAppearance();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (mq && state.set.theme === 'auto') {
      mq.addEventListener('change', applyAppearance);
      return () => mq.removeEventListener('change', applyAppearance);
    }
  }, [state.set]);

  // Cmd/Ctrl+K Search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // --- Habit Handlers ---
  const handleToggleDate = useCallback((habitOrId: Habit | string, ds: string) => {
    const habitId = typeof habitOrId === 'string' ? habitOrId : habitOrId.id;
    setState((prev) => {
      let newlyCompletedHabit: Habit | null = null;
      const nextHabits = prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        const t = targetOf(h);
        const cur = valOf(h, ds);
        const nextDone = { ...h.done };
        if (h.type === 'check' || h.type === 'neg') {
          if (cur >= t) {
            delete nextDone[ds];
          } else {
            nextDone[ds] = 1;
            newlyCompletedHabit = { ...h, done: nextDone };
          }
        } else {
          if (cur >= t) {
            delete nextDone[ds];
          } else {
            nextDone[ds] = cur + 1;
            if (nextDone[ds] >= t) newlyCompletedHabit = { ...h, done: nextDone };
          }
        }
        return { ...h, done: nextDone };
      });

      let nextMiles = prev.set.milesAwarded;
      if (newlyCompletedHabit) {
        triggerHaptic(12);
        playTone(740, 0.08, 0.05);
        const m = checkNewMilestone(newlyCompletedHabit, prev.set, ds);
        if (m) {
          nextMiles = { ...nextMiles, [`${(newlyCompletedHabit as Habit).id}:${m}`]: Date.now() };
          setTimeout(() => setMilestoneModal({ habit: newlyCompletedHabit!, days: m }), 120);
        }
      }

      return {
        ...prev,
        habits: nextHabits,
        set: { ...prev.set, milesAwarded: nextMiles },
      };
    });
  }, []);

  const handleSetHabitVal = useCallback((habitId: string, ds: string, val: number) => {
    setState((prev) => {
      let newlyCompletedHabit: Habit | null = null;
      const nextHabits = prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        const wasDone = isDone(h, ds);
        const nextDone = { ...h.done };
        if (val <= 0) delete nextDone[ds];
        else nextDone[ds] = val;
        const updated = { ...h, done: nextDone };
        if (!wasDone && isDone(updated, ds)) newlyCompletedHabit = updated;
        return updated;
      });

      let nextMiles = prev.set.milesAwarded;
      if (newlyCompletedHabit) {
        triggerHaptic(14);
        const m = checkNewMilestone(newlyCompletedHabit, prev.set, ds);
        if (m) {
          nextMiles = { ...nextMiles, [`${(newlyCompletedHabit as Habit).id}:${m}`]: Date.now() };
          setTimeout(() => setMilestoneModal({ habit: newlyCompletedHabit!, days: m }), 120);
        }
      }

      return {
        ...prev,
        habits: nextHabits,
        set: { ...prev.set, milesAwarded: nextMiles },
      };
    });
  }, []);

  const handleFreezeDate = useCallback(
    (habitId: string, ds: string) => {
      setState((prev) => {
        const target = prev.habits.find((h) => h.id === habitId);
        if (!target || target.fz <= 0 || target.frozen?.[ds]) return prev;
        return {
          ...prev,
          habits: prev.habits.map((h) =>
            h.id === habitId
              ? {
                  ...h,
                  fz: Math.max(0, h.fz - 1),
                  frozen: { ...(h.frozen || {}), [ds]: true },
                }
              : h
          ),
        };
      });
      showToast('Streak freeze applied.');
    },
    [showToast]
  );

  const handleSaveDailyNote = useCallback((habitId: string, ds: string, note: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        const nextNotes = { ...(h.dnotes || {}) };
        if (note.trim()) nextNotes[ds] = note.trim();
        else delete nextNotes[ds];
        return { ...h, dnotes: nextNotes };
      }),
    }));
  }, []);

  const handleSaveHabit = useCallback((habit: Habit) => {
    setState((prev) => {
      const exists = prev.habits.some((h) => h.id === habit.id);
      return {
        ...prev,
        habits: exists
          ? prev.habits.map((h) => (h.id === habit.id ? habit : h))
          : [habit, ...prev.habits],
      };
    });
  }, []);

  const handleDuplicateHabit = useCallback(
    (habit: Habit) => {
      const copy: Habit = {
        ...habit,
        id: `hb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${habit.name} (Copy)`,
        created: todayStr(),
        start: todayStr(),
        done: {},
        frozen: {},
        dnotes: {},
        fz: 1,
        arch: false,
        archAt: '',
      };
      setState((prev) => ({ ...prev, habits: [copy, ...prev.habits] }));
      showToast(`Duplicated "${habit.name}".`);
    },
    [showToast]
  );

  const handleArchiveHabit = useCallback((habitId: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === habitId ? { ...h, arch: true, archAt: todayStr() } : h
      ),
    }));
  }, []);

  const handleDeleteHabit = useCallback((habitId: string) => {
    setState((prev) => {
      const target = prev.habits.find((h) => h.id === habitId);
      if (!target) return prev;
      return {
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
        trash: [
          {
            id: `tr_${Date.now()}`,
            kind: 'habit',
            deletedAt: Date.now(),
            label: `${target.emoji} ${target.name}`,
            payload: target,
          },
          ...prev.trash,
        ],
      };
    });
  }, []);

  const handleTimerToggle = useCallback((habitId: string) => {
    setState((prev) => {
      const cur = prev.timers[habitId] || { start: 0, acc: 0 };
      const nowMs = Date.now();
      const next =
        cur.start > 0
          ? { start: 0, acc: cur.acc + Math.floor((nowMs - cur.start) / 1000) }
          : { start: nowMs, acc: cur.acc };
      return {
        ...prev,
        timers: { ...prev.timers, [habitId]: next },
      };
    });
  }, []);

  const handleTimerLogMinutes = useCallback(
    (habitId: string) => {
      const t = todayStr();
      setState((prev) => {
        const cur = prev.timers[habitId] || { start: 0, acc: 0 };
        const totalSec =
          cur.acc + (cur.start > 0 ? Math.floor((Date.now() - cur.start) / 1000) : 0);
        const mins = Math.max(1, Math.round(totalSec / 60));
        const nextHabits = prev.habits.map((h) => {
          if (h.id !== habitId) return h;
          const nextVal = valOf(h, t) + mins;
          return { ...h, done: { ...h.done, [t]: nextVal } };
        });
        return {
          ...prev,
          habits: nextHabits,
          timers: { ...prev.timers, [habitId]: { start: 0, acc: 0 } },
        };
      });
      showToast('Timer session logged.');
    },
    [showToast]
  );

  // --- Mood Handlers ---
  const handleSetMood = useCallback((ds: string, moodIndex: number | null) => {
    setState((prev) => {
      const nextMood = { ...prev.mood };
      if (moodIndex === null) delete nextMood[ds];
      else nextMood[ds] = moodIndex;
      return { ...prev, mood: nextMood };
    });
  }, []);

  const handleSetMoodNote = useCallback((ds: string, note: string) => {
    setState((prev) => {
      const nextNotes = { ...prev.moodNotes };
      if (note.trim()) nextNotes[ds] = note.trim();
      else delete nextNotes[ds];
      return { ...prev, moodNotes: nextNotes };
    });
  }, []);

  // --- Journal Handlers ---
  const handleSaveEntry = useCallback((entry: JournalEntry) => {
    setState((prev) => {
      const exists = prev.jr.some((e) => e.id === entry.id);
      return {
        ...prev,
        jr: exists ? prev.jr.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...prev.jr],
      };
    });
  }, []);

  const handleToggleFavorite = useCallback((entryId: string) => {
    setState((prev) => ({
      ...prev,
      jr: prev.jr.map((e) => (e.id === entryId ? { ...e, favorite: !e.favorite } : e)),
    }));
  }, []);

  const handleDeleteEntry = useCallback((entryId: string) => {
    setState((prev) => {
      const target = prev.jr.find((e) => e.id === entryId);
      if (!target) return prev;
      return {
        ...prev,
        jr: prev.jr.filter((e) => e.id !== entryId),
        trash: [
          {
            id: `tr_${Date.now()}`,
            kind: 'journal',
            deletedAt: Date.now(),
            label: target.title || 'Journal entry',
            payload: target,
          },
          ...prev.trash,
        ],
      };
    });
  }, []);

  const handleCreateNotebook = useCallback((nb: JournalNotebook) => {
    setState((prev) => ({
      ...prev,
      jrBooks: [...(prev.jrBooks.length ? prev.jrBooks : DEFAULT_NOTEBOOKS), nb],
    }));
  }, []);

  const handleImportJournalEntries = useCallback(
    (entries: JournalEntry[]) => {
      let addedCount = 0;
      setState((prev) => {
        const existingIds = new Set(prev.jr.map((e) => e.id));
        const toAdd = entries.filter((e) => !existingIds.has(e.id));
        addedCount = toAdd.length;
        if (toAdd.length === 0) return prev;
        return { ...prev, jr: [...toAdd, ...prev.jr] };
      });
      setTimeout(() => {
        showToast(
          addedCount > 0
            ? `Imported ${addedCount} journal ${addedCount === 1 ? 'entry' : 'entries'}.`
            : 'All entries in that file are already in your journal.'
        );
      }, 0);
    },
    [showToast]
  );

  // --- Workout Handlers ---
  const handleAddExercise = useCallback((ex: Exercise) => {
    setState((prev) => ({ ...prev, exs: [...prev.exs, ex] }));
  }, []);

  const handleDeleteExercise = useCallback((exId: string) => {
    setState((prev) => ({
      ...prev,
      exs: prev.exs.map((e) => (e.id === exId ? { ...e, active: false } : e)),
    }));
  }, []);

  const handleSaveQuickLog = useCallback(
    (exId: string, sets: number[]) => {
      const t = todayStr();
      const entry: WorkoutLogEntry = {
        id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        exId,
        d: t,
        sets,
        ts: Date.now(),
      };
      setState((prev) => {
        let nextHabits = prev.habits;
        if (sets.length > 0 && prev.set.wkHabitId !== 'none') {
          const wkCfg = prev.set.wkHabitId;
          const linked = wkCfg
            ? prev.habits.find((h) => h.id === wkCfg && !h.arch)
            : prev.habits.find(
                (h) =>
                  !h.arch &&
                  (h.cat === 'Fitness' || /workout|gym|train|exercise/i.test(h.name))
              );
          if (linked && !isDone(linked, t)) {
            nextHabits = prev.habits.map((h) =>
              h.id === linked.id ? { ...h, done: { ...h.done, [t]: targetOf(h) } } : h
            );
          }
        }
        return { ...prev, wlog: [entry, ...prev.wlog], habits: nextHabits };
      });
      triggerHaptic([15, 30, 15]);
      showToast('Workout logged!');
    },
    [showToast]
  );

  // --- Settings & Global Handlers ---
  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({ ...prev, set: { ...prev.set, ...patch } }));
  }, []);

  const handleRestoreArchivedHabit = useCallback((habitId: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => (h.id === habitId ? { ...h, arch: false, archAt: '' } : h)),
    }));
  }, []);

  const handleRestoreTrashItem = useCallback((trashId: string) => {
    setState((prev) => {
      const item = prev.trash.find((t) => t.id === trashId);
      if (!item) return prev;
      return {
        ...prev,
        trash: prev.trash.filter((t) => t.id !== trashId),
        habits:
          item.kind === 'habit'
            ? [{ ...(item.payload as Habit), arch: false }, ...prev.habits]
            : prev.habits,
        jr: item.kind === 'journal' ? [item.payload as JournalEntry, ...prev.jr] : prev.jr,
      };
    });
  }, []);

  const handlePermanentDeleteTrash = useCallback((trashId: string) => {
    setState((prev) => ({
      ...prev,
      trash: prev.trash.filter((t) => t.id !== trashId),
    }));
  }, []);

  const openNewHabitFlow = () => {
    setActiveTab('habits');
    setEditingHabitId(null);
    setHabitEditorOpen(true);
  };

  const openNewJournalFlow = () => {
    setActiveTab('journal');
    setEditingEntryId(null);
    setJournalEditorOpen(true);
  };

  const isSecondaryActive = SECONDARY_NAV.some((item) => item.id === activeTab);

  return (
    <div className="brutalist-app min-h-dvh bg-[var(--bg)] text-[var(--ink)] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh border-r-[3px] border-[var(--border-strong)] bg-[var(--surface)] px-7 py-8 justify-between">
        <div className="space-y-8">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="w-full border-[4px] border-[var(--border-strong)] py-2.5 px-3 text-center font-display text-3xl font-bold uppercase tracking-tight text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--surface)] transition-colors whitespace-nowrap"
          >
            Momentum
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2.5 min-h-[42px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] font-mono-num text-xs font-semibold uppercase text-[var(--ink)] transition-colors"
          >
            <span className="flex items-center gap-2">
              <Search className="w-4 h-4" />
              <span>Search...</span>
            </span>
            <kbd className="text-[11px] font-mono-num px-1.5 py-0.5 bg-[var(--ink)] text-[var(--surface)]">
              ⌘K
            </kbd>
          </button>

          <nav className="space-y-3" aria-label="Primary navigation">
            {[...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`block w-fit text-left font-display text-xl font-bold uppercase tracking-wide pb-0.5 border-b-4 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--ink)] text-[var(--ink)]'
                      : 'border-transparent text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--muted)]'
                  }`}
                >
                  <span className="font-mono-num text-sm mr-2 opacity-70">{item.num}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={openNewHabitFlow}
          className="brutal-btn-dark w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] text-lg font-bold"
        >
          <Plus className="w-5 h-5" />
          <span>New habit</span>
        </button>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-2.5 border-b-[3px] border-[var(--border-strong)] bg-[var(--surface)]">
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className="flex items-center gap-2 min-h-[40px]"
        >
          <span className="px-2 py-0.5 border-2 border-[var(--border-strong)] font-display text-lg font-bold uppercase tracking-tight text-[var(--ink)]">
            Momentum
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Search"
            onClick={() => setSearchOpen(true)}
            className="min-h-[40px] min-w-[40px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] flex items-center justify-center text-[var(--ink)]"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={openNewHabitFlow}
            className="brutal-btn-dark inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] text-sm font-bold"
          >
            <Plus className="w-4 h-4" />
            <span>New</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-8 lg:px-14 py-7 sm:py-10 pb-24 lg:pb-12">
        <div className="max-w-5xl mx-auto">
          {activeTab === 'today' && (
            <TodayView
              state={state}
              onToggleHabitToday={(habit) => handleToggleDate(habit.id, todayStr())}
              onSetMoodToday={(idx) => handleSetMood(todayStr(), idx)}
              onOpenHabitDetail={(habitId) => {
                setSelectedHabitId(habitId);
                setActiveTab('habits');
              }}
              onOpenNewHabit={openNewHabitFlow}
              onOpenNewJournal={openNewJournalFlow}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onDismissRecap={(weekIso) => handleUpdateSettings({ recapHiddenWeek: weekIso })}
              onLoadStarterDemo={() => {
                setState(createStarterDemoState());
                showToast('Starter sample loaded.');
              }}
            />
          )}

          {activeTab === 'habits' && (
            <HabitsView
              state={state}
              selectedHabitId={selectedHabitId}
              onSelectHabitId={setSelectedHabitId}
              editorOpen={habitEditorOpen}
              editingHabitId={editingHabitId}
              onOpenEditor={(habitId) => {
                setEditingHabitId(habitId ?? null);
                setHabitEditorOpen(true);
              }}
              onCloseEditor={() => {
                setHabitEditorOpen(false);
                setEditingHabitId(null);
              }}
              onToggleDate={handleToggleDate}
              onSetHabitVal={handleSetHabitVal}
              onFreezeDate={handleFreezeDate}
              onSaveDailyNote={handleSaveDailyNote}
              onSaveHabit={handleSaveHabit}
              onDuplicateHabit={handleDuplicateHabit}
              onArchiveHabit={handleArchiveHabit}
              onDeleteHabit={handleDeleteHabit}
              onTimerToggle={handleTimerToggle}
              onTimerLogMinutes={handleTimerLogMinutes}
              milestoneModal={milestoneModal}
              onCloseMilestone={() => setMilestoneModal(null)}
              onToast={showToast}
            />
          )}

          {activeTab === 'journal' && (
            <JournalView
              state={state}
              readingEntryId={readingEntryId}
              onSelectReadingId={setReadingEntryId}
              editorOpen={journalEditorOpen}
              editingEntryId={editingEntryId}
              onOpenEditor={(entryId) => {
                setEditingEntryId(entryId ?? null);
                setJournalEditorOpen(true);
              }}
              onCloseEditor={() => {
                setJournalEditorOpen(false);
                setEditingEntryId(null);
              }}
              onSaveEntry={handleSaveEntry}
              onToggleFavorite={handleToggleFavorite}
              onDeleteEntry={handleDeleteEntry}
              onCreateNotebook={handleCreateNotebook}
              onSetMood={handleSetMood}
              onSetMoodNote={handleSetMoodNote}
              onImportJournalEntries={handleImportJournalEntries}
              onToast={showToast}
            />
          )}

          {activeTab === 'workouts' && (
            <WorkoutsView
              state={state}
              onAddExercise={handleAddExercise}
              onDeleteExercise={handleDeleteExercise}
              onSaveQuickLog={handleSaveQuickLog}
              onSetLinkedHabit={(habitId) => handleUpdateSettings({ wkHabitId: habitId })}
              onSaveHiitCfg={(cfg: HIITConfig) => handleUpdateSettings({ hiit: cfg })}
              onToast={showToast}
            />
          )}

          {activeTab === 'insights' && (
            <InsightsView
              state={state}
              onOpenHabitDetail={(habitId) => {
                setSelectedHabitId(habitId);
                setActiveTab('habits');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              state={state}
              onUpdateSettings={handleUpdateSettings}
              onRestoreArchivedHabit={handleRestoreArchivedHabit}
              onRestoreTrashItem={handleRestoreTrashItem}
              onPermanentDeleteTrash={handlePermanentDeleteTrash}
              onImportState={(next) => setState(next)}
              onResetAllData={() => {
                setState(createEmptyState());
              }}
              onLoadStarterDemo={() => setState(createStarterDemoState())}
              onImportJournalEntries={handleImportJournalEntries}
              onToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation + Secondary Spaces Drawer */}
      {moreMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50"
          onClick={() => setMoreMenuOpen(false)}
        >
          <div
            className="absolute bottom-16 right-3 left-3 border-[3px] border-[var(--border-strong)] bg-[var(--surface)] p-3 shadow-[8px_8px_0px_var(--border-strong)] space-y-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-1 border-b border-[var(--border)]">
              <span className="font-mono-num text-xs font-bold uppercase text-[var(--muted)]">
                More spaces
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMoreMenuOpen(false)}
                className="p-1.5 text-[var(--ink)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {SECONDARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMoreMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-3 min-h-[44px] font-display text-base font-bold uppercase transition-colors ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--surface)]'
                      : 'text-[var(--ink)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t-[3px] border-[var(--border-strong)] bg-[var(--surface)] px-1 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMoreMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2 min-h-[54px] font-display text-xs uppercase font-bold transition-colors ${
                  active ? 'bg-[var(--ink)] text-[var(--surface)]' : 'text-[var(--ink)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreMenuOpen((prev) => !prev)}
            className={`flex flex-col items-center justify-center gap-1 py-2 min-h-[54px] font-display text-xs uppercase font-bold transition-colors ${
              isSecondaryActive || moreMenuOpen
                ? 'bg-[var(--ink)] text-[var(--surface)]'
                : 'text-[var(--ink)]'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Global Search Modal */}
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        state={state}
        onNavigateHabit={(habitId) => {
          setSelectedHabitId(habitId);
          setActiveTab('habits');
        }}
        onNavigateJournal={(entryId) => {
          setReadingEntryId(entryId);
          setActiveTab('journal');
        }}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 border-[3px] border-[var(--border-strong)] bg-[var(--ink)] font-mono-num text-xs font-bold uppercase text-[var(--surface)] shadow-[4px_4px_0px_var(--accent)] whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
