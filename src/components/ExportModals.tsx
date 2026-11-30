import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { downloadTextFile, exportJournalMarkdown } from '../storage';
import type { JournalEntry, JournalNotebook } from '../types';
import { addDaysIso, pad2, todayStr } from '../utils/date';
import { exportJournalPdf } from '../utils/pdf';
import { Modal } from './ui/Modal';

interface JournalExportModalProps {
  open: boolean;
  onClose: () => void;
  entries: JournalEntry[];
  notebooks: JournalNotebook[];
  defaultNotebookId?: string;
  onToast: (msg: string) => void;
}

export const JournalExportModal: React.FC<JournalExportModalProps> = ({
  open,
  onClose,
  entries,
  notebooks,
  defaultNotebookId = 'all',
  onToast,
}) => {
  const today = todayStr();

  const earliestDate = useMemo(() => {
    if (entries.length === 0) return addDaysIso(today, -29);
    return entries.reduce((min, e) => (e.date && e.date < min ? e.date : min), entries[0].date || today);
  }, [entries, today]);

  const [notebookId, setNotebookId] = useState<string>(defaultNotebookId);
  const [fromDate, setFromDate] = useState<string>(addDaysIso(today, -29));
  const [toDate, setToDate] = useState<string>(today);

  useEffect(() => {
    if (!open) return;
    setNotebookId(defaultNotebookId || 'all');
    setFromDate(entries.length > 0 ? earliestDate : addDaysIso(today, -29));
    setToDate(today);
  }, [open, defaultNotebookId, earliestDate, entries.length, today]);

  const rangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);

  const matchingEntries = useMemo(() => {
    if (rangeInvalid) return [];
    return entries.filter((e) => {
      if (notebookId !== 'all' && e.notebookId !== notebookId) return false;
      if (fromDate && e.date < fromDate) return false;
      if (toDate && e.date > toDate) return false;
      return true;
    });
  }, [entries, notebookId, fromDate, toDate, rangeInvalid]);

  const selectedBookName = useMemo(() => {
    if (notebookId === 'all') return 'all';
    const found = notebooks.find((b) => b.id === notebookId);
    return (
      found?.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'notebook'
    );
  }, [notebookId, notebooks]);

  const applyPreset = (kind: '7d' | '30d' | '90d' | 'month' | 'all') => {
    setToDate(today);
    if (kind === '7d') setFromDate(addDaysIso(today, -6));
    else if (kind === '30d') setFromDate(addDaysIso(today, -29));
    else if (kind === '90d') setFromDate(addDaysIso(today, -89));
    else if (kind === 'month') {
      const d = new Date();
      setFromDate(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`);
    } else {
      setFromDate(earliestDate);
    }
  };

  const handleDownloadPdf = () => {
    if (rangeInvalid) {
      onToast('Select a valid date range.');
      return;
    }
    if (matchingEntries.length === 0) {
      onToast('No entries match the selected notebook and dates.');
      return;
    }
    const fname = `momentum-journal-${selectedBookName}-${fromDate || 'start'}-to-${toDate || today}.pdf`;
    exportJournalPdf(matchingEntries, notebooks, fname);
    onClose();
    onToast('Journal PDF downloaded.');
  };

  const handleDownloadMd = () => {
    if (rangeInvalid) {
      onToast('Select a valid date range.');
      return;
    }
    if (matchingEntries.length === 0) {
      onToast('No entries match the selected notebook and dates.');
      return;
    }
    const md = exportJournalMarkdown(matchingEntries);
    const fname = `momentum-journal-${selectedBookName}-${fromDate || 'start'}-to-${toDate || today}.md`;
    downloadTextFile(fname, md, 'text/markdown');
    onClose();
    onToast('Journal Markdown downloaded.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export Journal"
      subtitle="Select a notebook and date range to download"
      maxWidthClass="sm:max-w-md"
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor="jrExportBook"
            className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5"
          >
            Notebook
          </label>
          <select
            id="jrExportBook"
            value={notebookId}
            onChange={(e) => setNotebookId(e.target.value)}
            className="w-full px-3 py-2.5 min-h-[42px] bg-[var(--surface-2)] text-sm font-medium text-[var(--ink)]"
          >
            <option value="all">All notebooks ({entries.length})</option>
            {notebooks.map((nb) => {
              const cnt = entries.filter((e) => e.notebookId === nb.id).length;
              return (
                <option key={nb.id} value={nb.id}>
                  {nb.name} ({cnt})
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <div className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5">
            Quick range
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: '7d', label: '7 days' },
                { id: '30d', label: '30 days' },
                { id: '90d', label: '90 days' },
                { id: 'month', label: 'This month' },
                { id: 'all', label: 'All time' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="px-2.5 py-1.5 border border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] font-mono-num text-[11px] font-bold uppercase text-[var(--ink)]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label
              htmlFor="jrExportFrom"
              className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1"
            >
              From
            </label>
            <input
              id="jrExportFrom"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full min-w-0 px-3 py-2 min-h-[42px] bg-[var(--surface-2)] font-mono-num text-xs sm:text-sm text-[var(--ink)]"
            />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="jrExportTo"
              className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1"
            >
              To
            </label>
            <input
              id="jrExportTo"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full min-w-0 px-3 py-2 min-h-[42px] bg-[var(--surface-2)] font-mono-num text-xs sm:text-sm text-[var(--ink)]"
            />
          </div>
        </div>

        <div className="border-2 border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-2.5 flex items-center justify-between">
          <span className="font-mono-num text-xs uppercase text-[var(--muted)]">
            {rangeInvalid ? 'Start date must be before end date' : 'Matching entries'}
          </span>
          {!rangeInvalid && (
            <span className="font-mono-num text-sm font-bold text-[var(--ink)] tabular-nums">
              {matchingEntries.length}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={rangeInvalid || matchingEntries.length === 0}
            className="brutal-btn-dark inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold disabled:opacity-40"
          >
            <FileText className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            disabled={rangeInvalid || matchingEntries.length === 0}
            className="brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold disabled:opacity-40"
          >
            <BookOpen className="w-4 h-4" />
            <span>Download MD</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

interface RangeExcelExportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  earliestDate?: string;
  itemCountLabel?: string;
  onExport: (fromDate: string, toDate: string) => void;
}

export const RangeExcelExportModal: React.FC<RangeExcelExportModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  earliestDate,
  itemCountLabel,
  onExport,
}) => {
  const today = todayStr();
  const defaultFrom = addDaysIso(today, -29);
  const minDate = earliestDate && earliestDate < today ? earliestDate : defaultFrom;

  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(today);

  useEffect(() => {
    if (!open) return;
    setFromDate(defaultFrom);
    setToDate(today);
  }, [open, defaultFrom, today]);

  const rangeInvalid = !fromDate || !toDate || fromDate > toDate;

  const applyPreset = (kind: '7d' | '30d' | '90d' | 'month' | 'all') => {
    setToDate(today);
    if (kind === '7d') setFromDate(addDaysIso(today, -6));
    else if (kind === '30d') setFromDate(addDaysIso(today, -29));
    else if (kind === '90d') setFromDate(addDaysIso(today, -89));
    else if (kind === 'month') {
      const d = new Date();
      setFromDate(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`);
    } else {
      setFromDate(minDate);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rangeInvalid) return;
    onExport(fromDate, toDate);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} maxWidthClass="sm:max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <div className="font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1.5">
            Quick range
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: '7d', label: '7 days' },
                { id: '30d', label: '30 days' },
                { id: '90d', label: '90 days' },
                { id: 'month', label: 'This month' },
                { id: 'all', label: 'All time' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="px-2.5 py-1.5 border border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] font-mono-num text-[11px] font-bold uppercase text-[var(--ink)]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label
              htmlFor="xlsxFrom"
              className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1"
            >
              From
            </label>
            <input
              id="xlsxFrom"
              type="date"
              required
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full min-w-0 px-3 py-2 min-h-[42px] bg-[var(--surface-2)] font-mono-num text-xs sm:text-sm text-[var(--ink)]"
            />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="xlsxTo"
              className="block font-mono-num text-[11px] font-bold uppercase text-[var(--muted)] mb-1"
            >
              To
            </label>
            <input
              id="xlsxTo"
              type="date"
              required
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full min-w-0 px-3 py-2 min-h-[42px] bg-[var(--surface-2)] font-mono-num text-xs sm:text-sm text-[var(--ink)]"
            />
          </div>
        </div>

        {(rangeInvalid || itemCountLabel) && (
          <div className="border-2 border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-2.5 font-mono-num text-xs text-[var(--muted)]">
            {rangeInvalid ? 'Start date must be on or before end date.' : itemCountLabel}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="brutal-btn px-4 py-2.5 min-h-[44px] text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={rangeInvalid}
            className="brutal-btn-dark inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold disabled:opacity-40"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <Download className="w-3.5 h-3.5 -ml-1" />
            <span>Export Excel (.xlsx)</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
