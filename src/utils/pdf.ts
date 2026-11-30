import { MOODS } from '../constants';
import type { AppState, JournalEntry, JournalNotebook } from '../types';
import { niceDate, pad2, todayStr } from './date';
import { dueOn, isDone, streakOf, bestStreakOf } from './habits';

interface PdfLineItem {
  type: 'text';
  x: number;
  y: number;
  text: string;
  size: number;
  bold?: boolean;
  color?: [number, number, number];
}

interface PdfRuleItem {
  type: 'line';
  x1: number;
  x2: number;
  y: number;
}

type PdfItem = PdfLineItem | PdfRuleItem;

function pdfEscape(input: string): string {
  // Map common unicode punctuation to clean ASCII for Type1 Helvetica compatibility
  const normalized = String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function pdfCleanText(input: string): string {
  return String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/[^\x20-\x7E\n]/g, '')
    .trim();
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = pdfCleanText(text);
  if (!clean) return [''];
  const paragraphs = clean.split(/\r?\n/);
  const out: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = '';
    for (const w of words) {
      if (!line) {
        line = w;
      } else if (line.length + 1 + w.length <= maxChars) {
        line += ` ${w}`;
      } else {
        out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

function buildPdfBlob(build: (ctx: {
  addHeading: (txt: string, size?: number) => void;
  addSubheading: (txt: string) => void;
  addText: (txt: string, opts?: { size?: number; bold?: boolean; indent?: number; color?: [number, number, number] }) => void;
  addRow: (left: string, right: string, opts?: { bold?: boolean; indent?: number }) => void;
  addDivider: () => void;
  addGap: (pts?: number) => void;
}) => void): Blob {
  const pageW = 595; // A4 portrait
  const pageH = 842;
  const margin = 44;
  const bottomLimit = 52;

  const pages: PdfItem[][] = [[]];
  let cur = pages[0];
  let y = pageH - margin;

  const newPage = () => {
    cur = [];
    pages.push(cur);
    y = pageH - margin;
  };

  const ensureSpace = (pts: number) => {
    if (y - pts < bottomLimit) newPage();
  };

  const addGap = (pts = 8) => {
    y -= pts;
    if (y < bottomLimit) newPage();
  };

  const addDivider = () => {
    ensureSpace(12);
    cur.push({ type: 'line', x1: margin, x2: pageW - margin, y: y + 2 });
    y -= 10;
  };

  const addText = (
    txt: string,
    opts?: { size?: number; bold?: boolean; indent?: number; color?: [number, number, number] }
  ) => {
    const size = opts?.size ?? 10;
    const indent = opts?.indent ?? 0;
    const lineH = Math.round(size * 1.45);
    const maxChars = Math.max(32, Math.floor((pageW - margin * 2 - indent) / (size * 0.52)));
    const lines = wrapText(txt, maxChars);

    for (const line of lines) {
      ensureSpace(lineH);
      if (line) {
        cur.push({
          type: 'text',
          x: margin + indent,
          y,
          text: line,
          size,
          bold: opts?.bold,
          color: opts?.color ?? [0.08, 0.08, 0.08],
        });
      }
      y -= lineH;
    }
  };

  const addHeading = (txt: string, size = 20) => {
    addText(txt, { size, bold: true, color: [0, 0, 0] });
    addGap(4);
  };

  const addSubheading = (txt: string) => {
    addGap(8);
    ensureSpace(26);
    addText(txt.toUpperCase(), { size: 11, bold: true, color: [0, 0, 0] });
    cur.push({ type: 'line', x1: margin, x2: pageW - margin, y: y + 4 });
    y -= 6;
  };

  const addRow = (left: string, right: string, opts?: { bold?: boolean; indent?: number }) => {
    const size = 10;
    const indent = opts?.indent ?? 0;
    const lineH = 15;
    ensureSpace(lineH);
    const leftSafe = pdfCleanText(left).slice(0, 62);
    const rightSafe = pdfCleanText(right).slice(0, 28);
    cur.push({
      type: 'text',
      x: margin + indent,
      y,
      text: leftSafe,
      size,
      bold: opts?.bold,
      color: [0.08, 0.08, 0.08],
    });
    // Approximate right alignment
    const estW = rightSafe.length * (size * 0.53);
    cur.push({
      type: 'text',
      x: Math.max(margin + 240, pageW - margin - estW),
      y,
      text: rightSafe,
      size,
      bold: true,
      color: [0.15, 0.15, 0.15],
    });
    y -= lineH;
  };

  build({ addHeading, addSubheading, addText, addRow, addDivider, addGap });

  // Assemble PDF objects
  const objs: string[] = [];
  const addObj = (body: string) => {
    objs.push(body);
    return objs.length;
  };

  const fontRegular = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBold = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds: number[] = [];
  pages.forEach((items, pi) => {
    let stream = '';
    for (const it of items) {
      if (it.type === 'line') {
        stream += `0.15 0.15 0.15 RG 0.8 w ${it.x1} ${it.y} m ${it.x2} ${it.y} l S\n`;
      } else {
        const col = it.color ?? [0.08, 0.08, 0.08];
        const safe = pdfEscape(it.text);
        if (!safe) continue;
        stream += `${col[0]} ${col[1]} ${col[2]} rg BT /${it.bold ? 'F2' : 'F1'} ${it.size} Tf ${it.x} ${it.y} Td (${safe}) Tj ET\n`;
      }
    }
    const footer = `Momentum  |  Page ${pi + 1} of ${pages.length}`;
    stream += `0.45 0.45 0.45 rg BT /F1 8 Tf ${margin} 26 Td (${pdfEscape(footer)}) Tj ET\n`;

    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent PARENT_REF /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  });

  const kids = pageIds.map((id) => `${id} 0 R`).join(' ');
  const pagesId = addObj(`<< /Type /Pages /Kids [${kids}] /Count ${pageIds.length} >>`);
  for (const pid of pageIds) {
    objs[pid - 1] = objs[pid - 1].replace('PARENT_REF', `${pagesId} 0 R`);
  }
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

function triggerPdfDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportMonthlyReportPdf(state: AppState, year: number, monthIndex: number): void {
  const monthStart = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthLabel = monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const prefix = `${year}-${pad2(monthIndex + 1)}`;
  const t = todayStr();

  const activeHabits = state.habits.filter((h) => !h.arch);
  let totalDue = 0;
  let totalDone = 0;

  const habitRows = activeHabits.map((h) => {
    let due = 0;
    let done = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${prefix}-${pad2(d)}`;
      if (ds > t) break;
      if (dueOn(h, new Date(year, monthIndex, d))) {
        due++;
        if (isDone(h, ds)) done++;
      }
    }
    totalDue += due;
    totalDone += done;
    const rate = due ? Math.round((done / due) * 100) : 0;
    return {
      name: h.name,
      cat: h.cat,
      done,
      due,
      rate,
      curStreak: streakOf(h, state.set, t),
      bestStreak: bestStreakOf(h, state.set),
    };
  });

  const overallHabitPct = totalDue ? Math.round((totalDone / totalDue) * 100) : 0;

  // Mood summary for month
  const moodCounts = MOODS.map(() => 0);
  let moodDays = 0;
  let moodSum = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${prefix}-${pad2(d)}`;
    if (ds > t) break;
    const mi = state.mood[ds];
    if (typeof mi === 'number' && mi >= 0 && mi < MOODS.length) {
      moodCounts[mi]++;
      moodDays++;
      moodSum += MOODS[mi].score;
    }
  }
  const avgMood = moodDays ? (moodSum / moodDays).toFixed(1) : '-';

  // Workouts in month
  const monthWorkouts = state.wlog.filter((w) => w.d.startsWith(prefix) && w.sets.length > 0);
  const workoutDays = new Set(monthWorkouts.map((w) => w.d)).size;
  const exMap = new Map(state.exs.map((e) => [e.id, e]));

  // Journal entries in month
  const monthJournals = state.jr
    .filter((j) => j.date.startsWith(prefix))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const blob = buildPdfBlob((pdf) => {
    pdf.addHeading(`MOMENTUM REPORT - ${monthLabel.toUpperCase()}`, 18);
    pdf.addText(
      `Generated ${niceDate(t)}${state.set.uname ? ` for ${state.set.uname}` : ''}`,
      { size: 9, color: [0.4, 0.4, 0.4] }
    );
    pdf.addGap(8);

    pdf.addSubheading('Overview');
    pdf.addRow('Habit completion rate', `${overallHabitPct}% (${totalDone}/${totalDue})`);
    pdf.addRow('Mood check-ins', `${moodDays} days (Avg ${avgMood}/7)`);
    pdf.addRow('Training days logged', `${workoutDays} days (${monthWorkouts.length} logs)`);
    pdf.addRow('Journal entries', `${monthJournals.length} entries`);

    pdf.addSubheading('Habits');
    if (habitRows.length === 0) {
      pdf.addText('No active habits tracked.', { color: [0.45, 0.45, 0.45] });
    } else {
      habitRows.forEach((r) => {
        pdf.addRow(
          `${r.name} (${r.cat})`,
          `${r.rate}% (${r.done}/${r.due}) | Streak ${r.curStreak}d`
        );
      });
    }

    pdf.addSubheading('Mood Breakdown');
    if (moodDays === 0) {
      pdf.addText('No mood check-ins logged this month.', { color: [0.45, 0.45, 0.45] });
    } else {
      MOODS.forEach((m, idx) => {
        if (moodCounts[idx] > 0) {
          const pct = Math.round((moodCounts[idx] / moodDays) * 100);
          pdf.addRow(m.label, `${moodCounts[idx]} days (${pct}%)`);
        }
      });
    }

    pdf.addSubheading('Workouts');
    if (monthWorkouts.length === 0) {
      pdf.addText('No workouts logged this month.', { color: [0.45, 0.45, 0.45] });
    } else {
      monthWorkouts.slice(0, 20).forEach((w) => {
        const ex = exMap.get(w.exId);
        pdf.addRow(
          `${niceDate(w.d)} - ${ex?.name || 'Exercise'}`,
          `${w.sets.join(' / ')} ${ex?.unit || ''}`
        );
      });
    }

    pdf.addSubheading('Journal Entries');
    if (monthJournals.length === 0) {
      pdf.addText('No journal entries written this month.', { color: [0.45, 0.45, 0.45] });
    } else {
      monthJournals.forEach((j) => {
        const moodStr = typeof j.mood === 'number' && MOODS[j.mood] ? ` | ${MOODS[j.mood].label}` : '';
        pdf.addText(`${niceDate(j.date)} ${j.time}${moodStr} - ${j.title || 'Untitled'}`, {
          size: 10,
          bold: true,
        });
        if (j.body) {
          pdf.addText(j.body, { size: 9, indent: 8, color: [0.22, 0.22, 0.22] });
        }
        pdf.addGap(6);
      });
    }
  });

  triggerPdfDownload(`momentum-report-${prefix}.pdf`, blob);
}

export function exportJournalPdf(
  entries: JournalEntry[],
  notebooks: JournalNotebook[],
  filename = `momentum-journal-${todayStr()}.pdf`
): void {
  const nbMap = new Map(notebooks.map((b) => [b.id, b.name]));
  const sorted = [...entries].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.createdAt - a.createdAt));

  const blob = buildPdfBlob((pdf) => {
    pdf.addHeading('MOMENTUM - JOURNAL EXPORT', 18);
    pdf.addText(`Exported ${niceDate(todayStr())} | ${sorted.length} ${sorted.length === 1 ? 'entry' : 'entries'}`, {
      size: 9,
      color: [0.4, 0.4, 0.4],
    });
    pdf.addDivider();

    if (sorted.length === 0) {
      pdf.addText('No journal entries available.', { color: [0.45, 0.45, 0.45] });
      return;
    }

    sorted.forEach((entry, idx) => {
      const nb = nbMap.get(entry.notebookId) || 'Journal';
      const mood = typeof entry.mood === 'number' && MOODS[entry.mood] ? ` | Mood: ${MOODS[entry.mood].label}` : '';
      const loc = entry.location ? ` | ${entry.location}` : '';
      const meta = `${niceDate(entry.date)} ${entry.time} | ${nb}${mood}${loc}`;

      pdf.addText(entry.title || 'Untitled reflection', { size: 12, bold: true, color: [0, 0, 0] });
      pdf.addText(meta, { size: 8, color: [0.42, 0.42, 0.42] });
      if (entry.tags.length > 0) {
        pdf.addText(entry.tags.map((t) => `#${t}`).join(' '), { size: 8, color: [0.35, 0.35, 0.35] });
      }
      pdf.addGap(3);
      if (entry.body) {
        pdf.addText(entry.body, { size: 10, color: [0.1, 0.1, 0.1] });
      }
      if (idx < sorted.length - 1) {
        pdf.addGap(6);
        pdf.addDivider();
      }
    });
  });

  triggerPdfDownload(filename, blob);
}
