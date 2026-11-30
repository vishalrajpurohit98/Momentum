import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Download,
  FileSpreadsheet,
  FileText,
  Palette,
  Plane,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { PALETTE_OPTIONS } from '../constants';
import {
  downloadTextFile,
  exportFullBackupJson,
  parseFullBackupJson,
  parseJournalImportJson,
} from '../storage';
import type {
  AppSettings,
  AppState,
  DensityMode,
  FontChoice,
  JournalEntry,
  ThemeMode,
} from '../types';
import { niceDate, pad2, todayStr } from '../utils/date';
import { exportHabitsExcel, exportWorkoutsExcel } from '../utils/excel';
import { exportMonthlyReportPdf } from '../utils/pdf';
import { JournalExportModal, RangeExcelExportModal } from './ExportModals';
import { ConfirmModal, Modal } from './ui/Modal';

interface SettingsViewProps {
  state: AppState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestoreArchivedHabit: (habitId: string) => void;
  onRestoreTrashItem: (trashId: string) => void;
  onPermanentDeleteTrash: (trashId: string) => void;
  onImportState: (next: AppState) => void;
  onResetAllData: () => void;
  onLoadStarterDemo: () => void;
  onImportJournalEntries: (entries: JournalEntry[]) => void;
  onToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onUpdateSettings,
  onRestoreArchivedHabit,
  onRestoreTrashItem,
  onPermanentDeleteTrash,
  onImportState,
  onResetAllData,
  onLoadStarterDemo,
  onImportJournalEntries,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jrImportRef = useRef<HTMLInputElement>(null);

