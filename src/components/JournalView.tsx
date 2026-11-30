import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar as CalIcon,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Heart,
  Image as ImageIcon,
  MapPin,
  Plus,
  Search,
  Smile,
  Star,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  HABIT_COLORS,
  JOURNAL_TEMPLATES,
  MOOD_REASONS,
  MOODS,
} from '../constants';
import { parseJournalImportJson } from '../storage';
import type { AppState, JournalEntry, JournalNotebook } from '../types';
import { addDays, fmtDate, niceDate, pad2, todayStr } from '../utils/date';
import { JournalExportModal } from './ExportModals';
import { ConfirmModal, Modal } from './ui/Modal';

interface JournalViewProps {
  state: AppState;
  readingEntryId: string | null;
  onSelectReadingId: (id: string | null) => void;
  editorOpen: boolean;
  editingEntryId: string | null;
  onOpenEditor: (id: string | null, prefillDate?: string) => void;
  onCloseEditor: () => void;
  onSaveEntry: (entry: JournalEntry, isNew: boolean) => void;
  onToggleFavorite: (entryId: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onCreateNotebook: (nb: JournalNotebook) => void;
  onSetMood: (ds: string, moodIndex: number) => void;
  onSetMoodNote: (ds: string, note: string) => void;
  onImportJournalEntries: (entries: JournalEntry[]) => void;
  onToast: (msg: string) => void;
}

type JrSubTab = 'timeline' | 'calendar' | 'photos' | 'mood';

async function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image load failed'));
      img.onload = () => {
        const maxSide = 1280;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No canvas context'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const JournalView: React.FC<JournalViewProps> = ({
  state,
  readingEntryId,
  onSelectReadingId,
  editorOpen,
  editingEntryId,
  onOpenEditor,
  onCloseEditor,
  onSaveEntry,
  onToggleFavorite,
  onDeleteEntry,
  onCreateNotebook,
  onSetMood,
  onSetMoodNote,
  onImportJournalEntries,
  onToast,
}) => {
  const importFileRef = React.useRef<HTMLInputElement>(null);
  const [subTab, setSubTab] = useState<JrSubTab>('timeline');
  const [notebookFilter, setNotebookFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [searchQ, setSearchQ] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  // Calendar state
  const [calOffset, setCalOffset] = useState(0);
  const [calSelectedDay, setCalSelectedDay] = useState(todayStr());

  // Mood tab state
  const [moodCalOffset, setMoodCalOffset] = useState(0);
  const [moodRangeDays, setMoodRangeDays] = useState<7 | 30 | 90>(30);
  const [moodRemark, setMoodRemark] = useState('');

  // Notebook creator & export modals
  const [nbModalOpen, setNbModalOpen] = useState(false);
  const [nbName, setNbName] = useState('');
  const [nbColor, setNbColor] = useState(HABIT_COLORS[0]);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  // Lightbox / delete confirm
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const t = todayStr();
  const now = new Date();

  useEffect(() => {
    setMoodRemark(state.moodNotes[t] || '');
  }, [state.moodNotes, t]);

  // Filtered entries
  const filteredEntries = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return [...state.jr]
      .filter((e) => {
        if (notebookFilter !== 'all' && e.notebookId !== notebookFilter) return false;
        if (favoritesOnly && !e.favorite) return false;
        if (tagFilter && !e.tags.includes(tagFilter)) return false;
        if (q) {
          const hay = `${e.title} ${e.body} ${e.tags.join(' ')} ${e.location}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.createdAt - a.createdAt));
  }, [state.jr, notebookFilter, favoritesOnly, tagFilter, searchQ]);

  const allTags = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of state.jr) {
      for (const tg of e.tags) {
        counts[tg] = (counts[tg] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [state.jr]);

  const favoritesCount = useMemo(
    () => state.jr.filter((e) => e.favorite).length,
    [state.jr]
  );

  // Journal streaks
  const jrStats = useMemo(() => {
    const uniqueDays = new Set(state.jr.map((e) => e.date));
    let cur = 0;
    for (let i = 0; i < 400; i++) {
      const ds = fmtDate(addDays(now, -i));
      if (uniqueDays.has(ds)) cur++;
      else if (i === 0) continue;
      else break;
    }
    return { cur, entries: state.jr.length, days: uniqueDays.size };
  }, [state.jr, t]);

  const readingEntry = useMemo(
    () => state.jr.find((e) => e.id === readingEntryId) || null,
    [state.jr, readingEntryId]
  );

  // Journal editor form state
  const [edForm, setEdForm] = useState<{
    date: string;
    time: string;
    title: string;
    body: string;
    notebookId: string;
    mood: number | null;
    tagsInput: string;
    location: string;
    favorite: boolean;
    photos: string[];
  }>({
    date: t,
    time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
    title: '',
    body: '',
    notebookId: state.jrBooks[0]?.id || 'nb_daily',
    mood: null,
    tagsInput: '',
    location: '',
    favorite: false,
    photos: [],
  });

  useEffect(() => {
    if (!editorOpen) return;
    const existing = editingEntryId ? state.jr.find((e) => e.id === editingEntryId) : null;
    if (existing) {
      setEdForm({
        date: existing.date,
        time: existing.time,
        title: existing.title,
        body: existing.body,
        notebookId: existing.notebookId,
        mood: existing.mood,
        tagsInput: existing.tags.map((tg) => `#${tg}`).join(' '),
        location: existing.location,
        favorite: existing.favorite,
        photos: existing.photos,
      });
    } else {
      const dNow = new Date();
      setEdForm({
        date: calSelectedDay && subTab === 'calendar' ? calSelectedDay : t,
        time: `${pad2(dNow.getHours())}:${pad2(dNow.getMinutes())}`,
        title: '',
        body: '',
        notebookId: notebookFilter !== 'all' ? notebookFilter : state.jrBooks[0]?.id || 'nb_daily',
        mood: typeof state.mood[t] === 'number' ? state.mood[t] : null,
        tagsInput: '',
        location: '',
        favorite: false,
        photos: [],
      });
    }
  }, [editorOpen, editingEntryId, state.jr, state.jrBooks, notebookFilter, t]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remainingSlots = Math.max(0, 6 - edForm.photos.length);
    const slice = files.slice(0, remainingSlots);
    try {
      const compressed = await Promise.all(slice.map(compressPhoto));
      setEdForm((f) => ({ ...f, photos: [...f.photos, ...compressed] }));
    } catch {
      onToast('Could not process selected photo');
    }
    e.target.value = '';
  };

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!edForm.title.trim() && !edForm.body.trim() && edForm.photos.length === 0) {
      onToast('Write a line or add a photo before saving');
      return;
    }
    const tags = Array.from(
      new Set(
        edForm.tagsInput
          .split(/[\s,]+/)
          .map((s) => s.replace(/^#/, '').trim().toLowerCase())
          .filter(Boolean)
      )
    );
    const existing = editingEntryId ? state.jr.find((x) => x.id === editingEntryId) : null;
    const entry: JournalEntry = {
      id: existing?.id || `jr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      date: edForm.date || t,
      time: edForm.time || '20:00',
      title: edForm.title.trim(),
      body: edForm.body.trim(),
      notebookId: edForm.notebookId || 'nb_daily',
      mood: edForm.mood,
      tags,
      location: edForm.location.trim(),
      favorite: edForm.favorite,
      photos: edForm.photos,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
    onSaveEntry(entry, !existing);
    onCloseEditor();
  };

  // Calendar grid for Journal Calendar tab
  const journalCalendar = useMemo(() => {
    const base = new Date(now.getFullYear(), now.getMonth() + calOffset, 1);
    const y = base.getFullYear();
    const m = base.getMonth();
    const firstDow = (base.getDay() + 6) % 7;
    const daysInMon = new Date(y, m + 1, 0).getDate();
    const byDay: Record<string, JournalEntry[]> = {};
    for (const entry of state.jr) {
      if (!byDay[entry.date]) byDay[entry.date] = [];
      byDay[entry.date].push(entry);
    }
    const cells = Array.from({ length: daysInMon }, (_, idx) => {
      const ds = `${y}-${pad2(m + 1)}-${pad2(idx + 1)}`;
      return { ds, day: idx + 1, count: byDay[ds]?.length || 0, mood: state.mood[ds] };
    });
    return {
      title: base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      firstDow,
      cells,
      selectedEntries: byDay[calSelectedDay] || [],
    };
  }, [calOffset, state.jr, state.mood, calSelectedDay]);

  // All photos across journal
  const allPhotos = useMemo(() => {
    const items: { url: string; entry: JournalEntry }[] = [];
    for (const e of [...state.jr].sort((a, b) => (a.date < b.date ? 1 : -1))) {
      for (const p of e.photos) {
        items.push({ url: p, entry: e });
      }
    }
    return items;
  }, [state.jr]);

  // Mood analytics for Mood tab
  const moodStats = useMemo(() => {
    const counts = MOODS.map(() => 0);
    let logged = 0;
    let sum = 0;
    const points: { ds: string; score: number; color: string; emoji: string; label: string }[] = [];
    for (let i = moodRangeDays - 1; i >= 0; i--) {
      const ds = fmtDate(addDays(now, -i));
      const mi = state.mood[ds];
      if (typeof mi === 'number' && mi >= 0 && mi < MOODS.length) {
        logged++;
        sum += MOODS[mi].score;
        counts[mi]++;
        points.push({ ds, score: MOODS[mi].score, color: MOODS[mi].color, emoji: MOODS[mi].emoji, label: MOODS[mi].label });
      }
    }
    const avg = logged ? sum / logged : 0;
    const avgIdx = logged ? Math.max(0, Math.min(MOODS.length - 1, Math.round(7 - avg))) : -1;
    return { counts, logged, avg, avgMood: avgIdx >= 0 ? MOODS[avgIdx] : null, points };
  }, [state.mood, moodRangeDays]);

  const moodCalendar = useMemo(() => {
    const base = new Date(now.getFullYear(), now.getMonth() + moodCalOffset, 1);
    const y = base.getFullYear();
    const m = base.getMonth();
    const firstDow = (base.getDay() + 6) % 7;
    const daysInMon = new Date(y, m + 1, 0).getDate();
    const cells = Array.from({ length: daysInMon }, (_, idx) => {
      const ds = `${y}-${pad2(m + 1)}-${pad2(idx + 1)}`;
      return { ds, day: idx + 1, mi: typeof state.mood[ds] === 'number' ? state.mood[ds] : -1 };
    });
    return {
      title: base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      firstDow,
      cells,
    };
  }, [moodCalOffset, state.mood]);

  const notebookMap = useMemo(() => {
    const map: Record<string, JournalNotebook> = {};
    for (const b of state.jrBooks) map[b.id] = b;
    return map;
  }, [state.jrBooks]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b-[3px] border-[var(--border-strong)]">
        <div className="min-w-0">
          <div className="brutal-label">03 · Reflections &amp; Check-ins</div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight leading-none text-[var(--ink)] mt-2.5">
            Journal &amp; Mood
          </h1>
          <p className="font-mono-num text-xs text-[var(--muted)] mt-2 tabular-nums">
            {jrStats.entries} entries · {jrStats.days} days · {jrStats.cur}D streak
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={importFileRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                try {
                  const entries = parseJournalImportJson(String(reader.result || ''));
                  onImportJournalEntries(entries);
                } catch {
                  onToast('Could not read journal entries from that JSON file.');
                }
              };
              reader.readAsText(file);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importFileRef.current?.click()}
            className="brutal-btn inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-bold whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            disabled={state.jr.length === 0}
            className="brutal-btn inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-bold disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => onOpenEditor(null)}
            className="brutal-btn-dark inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> New entry
          </button>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="grid grid-cols-4 sm:inline-grid border-[3px] border-[var(--border-strong)] bg-[var(--surface)] w-full sm:w-auto">
        {(
          [
            { id: 'timeline', label: 'Timeline', icon: BookOpen },
            { id: 'calendar', label: 'Calendar', icon: CalIcon },
            { id: 'photos', label: 'Photos', icon: ImageIcon },
            { id: 'mood', label: 'Mood', icon: Smile },
          ] as const
        ).map((tab, idx) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-4 py-2.5 min-h-[44px] text-[11px] sm:text-xs font-display font-bold uppercase tracking-wide transition-colors ${
                idx > 0 ? 'border-l-2 border-[var(--border-strong)]' : ''
              } ${
                active
                  ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                  : 'text-[var(--ink)] hover:bg-[var(--surface-2)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TIMELINE SUB-VIEW */}
      {subTab === 'timeline' && (
        <div className="space-y-4">
          {/* Compact Search & Filter Bar */}
          <div className="brutal-panel p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="relative sm:col-span-5 min-w-0">
                <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search entries or #tags..."
                  className="w-full min-w-0 pl-9 pr-3 py-2 min-h-[42px] bg-[var(--surface-2)] text-xs text-[var(--ink)]"
                />
              </div>

              <div className="sm:col-span-4 flex gap-2 min-w-0">
                <select
                  aria-label="Filter by notebook"
                  value={notebookFilter}
                  onChange={(e) => setNotebookFilter(e.target.value)}
                  className="min-w-0 flex-1 px-3 py-2 min-h-[42px] bg-[var(--surface)] text-xs font-medium text-[var(--ink)]"
                >
                  <option value="all">All notebooks</option>
                  {state.jrBooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setNbModalOpen(true)}
                  className="px-3 py-2 min-h-[42px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-bold uppercase text-[var(--ink)] whitespace-nowrap shrink-0"
                >
                  + Book
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFavoritesOnly((f) => !f)}
                className={`sm:col-span-3 flex items-center justify-between px-3 py-2 min-h-[42px] border-2 border-[var(--border-strong)] text-xs font-bold uppercase transition-colors ${
                  favoritesOnly
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Star className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-current' : ''}`} /> Favorites
                </span>
                <span className="font-mono-num tabular-nums">{favoritesCount}</span>
              </button>
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border)]">
                {tagFilter && (
                  <button
                    type="button"
                    onClick={() => setTagFilter('')}
                    className="px-2.5 py-1 border border-[var(--border-strong)] bg-[var(--accent)] text-[var(--on-accent)] font-mono-num text-[11px] font-bold"
                  >
                    #{tagFilter} ×
                  </button>
                )}
                {allTags.map(([tg]) => (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => setTagFilter(tg === tagFilter ? '' : tg)}
                    className={`px-2.5 py-1 border border-[var(--border-strong)] font-mono-num text-[11px] font-medium transition-colors ${
                      tagFilter === tg
                        ? 'bg-[var(--accent)] text-[var(--on-accent)] font-bold'
                        : 'bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)]'
                    }`}
                  >
                    #{tg}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Entries Feed */}
          <div className="space-y-3.5">
            {filteredEntries.length === 0 ? (
              <div className="brutal-panel p-8 sm:p-10 text-center">
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  {state.jr.length === 0 ? 'Your journal is empty' : 'No entries match your filters'}
                </h2>
                <p className="text-sm text-[var(--muted)] mt-1.5 max-w-md mx-auto">
                  Capture thoughts, daily reflections, gratitude lists, and photos privately on this device.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenEditor(null)}
                  className="brutal-btn-dark mt-4 inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-bold"
                >
                  <Plus className="w-4 h-4" /> Write entry
                </button>
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const nb = notebookMap[entry.notebookId];
                const moodObj = typeof entry.mood === 'number' && MOODS[entry.mood] ? MOODS[entry.mood] : null;
                return (
                  <article
                    key={entry.id}
                    className="brutal-panel p-4 sm:p-5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectReadingId(entry.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[11px] text-[var(--muted)] tabular-nums">
                          <span>{niceDate(entry.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.time}</span>
                          {nb && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold uppercase" style={{ color: nb.color }}>
                                {nb.name}
                              </span>
                            </>
                          )}
                          {moodObj && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {moodObj.emoji} {moodObj.label}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)] mt-1.5 break-words">
                          {entry.title || 'Untitled reflection'}
                        </h3>
                        {entry.body && (
                          <p className="text-sm text-[var(--ink-2)] mt-1.5 line-clamp-3 whitespace-pre-line leading-relaxed break-words">
                            {entry.body}
                          </p>
                        )}
                        {entry.tags.length > 0 && (
                          <div className="mt-2.5 font-mono-num text-[11px] text-[var(--muted)] break-words">
                            {entry.tags.map((tg) => `#${tg}`).join(' · ')}
                          </div>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={entry.favorite ? 'Remove favorite' : 'Favorite entry'}
                        className={`min-h-[40px] min-w-[40px] border-2 border-[var(--border-strong)] flex items-center justify-center shrink-0 transition-colors ${
                          entry.favorite
                            ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                            : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${entry.favorite ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    {entry.photos.length > 0 && (
                      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                        {entry.photos.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLightboxUrl(url)}
                            className="w-16 h-16 sm:w-20 sm:h-20 overflow-hidden border-2 border-[var(--border-strong)] shrink-0"
                          >
                            <img src={url} alt={`Journal photo ${idx + 1}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* CALENDAR SUB-VIEW */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 brutal-panel p-4 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => setCalOffset((o) => o - 1)}
                aria-label="Previous month"
                className="min-h-[40px] min-w-[40px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-display text-base sm:text-lg font-bold uppercase text-[var(--ink)]">
                {journalCalendar.title}
              </span>
              <button
                type="button"
                onClick={() => setCalOffset((o) => Math.min(0, o + 1))}
                disabled={calOffset >= 0}
                aria-label="Next month"
                className="min-h-[40px] min-w-[40px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] flex items-center justify-center disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center font-mono-num text-[11px] font-bold text-[var(--muted)] mb-1.5">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {Array.from({ length: journalCalendar.firstDow }).map((_, i) => (
                <div key={`jb_${i}`} />
              ))}
              {journalCalendar.cells.map((c) => {
                const isSel = c.ds === calSelectedDay;
                return (
                  <button
                    key={c.ds}
                    type="button"
                    onClick={() => setCalSelectedDay(c.ds)}
                    className={`aspect-square border border-[var(--border-strong)] flex flex-col items-center justify-center font-mono-num text-xs transition-colors ${
                      isSel
                        ? 'bg-[var(--accent)] text-[var(--on-accent)] font-bold'
                        : c.count > 0
                        ? 'bg-[var(--good-soft)] text-[var(--ink)] font-bold'
                        : 'bg-[var(--surface-2)] text-[var(--muted)] hover:bg-[var(--surface-3)]'
                    }`}
                  >
                    <span>{c.day}</span>
                    {c.count > 0 && (
                      <span className="text-[9px] leading-none mt-0.5">{c.count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 brutal-panel p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                {niceDate(calSelectedDay)}
              </h2>
              <button
                type="button"
                onClick={() => onOpenEditor(null, calSelectedDay)}
                className="brutal-btn-dark px-3.5 py-2 min-h-[40px] text-xs font-bold whitespace-nowrap"
              >
                + Add for this day
              </button>
            </div>
            {journalCalendar.selectedEntries.length === 0 ? (
              <p className="text-sm text-[var(--muted)] py-6 text-center">
                No journal entries on {niceDate(calSelectedDay)}.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {journalCalendar.selectedEntries.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onSelectReadingId(e.id)}
                    className="w-full text-left py-3 first:pt-1 last:pb-1 hover:opacity-80"
                  >
                    <div className="text-sm font-bold text-[var(--ink)] break-words">
                      {e.title || 'Untitled reflection'}
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-1 line-clamp-2 break-words">{e.body}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PHOTOS SUB-VIEW */}
      {subTab === 'photos' && (
        <div className="brutal-panel p-4 sm:p-5">
          {allPhotos.length === 0 ? (
            <div className="py-10 text-center">
              <ImageIcon className="w-8 h-8 text-[var(--muted)] mx-auto mb-2" />
              <p className="text-sm text-[var(--muted)]">
                Photos attached to your journal entries appear here as a visual gallery.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3">
              {allPhotos.map((item, idx) => (
                <button
                  key={`${item.entry.id}_${idx}`}
                  type="button"
                  onClick={() => onSelectReadingId(item.entry.id)}
                  className="group relative aspect-square overflow-hidden border-2 border-[var(--border-strong)] bg-[var(--surface-2)]"
                >
                  <img
                    src={item.url}
                    alt={item.entry.title || item.entry.date}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-black/80 p-2 text-left">
                    <div className="text-[11px] font-bold text-white truncate">
                      {item.entry.title || 'Untitled reflection'}
                    </div>
                    <div className="font-mono-num text-[10px] text-white/75 truncate">
                      {niceDate(item.entry.date)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MOOD SUB-VIEW */}
      {subTab === 'mood' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Today Check-in & Mood Calendar */}
          <div className="lg:col-span-5 space-y-5">
            <div className="brutal-panel p-4 sm:p-5">
              <div className="brutal-label">Today&apos;s mood</div>
              <p className="font-mono-num text-xs text-[var(--muted)] mt-2 mb-3">
                {typeof state.mood[t] === 'number' && MOODS[state.mood[t]]
                  ? `Logged: ${MOODS[state.mood[t]].emoji} ${MOODS[state.mood[t]].label}`
                  : 'Select how you feel right now'}
              </p>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {MOODS.map((m, idx) => {
                  const sel = state.mood[t] === idx;
                  return (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => onSetMood(t, idx)}
                      className={`flex flex-col items-center justify-center py-2.5 min-h-[54px] border-2 transition-all ${
                        sel
                          ? 'border-[var(--border-strong)] bg-[var(--accent)] text-[var(--on-accent)]'
                          : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)]'
                      }`}
                    >
                      <span className="text-xl leading-none">{m.emoji}</span>
                      <span className="font-mono-num text-[10px] font-bold mt-1.5">
                        {m.label.slice(0, 5)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 pt-4 border-t-2 border-[var(--border-strong)]">
                <div className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-2">
                  What shaped today?
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {MOOD_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setMoodRemark(r);
                        onSetMoodNote(t, r);
                      }}
                      className={`px-2.5 py-1.5 border border-[var(--border-strong)] text-xs font-semibold ${
                        moodRemark === r
                          ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                          : 'bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 min-w-0">
                  <input
                    type="text"
                    value={moodRemark}
                    onChange={(e) => setMoodRemark(e.target.value)}
                    placeholder="Add a brief context note..."
                    className="min-w-0 flex-1 px-3 py-2 min-h-[40px] bg-[var(--surface-2)] text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => onSetMoodNote(t, moodRemark)}
                    className="brutal-btn-dark px-3.5 py-2 min-h-[40px] text-xs font-bold shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            {/* Mood Calendar */}
            <div className="brutal-panel p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <button
                  type="button"
                  onClick={() => setMoodCalOffset((o) => o - 1)}
                  aria-label="Previous month"
                  className="min-h-[38px] min-w-[38px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] flex items-center justify-center"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-display text-sm sm:text-base font-bold uppercase text-[var(--ink)]">
                  {moodCalendar.title}
                </span>
                <button
                  type="button"
                  onClick={() => setMoodCalOffset((o) => Math.min(0, o + 1))}
                  disabled={moodCalOffset >= 0}
                  aria-label="Next month"
                  className="min-h-[38px] min-w-[38px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] flex items-center justify-center disabled:opacity-30"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {Array.from({ length: moodCalendar.firstDow }).map((_, i) => (
                  <div key={`mb_${i}`} />
                ))}
                {moodCalendar.cells.map((c) => {
                  const mObj = c.mi >= 0 ? MOODS[c.mi] : null;
                  return (
                    <div
                      key={c.ds}
                      title={`${c.ds}${mObj ? `: ${mObj.label}` : ''}`}
                      className="aspect-square border border-[var(--border-strong)] flex items-center justify-center text-sm bg-[var(--surface-2)]"
                      style={mObj ? { backgroundColor: `${mObj.color}2a` } : undefined}
                    >
                      {mObj ? (
                        mObj.emoji
                      ) : (
                        <span className="text-[11px] font-mono-num text-[var(--muted)]">{c.day}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mood Analytics */}
          <div className="lg:col-span-7 brutal-panel p-4 sm:p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
                  Mood trends
                </h2>
                <p className="font-mono-num text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                  {moodStats.logged} logged days ·{' '}
                  {moodStats.avgMood
                    ? `Avg ${moodStats.avgMood.emoji} ${moodStats.avgMood.label} (${moodStats.avg.toFixed(1)}/7)`
                    : 'No logs in range'}
                </p>
              </div>
              <div className="inline-flex self-start border-2 border-[var(--border-strong)] bg-[var(--surface-2)] shrink-0">
                {([7, 30, 90] as const).map((d, idx) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMoodRangeDays(d)}
                    className={`px-3 py-1.5 font-mono-num text-xs font-bold tabular-nums ${
                      idx > 0 ? 'border-l-2 border-[var(--border-strong)]' : ''
                    } ${
                      moodRangeDays === d
                        ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                        : 'text-[var(--ink)]'
                    }`}
                  >
                    {d}D
                  </button>
                ))}
              </div>
            </div>

            {/* SVG Mood Line */}
            {moodStats.points.length >= 2 ? (
              <div className="border-2 border-[var(--border-strong)] bg-[var(--surface-2)] p-3 sm:p-4">
                <svg viewBox="0 0 500 130" className="w-full h-32 sm:h-36 overflow-visible">
                  {[2, 4, 6].map((yVal) => {
                    const y = 115 - ((yVal - 1) / 6) * 95;
                    return (
                      <line
                        key={yVal}
                        x1="0"
                        x2="500"
                        y1={y}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray="4 4"
                      />
                    );
                  })}
                  <polyline
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={moodStats.points
                      .map((p, idx) => {
                        const x =
                          moodStats.points.length === 1
                            ? 250
                            : (idx / (moodStats.points.length - 1)) * 480 + 10;
                        const y = 115 - ((p.score - 1) / 6) * 95;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                  {moodStats.points.map((p, idx) => {
                    const x =
                      moodStats.points.length === 1
                        ? 250
                        : (idx / (moodStats.points.length - 1)) * 480 + 10;
                    const y = 115 - ((p.score - 1) / 6) * 95;
                    return (
                      <circle key={p.ds} cx={x} cy={y} r="4" fill={p.color}>
                        <title>{`${p.ds}: ${p.label} (${p.score}/7)`}</title>
                      </circle>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)] py-6 text-center bg-[var(--surface-2)] border-2 border-[var(--border-strong)]">
                Log at least 2 mood check-ins to display a mood trend chart.
              </p>
            )}

            {/* Distribution bars */}
            <div className="space-y-2.5">
              <div className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)]">
                Distribution
              </div>
              {MOODS.map((m, idx) => {
                const count = moodStats.counts[idx];
                const pct = moodStats.logged ? Math.round((count / moodStats.logged) * 100) : 0;
                return (
                  <div key={m.label} className="flex items-center gap-2 sm:gap-3 text-xs">
                    <span className="w-6 shrink-0 text-center text-base">{m.emoji}</span>
                    <span className="w-16 sm:w-20 shrink-0 font-semibold text-[var(--ink)] truncate">
                      {m.label}
                    </span>
                    <div className="flex-1 min-w-0 h-3 border border-[var(--border-strong)] bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: m.color }}
                      />
                    </div>
                    <span className="w-14 shrink-0 text-right font-mono-num text-[var(--muted)] whitespace-nowrap">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Reader Modal */}
      <Modal
        open={Boolean(readingEntry)}
        onClose={() => onSelectReadingId(null)}
        title={readingEntry?.title || 'Journal entry'}
        subtitle={readingEntry ? `${niceDate(readingEntry.date)} · ${readingEntry.time}` : ''}
        maxWidthClass="sm:max-w-2xl"
      >
        {readingEntry && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-xs text-[var(--muted)]">
              {notebookMap[readingEntry.notebookId] && (
                <span className="font-bold uppercase" style={{ color: notebookMap[readingEntry.notebookId].color }}>
                  {notebookMap[readingEntry.notebookId].name}
                </span>
              )}
              {typeof readingEntry.mood === 'number' && MOODS[readingEntry.mood] && (
                <span>
                  {MOODS[readingEntry.mood].emoji} {MOODS[readingEntry.mood].label}
                </span>
              )}
              {readingEntry.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {readingEntry.location}
                </span>
              )}
              {readingEntry.tags.length > 0 && (
                <span>{readingEntry.tags.map((tg) => `#${tg}`).join(' ')}</span>
              )}
            </div>

            <div className="font-serif-editorial text-base text-[var(--ink)] leading-relaxed whitespace-pre-wrap break-words">
              {readingEntry.body}
            </div>

            {readingEntry.photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
                {readingEntry.photos.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightboxUrl(url)}
                    className="aspect-square overflow-hidden border-2 border-[var(--border-strong)]"
                  >
                    <img src={url} alt={`Attachment ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="pt-4 border-t-2 border-[var(--border-strong)] flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = readingEntry.id;
                  onSelectReadingId(null);
                  onOpenEditor(id);
                }}
                className="brutal-btn inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] text-xs font-bold"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(readingEntry.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] border-2 border-[var(--border-strong)] text-xs font-bold bg-[var(--danger-soft)] text-[var(--danger)] ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Journal Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={onCloseEditor}
        title={editingEntryId ? 'Edit journal entry' : 'New journal entry'}
        maxWidthClass="sm:max-w-2xl"
      >
        <form onSubmit={handleSaveJournal} className="space-y-4">
          {!editingEntryId && (
            <div className="flex flex-wrap gap-1.5">
              {JOURNAL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() =>
                    setEdForm((f) => ({
                      ...f,
                      title: tpl.title,
                      body: tpl.body,
                      tagsInput: tpl.tags.map((tg) => `#${tg}`).join(' '),
                    }))
                  }
                  className="px-3 py-1.5 border border-[var(--border-strong)] text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--ink)]"
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="date"
              value={edForm.date}
              onChange={(e) => setEdForm((f) => ({ ...f, date: e.target.value }))}
              aria-label="Entry date"
              className="w-full min-w-0 px-3 py-2.5 bg-[var(--surface-2)] text-xs text-[var(--ink)]"
            />
            <input
              type="time"
              value={edForm.time}
              onChange={(e) => setEdForm((f) => ({ ...f, time: e.target.value }))}
              aria-label="Entry time"
              className="w-full min-w-0 px-3 py-2.5 bg-[var(--surface-2)] text-xs text-[var(--ink)]"
            />
            <select
              value={edForm.notebookId}
              onChange={(e) => setEdForm((f) => ({ ...f, notebookId: e.target.value }))}
              aria-label="Notebook"
              className="w-full min-w-0 px-3 py-2.5 bg-[var(--surface-2)] text-xs text-[var(--ink)]"
            >
              {state.jrBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            maxLength={120}
            value={edForm.title}
            onChange={(e) => setEdForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Entry title..."
            className="w-full min-w-0 px-4 py-3 bg-[var(--surface-2)] font-serif-editorial text-lg font-semibold text-[var(--ink)]"
          />

          <textarea
            rows={6}
            value={edForm.body}
            onChange={(e) => setEdForm((f) => ({ ...f, body: e.target.value }))}
            placeholder="Write freely about your day..."
            className="w-full min-w-0 px-4 py-3 bg-[var(--surface-2)] font-serif-editorial text-base text-[var(--ink)] leading-relaxed resize-y"
          />

          {/* Mood Row inside Editor */}
          <div>
            <div className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5">
              Mood
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {MOODS.map((m, idx) => (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => setEdForm((f) => ({ ...f, mood: f.mood === idx ? null : idx }))}
                  className={`py-2 min-h-[44px] flex flex-col items-center justify-center border-2 transition-colors ${
                    edForm.mood === idx
                      ? 'border-[var(--border-strong)] bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--ink)]'
                  }`}
                >
                  <span className="text-lg leading-none">{m.emoji}</span>
                  <span className="font-mono-num text-[9px] font-bold mt-1 sm:hidden">
                    {m.label.slice(0, 4)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="relative min-w-0">
              <Tag className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={edForm.tagsInput}
                onChange={(e) => setEdForm((f) => ({ ...f, tagsInput: e.target.value }))}
                placeholder="#gratitude #focus"
                className="w-full min-w-0 pl-9 pr-3 py-2.5 bg-[var(--surface-2)] text-xs text-[var(--ink)]"
              />
            </div>
            <div className="relative min-w-0">
              <MapPin className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={edForm.location}
                onChange={(e) => setEdForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="Location (optional)"
                className="w-full min-w-0 pl-9 pr-3 py-2.5 bg-[var(--surface-2)] text-xs text-[var(--ink)]"
              />
            </div>
          </div>

          {/* Photo Attachments */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)]">
                Photos ({edForm.photos.length}/6)
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-bold uppercase text-[var(--ink)] cursor-pointer">
                <Camera className="w-3.5 h-3.5" /> Add photo
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
            {edForm.photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {edForm.photos.map((url, idx) => (
                  <div key={idx} className="relative w-20 h-20 overflow-hidden border-2 border-[var(--border-strong)]">
                    <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setEdForm((f) => ({ ...f, photos: f.photos.filter((_, i) => i !== idx) }))
                      }
                      aria-label="Remove photo"
                      className="absolute top-1 right-1 w-5 h-5 bg-black text-white text-xs flex items-center justify-center"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setEdForm((f) => ({ ...f, favorite: !f.favorite }))}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] border-2 border-[var(--border-strong)] text-xs font-bold uppercase ${
                edForm.favorite
                  ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                  : 'bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${edForm.favorite ? 'fill-current' : ''}`} />
              Favorite
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onCloseEditor}
                className="brutal-btn px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="brutal-btn-dark px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold"
              >
                Save entry
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* New Notebook Modal */}
      <Modal
        open={nbModalOpen}
        onClose={() => setNbModalOpen(false)}
        title="New notebook"
        maxWidthClass="sm:max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!nbName.trim()) return;
            onCreateNotebook({
              id: `nb_${Date.now().toString(36)}`,
              name: nbName.trim().slice(0, 28),
              color: nbColor,
            });
            setNbName('');
            setNbModalOpen(false);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            required
            maxLength={28}
            value={nbName}
            onChange={(e) => setNbName(e.target.value)}
            placeholder="e.g. Travel, Dreams, Ideas"
            className="w-full px-3.5 py-2.5 bg-[var(--surface-2)] text-sm text-[var(--ink)]"
          />
          <div className="flex flex-wrap gap-2.5">
            {HABIT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNbColor(c)}
                className={`w-7 h-7 border-2 border-[var(--border-strong)] ${
                  nbColor === c ? 'ring-2 ring-offset-2 ring-[var(--ink)]' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNbModalOpen(false)}
              className="brutal-btn px-4 py-2 min-h-[40px] text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="brutal-btn-dark px-4 py-2 min-h-[40px] text-xs font-bold"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>

      {/* Lightbox Modal */}
      <Modal
        open={Boolean(lightboxUrl)}
        onClose={() => setLightboxUrl(null)}
        title="Journal photo"
        maxWidthClass="sm:max-w-3xl"
      >
        {lightboxUrl && (
          <img
            src={lightboxUrl}
            alt="Journal attachment"
            className="w-full max-h-[72dvh] object-contain border-2 border-[var(--border-strong)]"
          />
        )}
      </Modal>

      <JournalExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        entries={state.jr}
        notebooks={state.jrBooks}
        defaultNotebookId={notebookFilter}
        onToast={onToast}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteId)}
        title="Move journal entry to Recently Deleted?"
        description="Deleted entries remain recoverable for 30 days in Settings."
        confirmLabel="Delete entry"
        danger
        onConfirm={() => {
          if (confirmDeleteId) {
            onDeleteEntry(confirmDeleteId);
            setConfirmDeleteId(null);
            onSelectReadingId(null);
          }
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
};
