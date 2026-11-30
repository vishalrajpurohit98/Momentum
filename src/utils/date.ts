export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayStr(): string {
  return fmtDate(new Date());
}

export function toDate(iso: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return new Date();
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getTime());
  x.setDate(x.getDate() + n);
  return x;
}

export function addDaysIso(iso: string, n: number): string {
  return fmtDate(addDays(toDate(iso), n));
}

export function dayDiff(aIso: string, bIso: string): number {
  const a = toDate(aIso);
  const b = toDate(bIso);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function weekStart(d: Date): Date {
  const x = new Date(d.getTime());
  const off = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - off);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function niceDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(toDate(iso));
  } catch {
    return iso;
  }
}

export function shortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(toDate(iso));
  } catch {
    return iso;
  }
}

export function formatTime12(hm: string): string {
  if (!/^\d{1,2}:\d{2}/.test(hm)) return hm;
  const [h, m] = hm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function lastNDays(n: number, endIso = todayStr()): string[] {
  const end = toDate(endIso);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(fmtDate(addDays(end, -i)));
  }
  return out;
}

export function fmtDurationSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${pad2(m)}:${pad2(rem)}`;
}
