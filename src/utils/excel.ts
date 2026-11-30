import type { AppState } from '../types';
import { addDays, fmtDate, toDate, todayStr } from './date';
import {
  bestStreakOf,
  dueOn,
  isDone,
  isFrozen,
  scheduleLabel,
  streakOf,
  targetOf,
  valOf,
} from './habits';

type CellValue = string | number | boolean | null | undefined;

export interface ExcelSheet {
  name: string;
  rows: CellValue[][];
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function xmlEscape(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(index: number): string {
  let n = index;
  let out = '';
  while (n >= 0) {
    out = String.fromCharCode((n % 26) + 65) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

function sanitizeSheetName(name: string, index: number): string {
  const cleaned = name.replace(/[\[\]:*?/\\]/g, ' ').trim().slice(0, 31);
  return cleaned || `Sheet${index + 1}`;
}

function buildWorksheetXml(rows: CellValue[][]): string {
  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 1);
  const colWidths = new Array<number>(maxCols).fill(10);

  for (const row of rows) {
    for (let c = 0; c < row.length; c++) {
      const val = row[c];
      if (val === null || val === undefined) continue;
      const len = String(val).length + 3;
      if (len > colWidths[c]) colWidths[c] = Math.min(44, len);
    }
  }

  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const rowsXml = rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const styleAttr = rIdx === 0 ? ' s="1"' : '';
      const cellsXml = row
        .map((val, cIdx) => {
          if (val === null || val === undefined || val === '') return '';
          const ref = `${colLetter(cIdx)}${rowNum}`;
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr} t="n"><v>${val}</v></c>`;
          }
          if (typeof val === 'boolean') {
            return `<c r="${ref}"${styleAttr} t="b"><v>${val ? 1 : 0}</v></c>`;
          }
          const txt = xmlEscape(String(val));
          return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${txt}</t></is></c>`;
        })
        .filter(Boolean)
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '</sheetView></sheetViews>' +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

function buildZip(entries: { path: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORED
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

export function buildXlsxBlob(sheets: ExcelSheet[]): Blob {
  const encoder = new TextEncoder();
  const safeSheets = sheets.map((s, idx) => ({
    name: sanitizeSheetName(s.name, idx),
    rows: s.rows,
  }));

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    safeSheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    safeSheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    safeSheets
      .map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    '</sheets>' +
    '</workbook>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2">' +
    '<font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="2">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '</cellXfs>' +
    '</styleSheet>';

  const files: { path: string; data: Uint8Array }[] = [
    { path: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { path: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { path: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { path: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { path: 'xl/styles.xml', data: encoder.encode(stylesXml) },
  ];

  safeSheets.forEach((s, i) => {
    files.push({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(s.rows)),
    });
  });

  const zipBytes = buildZip(files);
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  return new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function triggerXlsxDownload(filename: string, sheets: ExcelSheet[]): void {
  const blob = buildXlsxBlob(sheets);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function enumerateDays(fromDate: string, toDateStr: string): string[] {
  const start = toDate(fromDate);
  const end = toDate(toDateStr);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  if (start > end) return [];

  const days: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 1850) {
    days.push(fmtDate(cursor));
    cursor = addDays(cursor, 1);
    guard++;
  }
  return days;
}

export function exportHabitsExcel(state: AppState, fromDate: string, toDateStr: string): void {
  const days = enumerateDays(fromDate, toDateStr);
  const t = todayStr();
  const orderedHabits = [
    ...state.habits.filter((h) => !h.arch),
    ...state.habits.filter((h) => h.arch),
  ];

  const summaryRows: CellValue[][] = [
    [
      'Habit',
      'Category',
      'Type',
      'Schedule',
      'Daily Target',
      'Unit',
      'Completed Days',
      'Scheduled Days',
      'Completion %',
      'Current Streak (d)',
      'Best Streak (d)',
      'Status',
      'Export Range',
    ],
  ];

  for (const h of orderedHabits) {
    let scheduled = 0;
    let completed = 0;
    for (const ds of days) {
      if (ds > t) continue;
      if (ds < (h.start || h.created)) continue;
      if (h.end && ds > h.end) continue;
      const dObj = toDate(ds);
      if (dueOn(h, dObj)) {
        scheduled++;
        if (isDone(h, ds)) completed++;
      }
    }
    const pct = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
    summaryRows.push([
      `${h.emoji ? `${h.emoji} ` : ''}${h.name}`,
      h.cat,
      h.type,
      scheduleLabel(h),
      targetOf(h),
      h.unit || '-',
      completed,
      scheduled,
      pct,
      streakOf(h, state.set, t),
      bestStreakOf(h, state.set),
      h.arch ? 'Archived' : 'Active',
      `${fromDate} to ${toDateStr}`,
    ]);
  }

  const dailyRows: CellValue[][] = [
    [
      'Date',
      'Weekday',
      ...orderedHabits.map((h) => `${h.name}${h.unit ? ` (${h.unit})` : ''}`),
    ],
  ];

  for (const ds of days) {
    const dObj = toDate(ds);
    const weekday = dObj.toLocaleDateString(undefined, { weekday: 'short' });
    const cells: CellValue[] = [ds, weekday];
    for (const h of orderedHabits) {
      if (isFrozen(h, ds)) {
        cells.push('Frozen');
      } else if (h.type === 'count' || h.type === 'time') {
        const val = valOf(h, ds);
        cells.push(val);
      } else if (isDone(h, ds)) {
        cells.push('Done');
      } else if (ds <= t && ds >= (h.start || h.created) && dueOn(h, dObj)) {
        cells.push('Missed');
      } else {
        cells.push('-');
      }
    }
    dailyRows.push(cells);
  }

  const noteRows: CellValue[][] = [['Date', 'Habit', 'Daily Note']];
  for (const ds of days) {
    for (const h of orderedHabits) {
      const note = h.dnotes?.[ds];
      if (note) {
        noteRows.push([ds, h.name, note]);
      }
    }
  }

  const sheets: ExcelSheet[] = [
    { name: 'Summary', rows: summaryRows },
    { name: 'Daily Log', rows: dailyRows },
  ];
  if (noteRows.length > 1) {
    sheets.push({ name: 'Daily Notes', rows: noteRows });
  }

  triggerXlsxDownload(`momentum-habits-${fromDate}-to-${toDateStr}.xlsx`, sheets);
}

export function exportWorkoutsExcel(state: AppState, fromDate: string, toDateStr: string): void {
  const exMap = new Map(state.exs.map((e) => [e.id, e]));
  const logsInRange = state.wlog
    .filter((w) => w.d >= fromDate && w.d <= toDateStr && w.sets.length > 0)
    .sort((a, b) => (a.d !== b.d ? (a.d < b.d ? 1 : -1) : b.ts - a.ts));

  const summaryRows: CellValue[][] = [
    [
      'Exercise',
      'Muscle Group',
      'Measure',
      'Unit',
      'Daily Goal',
      'Sessions in Range',
      'Total in Range',
      'Best in Range',
      'All-Time Best',
      'Status',
      'Export Range',
    ],
  ];

  const referencedIds = new Set(logsInRange.map((l) => l.exId));
  const exercisesToInclude = state.exs.filter((e) => e.active || referencedIds.has(e.id));

  for (const ex of exercisesToInclude) {
    const rangeLogs = logsInRange.filter((w) => w.exId === ex.id);
    const allLogs = state.wlog.filter((w) => w.exId === ex.id && w.sets.length > 0);
    const scoreOf = (sets: number[]) =>
      ex.mtype === 'weight' ? Math.max(...sets) : sets.reduce((s, x) => s + x, 0);

    const totalInRange = rangeLogs.reduce(
      (sum, l) => sum + l.sets.reduce((a, b) => a + b, 0),
      0
    );
    const bestInRange = rangeLogs.reduce((mx, l) => Math.max(mx, scoreOf(l.sets)), 0);
    const allTimeBest = allLogs.reduce((mx, l) => Math.max(mx, scoreOf(l.sets)), 0);

    summaryRows.push([
      ex.name,
      ex.group,
      ex.mtype,
      ex.unit,
      ex.goal || 0,
      rangeLogs.length,
      totalInRange,
      bestInRange,
      allTimeBest,
      ex.active ? 'Active' : 'Archived',
      `${fromDate} to ${toDateStr}`,
    ]);
  }

  const logRows: CellValue[][] = [
    [
      'Date',
      'Weekday',
      'Exercise',
      'Muscle Group',
      'Measure',
      'Sets',
      'Set Count',
      'Session Total / Max',
      'Unit',
      'Duration (sec)',
      'Note',
    ],
  ];

  for (const log of logsInRange) {
    const ex = exMap.get(log.exId);
    const weekday = toDate(log.d).toLocaleDateString(undefined, { weekday: 'short' });
    const sessionScore =
      ex?.mtype === 'weight'
        ? Math.max(...log.sets)
        : log.sets.reduce((sum, x) => sum + x, 0);

    logRows.push([
      log.d,
      weekday,
      ex?.name || 'Exercise',
      ex?.group || '-',
      ex?.mtype || '-',
      log.sets.join(' / '),
      log.sets.length,
      sessionScore,
      ex?.unit || '',
      log.durationSec ?? '',
      log.note || '',
    ]);
  }

  triggerXlsxDownload(`momentum-workouts-${fromDate}-to-${toDateStr}.xlsx`, [
    { name: 'Summary', rows: summaryRows },
    { name: 'Workout Logs', rows: logRows },
  ]);
}