  const now = new Date();
  const today = todayStr();
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfMonth, setPdfMonth] = useState(`${now.getFullYear()}-${pad2(now.getMonth() + 1)}`);
  const [jrExportOpen, setJrExportOpen] = useState(false);
  const [habitsXlsxOpen, setHabitsXlsxOpen] = useState(false);
  const [workoutsXlsxOpen, setWorkoutsXlsxOpen] = useState(false);

  const earliestHabitDate = useMemo(() => {
    const dates = state.habits.map((h) => h.start || h.created).filter(Boolean);
    return dates.length ? dates.reduce((min, d) => (d < min ? d : min), dates[0]) : today;
  }, [state.habits, today]);

  const earliestWorkoutDate = useMemo(() => {
    const dates = state.wlog.map((w) => w.d).filter(Boolean);
    return dates.length ? dates.reduce((min, d) => (d < min ? d : min), dates[0]) : today;
  }, [state.wlog, today]);

  // Modals
  const [archModalOpen, setArchModalOpen] = useState(false);
  const [trashModalOpen, setTrashModalOpen] = useState(false);

  // Confirmations
  const [pendingImport, setPendingImport] = useState<AppState | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);

  const archivedHabits = state.habits.filter((h) => h.arch);

  const handleExportBackup = () => {
    const json = exportFullBackupJson(state);
    downloadTextFile(`momentum-backup-${todayStr()}.json`, json, 'application/json');
    onToast('Backup JSON downloaded.');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseFullBackupJson(String(reader.result || ''));
        setPendingImport(parsed);
      } catch {
        onToast('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleJournalImportChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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
  };

  const handleGenerateMonthlyPdf = (e: React.FormEvent) => {
    e.preventDefault();
    const [yyStr, mmStr] = pdfMonth.split('-');
    const year = Number(yyStr) || now.getFullYear();
    const monthIdx = Math.max(0, Math.min(11, (Number(mmStr) || now.getMonth() + 1) - 1));
    exportMonthlyReportPdf(state, year, monthIdx);
    setPdfModalOpen(false);
    onToast('Monthly report PDF downloaded.');
  };

  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      <div className="pb-4 border-b-[3px] border-[var(--border-strong)]">
        <div className="brutal-label">06 · Preferences &amp; Data</div>
        <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight leading-none text-[var(--ink)] mt-2.5">
          Settings
        </h1>
        <p className="font-mono-num text-xs text-[var(--muted)] mt-2">
          Appearance, focus preferences, PDF reports, and backups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Profile & Vacation Mode */}
        <div className="brutal-panel p-4 sm:p-5 space-y-5">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
              Profile &amp; Vacation Mode
            </h2>
          </div>

          <div>
            <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5">
              Display name (shown in Today greeting)
            </label>
            <input
              type="text"
              value={state.set.uname}
              onChange={(e) => onUpdateSettings({ uname: e.target.value })}
              placeholder="Your name"
              className="w-full px-3.5 py-2.5 min-h-[42px] bg-[var(--surface-2)] text-sm text-[var(--ink)]"
            />
          </div>

          <div className="pt-4 border-t-2 border-[var(--border-strong)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plane className="w-4 h-4 text-[var(--info)]" />
                <span className="text-sm font-bold uppercase text-[var(--ink)]">Vacation pause</span>
              </div>
              {(state.set.vacFrom || state.set.vacUntil) && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ vacFrom: '', vacUntil: '' })}
                  className="font-mono-num text-xs font-bold uppercase text-[var(--accent)] hover:underline"
                >
                  Clear dates
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--muted)]">
              Dates inside your vacation window preserve active habit streaks without requiring check-ins.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
                  From
                </label>
                <input
                  type="date"
                  value={state.set.vacFrom}
                  onChange={(e) => onUpdateSettings({ vacFrom: e.target.value })}
                  className="w-full min-w-0 px-3 py-2 bg-[var(--surface-2)] text-sm text-[var(--ink)] font-mono-num"
                />
              </div>
              <div>
                <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1">
                  Until
                </label>
                <input
                  type="date"
                  value={state.set.vacUntil}
                  onChange={(e) => onUpdateSettings({ vacUntil: e.target.value })}
                  className="w-full min-w-0 px-3 py-2 bg-[var(--surface-2)] text-sm text-[var(--ink)] font-mono-num"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Appearance */}
        <div className="brutal-panel p-4 sm:p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">Appearance</h2>
          </div>

          <div>
            <p className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-2">Theme</p>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'dark', label: 'Dark' },
                  { id: 'amoled', label: 'AMOLED' },
                  { id: 'light', label: 'Light' },
                  { id: 'auto', label: 'Auto' },
                ] as { id: ThemeMode; label: string }[]
              ).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: th.id })}
                  className={`py-2 min-h-[40px] text-xs font-bold uppercase border-2 border-[var(--border-strong)] transition-colors ${
                    state.set.theme === th.id
                      ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)]'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-2">
              Accent palette
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {PALETTE_OPTIONS.map((p) => {
                const active = state.set.palette === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onUpdateSettings({ palette: p.id })}
                    className={`flex flex-col items-center gap-1.5 py-2.5 px-2 border-2 transition-colors ${
                      active
                        ? 'border-[var(--border-strong)] bg-[var(--accent)] text-[var(--on-accent)]'
                        : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)]'
                    }`}
                  >
                    <span
                      className="w-5 h-5 border border-[var(--border-strong)]"
                      style={{ backgroundColor: p.swatch }}
                    />
                    <span className="text-[11px] font-bold">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5">
                Display font
              </label>
              <select
                value={state.set.font}
                onChange={(e) => onUpdateSettings({ font: e.target.value as FontChoice })}
                className="w-full px-3 py-2.5 min-h-[42px] bg-[var(--surface-2)] text-sm text-[var(--ink)]"
              >
                <option value="oswald">Oswald (Brutalist)</option>
                <option value="outfit">Outfit (Clean)</option>
                <option value="bricolage">Bricolage Grotesque</option>
                <option value="fraunces">Fraunces (Editorial)</option>
                <option value="jakarta">Plus Jakarta Sans</option>
              </select>
            </div>
            <div>
              <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5">
                Layout density
              </label>
              <select
                value={state.set.density}
                onChange={(e) => onUpdateSettings({ density: e.target.value as DensityMode })}
                className="w-full px-3 py-2.5 min-h-[42px] bg-[var(--surface-2)] text-sm text-[var(--ink)]"
              >
                <option value="compact">Compact</option>
                <option value="default">Default</option>
                <option value="spacious">Spacious</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ paperGrain: !state.set.paperGrain })}
              className={`px-3.5 py-2 min-h-[40px] text-xs font-bold uppercase border-2 border-[var(--border-strong)] transition-colors ${
                state.set.paperGrain
                  ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                  : 'bg-[var(--surface-2)] text-[var(--ink)]'
              }`}
            >
              Paper grain: {state.set.paperGrain ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ greyscale: !state.set.greyscale })}
              className={`px-3.5 py-2 min-h-[40px] text-xs font-bold uppercase border-2 border-[var(--border-strong)] transition-colors ${
                state.set.greyscale
                  ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                  : 'bg-[var(--surface-2)] text-[var(--ink)]'
              }`}
            >
              Greyscale focus: {state.set.greyscale ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Archive & Recovery */}
        <div className="brutal-panel p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
              Archive &amp; Recovery
            </h2>
          </div>

          <p className="text-xs text-[var(--muted)] leading-relaxed">
            Restore archived habits with their full streak history, or recover items deleted within the last 30 days.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setArchModalOpen(true)}
              className="flex items-center justify-between border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-4 py-3 min-h-[48px] transition-colors text-left"
            >
              <span className="flex items-center gap-2.5 text-sm font-bold text-[var(--ink)]">
                <Archive className="w-4 h-4 text-[var(--muted)]" />
                <span>Archived habits</span>
              </span>
              <span className="font-mono-num text-xs font-bold text-[var(--muted)]">
                {archivedHabits.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTrashModalOpen(true)}
              className="flex items-center justify-between border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-4 py-3 min-h-[48px] transition-colors text-left"
            >
              <span className="flex items-center gap-2.5 text-sm font-bold text-[var(--ink)]">
                <Trash2 className="w-4 h-4 text-[var(--muted)]" />
                <span>Recently deleted</span>
              </span>
              <span className="font-mono-num text-xs font-bold text-[var(--muted)]">
                {state.trash.length}
              </span>
            </button>
          </div>
        </div>

        {/* Data, PDF Export & Import */}
        <div className="brutal-panel p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-lg font-bold uppercase text-[var(--ink)]">
              Export (Excel / PDF / JSON) &amp; Import
            </h2>
          </div>

          <p className="text-xs text-[var(--muted)] leading-relaxed">
            Export Habits &amp; Workouts to Excel (.xlsx), select notebooks and date ranges for Journal PDF/Markdown, or import saved JSON backups.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={jrImportRef}
            type="file"
            accept="application/json,.json"
            onChange={handleJournalImportChange}
            className="hidden"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              className="brutal-btn-dark inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold"
            >
              <FileText className="w-4 h-4" />
              <span>Monthly report (PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => setJrExportOpen(true)}
              disabled={state.jr.length === 0}
              className="brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold disabled:opacity-40"
            >
              <BookOpen className="w-4 h-4" />
              <span>Export journal (PDF / MD)</span>
            </button>

            <button
              type="button"
              onClick={() => setHabitsXlsxOpen(true)}
              disabled={state.habits.length === 0}
              className="brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold disabled:opacity-40"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export habits (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => setWorkoutsXlsxOpen(true)}
              className="brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export workouts (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleExportBackup}
              className="brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold"
            >
              <Download className="w-4 h-4" />
              <span>Export backup (.json)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold"
            >
              <Upload className="w-4 h-4" />
              <span>Import backup (.json)</span>
            </button>

            <button
              type="button"
              onClick={() => jrImportRef.current?.click()}
              className="sm:col-span-2 brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold"
            >
              <Upload className="w-4 h-4" />
              <span>Import journal entries (.json with photos)</span>
            </button>

            <button
              type="button"
              onClick={() => setDemoConfirmOpen(true)}
              className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] border-2 border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-bold uppercase text-[var(--ink)] transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[var(--violet)]" />
              <span>Load starter sample data</span>
            </button>
          </div>

          <div className="pt-3 border-t-2 border-[var(--border-strong)] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--muted)]">
              Clear all habits, journal, and workout data
            </span>
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="px-3.5 py-2 min-h-[40px] border-2 border-[var(--border-strong)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-bold uppercase hover:opacity-90"
            >
              Reset all data
            </button>
          </div>
        </div>
      </div>

      {/* Monthly PDF Picker Modal */}
      <Modal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        title="Monthly Report (PDF)"
        subtitle="Includes habits, mood breakdown, workouts, and journal entries for the chosen month."
        maxWidthClass="sm:max-w-sm"
      >
        <form onSubmit={handleGenerateMonthlyPdf} className="space-y-4">
          <div>
            <label className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5">
              Select month
            </label>
            <input
              type="month"
              required
              value={pdfMonth}
              onChange={(e) => setPdfMonth(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[var(--surface-2)] font-mono-num text-sm text-[var(--ink)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPdfModalOpen(false)}
              className="brutal-btn px-4 py-2 min-h-[42px] text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="brutal-btn-dark px-5 py-2 min-h-[42px] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
          </div>
        </form>
      </Modal>

      {/* Archived Habits Modal */}
      <Modal
        open={archModalOpen}
        onClose={() => setArchModalOpen(false)}
        title="Archived Habits"
        subtitle="Restore any archived habit with its full streak history intact."
      >
        {archivedHabits.length === 0 ? (
          <p className="text-sm text-[var(--muted)] py-6 text-center">No archived habits.</p>
        ) : (
          <div className="space-y-2.5">
            {archivedHabits.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-3 border-2 border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-lg">{h.emoji}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--ink)] truncate">{h.name}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {h.cat} {h.archAt ? `· Archived ${niceDate(h.archAt)}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreArchivedHabit(h.id);
                    onToast(`${h.name} restored.`);
                  }}
                  className="brutal-btn-dark inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-bold shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Recently Deleted Trash Modal */}
      <Modal
        open={trashModalOpen}
        onClose={() => setTrashModalOpen(false)}
        title="Recently Deleted (30 Days)"
        subtitle="Items deleted from Habits or Journal remain recoverable for 30 days."
      >
        {state.trash.length === 0 ? (
          <p className="text-sm text-[var(--muted)] py-6 text-center">Trash is empty.</p>
        ) : (
          <div className="space-y-2.5">
            {state.trash.map((item) => {
              const daysLeft = Math.max(
                0,
                30 - Math.floor((Date.now() - item.deletedAt) / 86400000)
              );
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 border-2 border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--ink)] truncate">{item.label}</p>
                    <p className="text-xs text-[var(--muted)] capitalize font-mono-num">
                      {item.kind} · {daysLeft}d left
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreTrashItem(item.id);
                        onToast(`Restored "${item.label}".`);
                      }}
                      className="brutal-btn-dark px-3 py-1.5 min-h-[36px] text-xs font-bold"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      aria-label="Delete permanently"
                      onClick={() => onPermanentDeleteTrash(item.id)}
                      className="p-2 min-h-[36px] min-w-[36px] border border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Confirmations */}
      <ConfirmModal
        open={Boolean(pendingImport)}
        title="Restore Backup JSON"
        description="Importing this backup will replace your current habits, journal entries, workouts, and settings."
        confirmLabel="Restore backup"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) {
            onImportState(pendingImport);
            onToast('Backup restored successfully.');
          }
          setPendingImport(null);
        }}
      />

      <ConfirmModal
        open={demoConfirmOpen}
        title="Load Starter Sample Data"
        description="This loads curated sample habits, journal entries, mood logs, and workouts so you can explore Momentum immediately. Existing entries will be replaced."
        confirmLabel="Load sample data"
        onCancel={() => setDemoConfirmOpen(false)}
        onConfirm={() => {
          onLoadStarterDemo();
          setDemoConfirmOpen(false);
          onToast('Starter sample data loaded.');
        }}
      />

      <JournalExportModal
        open={jrExportOpen}
        onClose={() => setJrExportOpen(false)}
        entries={state.jr}
        notebooks={state.jrBooks}
        onToast={onToast}
      />

      <RangeExcelExportModal
        open={habitsXlsxOpen}
        onClose={() => setHabitsXlsxOpen(false)}
        title="Export Habits (Excel)"
        subtitle="Includes summary completion metrics, streaks, and a daily log sheet."
        earliestDate={earliestHabitDate}
        itemCountLabel={`${state.habits.length} ${state.habits.length === 1 ? 'habit' : 'habits'} will be included`}
        onExport={(from, to) => {
          exportHabitsExcel(state, from, to);
          onToast('Habits Excel (.xlsx) downloaded.');
        }}
      />

      <RangeExcelExportModal
        open={workoutsXlsxOpen}
        onClose={() => setWorkoutsXlsxOpen(false)}
        title="Export Workouts (Excel)"
        subtitle="Includes exercise summary (totals & PRs) and detailed set logs."
        earliestDate={earliestWorkoutDate}
        itemCountLabel={`${state.wlog.length} total workout ${state.wlog.length === 1 ? 'log' : 'logs'} recorded`}
        onExport={(from, to) => {
          exportWorkoutsExcel(state, from, to);
          onToast('Workouts Excel (.xlsx) downloaded.');
        }}
      />

      <ConfirmModal
        open={resetConfirmOpen}
        title="Reset All Data"
        description="This permanently erases all local habits, journal entries, workout logs, and preferences. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Reset everything"
        danger
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          onResetAllData();
          setResetConfirmOpen(false);
          onToast('All local data cleared.');
        }}
      />
    </div>
  );
};
