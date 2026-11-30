import { createEmptyState, DEFAULT_EXERCISES, DEFAULT_NOTEBOOKS, DEFAULT_SETTINGS, LEGACY_STORAGE_KEY, STORAGE_KEY } from './constants';
import type { AppState, Habit, JournalEntry } from './types';
import { grantMonthlyFreezesIfNeeded } from './utils/habits';

function normalizeState(raw: Partial<AppState> | null | undefined): AppState {
  const base = createEmptyState();
  if (!raw || typeof raw !== 'object') return base;

  const habits: Habit[] = Array.isArray(raw.habits)
    ? raw.habits
        .filter((h) => h && typeof h === 'object' && h.type !== ('money' as unknown))
        .map((h) => ({
          id: h.id || `hb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: String(h.name || 'Habit'),
          emoji: String(h.emoji || '⭐'),
          color: String(h.color || '#F59E0B'),
          cat: (['Health', 'Fitness', 'Study', 'Mind', 'Other'].includes(h.cat) ? h.cat : 'Other'),
          notes: String(h.notes || ''),
          quote: String(h.quote || ''),
          type: (['check', 'count', 'time', 'neg'].includes(h.type) ? h.type : 'check'),
          target: Math.max(1, Number(h.target) || 1),
          unit: String(h.unit || ''),
          sched: {
            kind: h.sched?.kind || 'daily',
            dows: Array.isArray(h.sched?.dows) && h.sched.dows.length ? h.sched.dows : [1, 2, 3, 4, 5],
            x: Math.max(2, Number(h.sched?.x) || 2),
            quota: Math.max(1, Number(h.sched?.quota) || 3),
          },
          section: h.section || 'any',
          remTimes: Array.isArray(h.remTimes) ? h.remTimes : [],
          created: String(h.created || base.set.lastFreezeGrantMonth + '-01'),
          start: String(h.start || h.created || base.set.lastFreezeGrantMonth + '-01'),
          end: String(h.end || ''),
          done: h.done && typeof h.done === 'object' ? h.done : {},
          frozen: h.frozen && typeof h.frozen === 'object' ? h.frozen : {},
          dnotes: h.dnotes && typeof h.dnotes === 'object' ? h.dnotes : {},
          fz: typeof h.fz === 'number' ? Math.max(0, Math.min(3, h.fz)) : 1,
          arch: Boolean(h.arch),
          archAt: String(h.archAt || ''),
        }))
    : [];

  const jr: JournalEntry[] = Array.isArray(raw.jr)
    ? raw.jr.map((e) => ({
        id: e.id || `jr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: String(e.date || ''),
        time: String(e.time || '20:00'),
        title: String(e.title || ''),
        body: String(e.body || (e as unknown as { content?: string }).content || '').replace(/<[^>]+>/g, ' ').trim(),
        notebookId: String(e.notebookId || 'nb_daily'),
        mood: typeof e.mood === 'number' ? e.mood : null,
        tags: Array.isArray(e.tags) ? e.tags : [],
        location: String(e.location || ''),
        favorite: Boolean(e.favorite),
        photos: Array.isArray(e.photos) ? e.photos : [],
        createdAt: Number(e.createdAt) || Date.now(),
        updatedAt: Number(e.updatedAt) || Date.now(),
      }))
    : [];

  const trashCutoff = Date.now() - 30 * 86400000;
  const trash = Array.isArray(raw.trash)
    ? raw.trash.filter((t) => (t.kind === 'habit' || t.kind === 'journal') && t.deletedAt >= trashCutoff)
    : [];

  const rawSet = raw.set || {};
  const needsVariationUpgrade = !(rawSet as { variation3Applied?: boolean }).variation3Applied;
  const mergedSet = {
    ...DEFAULT_SETTINGS,
    ...rawSet,
    ...(needsVariationUpgrade
      ? { theme: 'light' as const, palette: 'mono' as const, font: 'oswald' as const, variation3Applied: true }
      : {}),
    hiit: {
      ...DEFAULT_SETTINGS.hiit,
      ...(raw.set?.hiit || {}),
    },
  };

  const granted = grantMonthlyFreezesIfNeeded(habits, mergedSet);

  return {
    habits: granted.habits,
    timers: raw.timers && typeof raw.timers === 'object' ? raw.timers : {},
    mood: raw.mood && typeof raw.mood === 'object' ? raw.mood : {},
    moodNotes: raw.moodNotes && typeof raw.moodNotes === 'object' ? raw.moodNotes : {},
    jr,
    jrBooks: Array.isArray(raw.jrBooks) && raw.jrBooks.length ? raw.jrBooks : [...DEFAULT_NOTEBOOKS],
    jrDraft: raw.jrDraft || null,
    exs: Array.isArray(raw.exs) && raw.exs.length ? raw.exs : [...DEFAULT_EXERCISES],
    wlog: Array.isArray(raw.wlog) ? raw.wlog : [],
    trash,
    set: granted.set,
    mtime: Number(raw.mtime) || Date.now(),
  };
}

