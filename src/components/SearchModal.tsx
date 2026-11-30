import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, Dumbbell, Search, Smile } from 'lucide-react';
import { MOODS } from '../constants';
import type { AppState, AppTab } from '../types';
import { niceDate } from '../utils/date';
import { Modal } from './ui/Modal';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  onNavigateHabit: (habitId: string) => void;
  onNavigateJournal: (entryId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  onClose,
  state,
  onNavigateHabit,
  onNavigateJournal,
  onNavigateTab,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return null;

    const terms = q.split(/\s+/).filter(Boolean);
    const matches = (text: string) => {
      const hay = text.toLowerCase();
      return terms.every((t) => hay.includes(t));
    };

    const habits = state.habits
      .filter((h) => !h.arch && matches(`${h.name} ${h.cat} ${h.notes}`))
      .slice(0, 6);

    const journals = [...state.jr]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .filter((e) => matches(`${e.title} ${e.body} ${e.tags.join(' ')} ${e.location}`))
      .slice(0, 6);

    const moods = Object.keys(state.moodNotes)
      .filter((d) => matches(`${state.moodNotes[d]} ${d}`))
      .sort()
      .reverse()
      .slice(0, 5);

    const exercises = state.exs
      .filter((x) => x.active && matches(`${x.name} ${x.group}`))
      .slice(0, 6);

    return { habits, journals, moods, exercises };
  }, [query, state]);

  const hasAny =
    results &&
    (results.habits.length > 0 ||
      results.journals.length > 0 ||
      results.moods.length > 0 ||
      results.exercises.length > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Search Momentum"
      subtitle="Habits, journal entries, mood notes, and exercises"
      maxWidthClass="sm:max-w-xl"
    >
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search habits, #tags, journal text, exercises..."
          aria-label="Search Momentum"
          className="w-full pl-10 pr-4 py-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      <div className="mt-4 space-y-4">
        {!results && (
          <p className="text-sm text-[var(--muted)] text-center py-6">
            Type at least two characters to search across your habits, journal, mood notes, and exercises.
          </p>
        )}

        {results && !hasAny && (
          <p className="text-sm text-[var(--muted)] text-center py-6">
            No matching items found for &ldquo;{query}&rdquo;.
          </p>
        )}

        {results && results.habits.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-[var(--muted)] mb-2">
              Habits · {results.habits.length}
            </h3>
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              {results.habits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateHabit(h.id);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] text-left hover:bg-[var(--surface-2)] transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--ink)] truncate">
                      {h.emoji} {h.name}
                    </div>
                    <div className="text-xs text-[var(--muted)] truncate">
                      {h.cat} · {h.type}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {results && results.journals.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-[var(--muted)] mb-2">
              Journal · {results.journals.length}
            </h3>
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              {results.journals.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateJournal(e.id);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] text-left hover:bg-[var(--surface-2)] transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-[var(--good)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--ink)] truncate">
                      {e.title || e.body.slice(0, 48) || 'Journal entry'}
                    </div>
                    <div className="text-xs text-[var(--muted)] truncate">
                      {niceDate(e.date)} {e.tags.length ? `· ${e.tags.map((t) => `#${t}`).join(' ')}` : ''}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {results && results.exercises.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-[var(--muted)] mb-2">
              Workouts · {results.exercises.length}
            </h3>
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              {results.exercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('workouts');
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] text-left hover:bg-[var(--surface-2)] transition-colors"
                >
                  <Dumbbell className="w-4 h-4 text-[var(--info)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--ink)] truncate">{ex.name}</div>
                    <div className="text-xs text-[var(--muted)] truncate">
                      {ex.group} · Goal {ex.goal || '—'} {ex.unit}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {results && results.moods.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-[var(--muted)] mb-2">
              Mood notes · {results.moods.length}
            </h3>
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              {results.moods.map((d) => {
                const mi = state.mood[d];
                const mObj = typeof mi === 'number' && MOODS[mi] ? MOODS[mi] : null;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('journal');
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] text-left hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <Smile className="w-4 h-4 text-[var(--violet)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[var(--ink)] truncate">
                        {mObj ? `${mObj.emoji} ${mObj.label}` : 'Mood'} · {niceDate(d)}
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate">{state.moodNotes[d]}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