export function loadAppState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return normalizeState(parsed);
  } catch {
    return createEmptyState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, mtime: Date.now() }));
  } catch {
    // Handle storage quota silently
  }
}

export function exportFullBackupJson(state: AppState): string {
  return JSON.stringify(
    {
      app: 'Momentum',
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2
  );
}

export function parseFullBackupJson(jsonText: string): AppState {
  const parsed = JSON.parse(jsonText) as { state?: Partial<AppState> } | Partial<AppState>;
  const candidate = 'state' in parsed && parsed.state ? parsed.state : (parsed as Partial<AppState>);
  return normalizeState(candidate);
}

export function parseJournalImportJson(jsonText: string): JournalEntry[] {
  const parsed = JSON.parse(jsonText) as
    | JournalEntry[]
    | { state?: { jr?: unknown[] }; jr?: unknown[]; entries?: unknown[] };

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.state?.jr)
    ? parsed.state.jr
    : Array.isArray(parsed?.jr)
    ? parsed.jr
    : Array.isArray(parsed?.entries)
    ? parsed.entries
    : null;

  if (!rawList) {
    throw new Error('No journal entries found in file');
  }

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((e, idx) => ({
      id: typeof e.id === 'string' && e.id ? e.id : `jr_imp_${Date.now().toString(36)}_${idx}`,
      date: typeof e.date === 'string' && e.date ? e.date : new Date().toISOString().slice(0, 10),
      time: typeof e.time === 'string' && e.time ? e.time : '20:00',
      title: String(e.title || ''),
      body: String(e.body || e.content || '').replace(/<[^>]+>/g, ' ').trim(),
      notebookId: typeof e.notebookId === 'string' && e.notebookId ? e.notebookId : 'nb_daily',
      mood: typeof e.mood === 'number' ? e.mood : null,
      tags: Array.isArray(e.tags) ? e.tags.map((t) => String(t)) : [],
      location: String(e.location || ''),
      favorite: Boolean(e.favorite),
      photos: Array.isArray(e.photos) ? e.photos.filter((p): p is string => typeof p === 'string') : [],
      createdAt: Number(e.createdAt) || Date.now(),
      updatedAt: Number(e.updatedAt) || Date.now(),
    }));
}

export function exportJournalMarkdown(entries: JournalEntry[]): string {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return sorted
    .map((e) => {
      const tagsLine = e.tags.length ? `\nTags: ${e.tags.map((t) => `#${t}`).join(' ')}` : '';
      const locLine = e.location ? `\nLocation: ${e.location}` : '';
      return `# ${e.title || 'Untitled'}\nDate: ${e.date} ${e.time}${locLine}${tagsLine}\n\n${e.body}\n\n---`;
    })
    .join('\n\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
