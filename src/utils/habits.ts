import { MILESTONE_DAYS } from '../constants';
import type { AppSettings, Habit } from '../types';
import { addDays, dayDiff, fmtDate, monthKey, toDate, todayStr, weekStart } from './date';

export function targetOf(h: Habit): number {
  if (h.type === 'check' || h.type === 'neg') return 1;
  return Math.max(1, Number(h.target) || 1);
}

export function valOf(h: Habit, ds: string): number {
  return Number(h.done?.[ds] || 0);
}

export function isFrozen(h: Habit, ds: string): boolean {
  return Boolean(h.frozen?.[ds]);
}

export function isDone(h: Habit, ds: string): boolean {
  return valOf(h, ds) >= targetOf(h);
}

export function isOnVacation(set: AppSettings, ds: string): boolean {
  if (!set.vacFrom || !set.vacUntil) return false;
  return ds >= set.vacFrom && ds <= set.vacUntil;
}

export function dueOn(h: Habit, dOrIso: Date | string): boolean {
  const ds = typeof dOrIso === 'string' ? dOrIso : fmtDate(dOrIso);
  const d = typeof dOrIso === 'string' ? toDate(dOrIso) : dOrIso;
  if (h.start && ds < h.start) return false;
  if (h.end && ds > h.end) return false;
  const k = h.sched?.kind || 'daily';
  if (k === 'daily' || k === 'wquota' || k === 'mquota') return true;
  if (k === 'dow') return (h.sched.dows || []).includes(d.getDay());
  if (k === 'weekend') return d.getDay() === 0 || d.getDay() === 6;
  if (k === 'odd') return d.getDate() % 2 === 1;
  if (k === 'even') return d.getDate() % 2 === 0;
  if (k === 'everyx') {
    const diff = dayDiff(h.start || h.created, ds);
    return diff >= 0 && diff % Math.max(2, h.sched.x || 2) === 0;
  }
  return true;
}

export function notDueReason(h: Habit, d: Date): string {
  const ds = fmtDate(d);
  if (h.end && ds > h.end) return 'This habit has ended';
  if (h.start && ds < h.start) return `Starts ${h.start}`;
  const k = h.sched?.kind || 'daily';
  if (k === 'dow') return 'Not scheduled today';
  if (k === 'weekend') return 'Weekends only';
  if (k === 'odd') return 'Odd calendar days only';
  if (k === 'even') return 'Even calendar days only';
  if (k === 'everyx') return `Every ${h.sched.x} days`;
  return 'Not scheduled';
}

export function scheduleLabel(h: Habit): string {
  const k = h.sched?.kind || 'daily';
  if (k === 'daily') return 'Every day';
  if (k === 'weekend') return 'Weekends';
  if (k === 'odd') return 'Odd days';
  if (k === 'even') return 'Even days';
  if (k === 'everyx') return `Every ${h.sched.x} days`;
  if (k === 'wquota') return `${h.sched.quota}x / week`;
  if (k === 'mquota') return `${h.sched.quota}x / month`;
  if (k === 'dow') {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const sorted = [...(h.sched.dows || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    return sorted.map((i) => names[i]).join(', ') || 'Selected days';
  }
  return 'Daily';
}

export function streakOf(h: Habit, set: AppSettings, refIso = todayStr()): number {
  const k = h.sched?.kind || 'daily';
  const ref = toDate(refIso);

  if (k === 'wquota') {
    const quota = Math.max(1, h.sched.quota || 3);
    let ws = weekStart(ref);
    let count = 0;
    for (let w = 0; w < 104; w++) {
      let doneDays = 0;
      for (let i = 0; i < 7; i++) {
        const d = fmtDate(addDays(ws, i));
        if (d > refIso) continue;
        if (isDone(h, d) || isFrozen(h, d)) doneDays++;
      }
      if (w === 0) {
        if (doneDays >= quota) count += doneDays;
        else count += doneDays; // Current week still in progress
      } else {
        if (doneDays >= quota) count += doneDays;
        else break;
      }
      ws = addDays(ws, -7);
      if (h.start && fmtDate(addDays(ws, 6)) < h.start) break;
    }
    return count;
  }

  if (k === 'mquota') {
    const quota = Math.max(1, h.sched.quota || 10);
    let y = ref.getFullYear();
    let m = ref.getMonth();
    let count = 0;
    for (let iter = 0; iter < 36; iter++) {
      const daysInMon = new Date(y, m + 1, 0).getDate();
      let doneDays = 0;
      for (let day = 1; day <= daysInMon; day++) {
        const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (ds > refIso) continue;
        if (isDone(h, ds) || isFrozen(h, ds)) doneDays++;
      }
      if (iter === 0) count += doneDays;
      else if (doneDays >= quota) count += doneDays;
      else break;
      m--;
      if (m < 0) {
        m = 11;
        y--;
      }
      if (h.start && `${y}-${String(m + 1).padStart(2, '0')}-31` < h.start) break;
    }
    return count;
  }

  let s = 0;
  for (let i = 0; i < 400; i++) {
    const d = addDays(ref, -i);
    const ds = fmtDate(d);
    if (h.start && ds < h.start) break;
    if (isOnVacation(set, ds)) continue;
    if (!dueOn(h, d)) continue;
    if (isDone(h, ds) || isFrozen(h, ds)) {
      s++;
    } else if (i === 0) {
      // Today isn't missed until the day ends
      continue;
    } else {
      break;
    }
  }
  return s;
}

export function bestStreakOf(h: Habit, set: AppSettings): number {
  const t = todayStr();
  const cur = streakOf(h, set, t);
  const start = h.start || h.created || t;
  const span = Math.min(400, Math.max(1, dayDiff(start, t) + 1));
  let best = cur;
  let run = 0;
  for (let i = 0; i < span; i++) {
    const d = addDays(toDate(start), i);
    const ds = fmtDate(d);
    if (ds > t) break;
    if (isOnVacation(set, ds)) continue;
    if (!dueOn(h, d)) continue;
    if (isDone(h, ds) || isFrozen(h, ds)) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return best;
}

export function habitRateInRange(h: Habit, set: AppSettings, days: number, endIso = todayStr()): number {
  const end = toDate(endIso);
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(end, -i);
    const ds = fmtDate(d);
    if (h.start && ds < h.start) break;
    if (isOnVacation(set, ds)) continue;
    if (!dueOn(h, d)) continue;
    due++;
    if (isDone(h, ds) || isFrozen(h, ds)) done++;
  }
  return due ? Math.round((done / due) * 100) : 0;
}

export function checkNewMilestone(h: Habit, set: AppSettings, ds: string): number | null {
  const s = streakOf(h, set, ds);
  if (!MILESTONE_DAYS.includes(s)) return null;
  const key = `${h.id}:${s}`;
  if (set.milesAwarded?.[key]) return null;
  return s;
}

export function grantMonthlyFreezesIfNeeded(habits: Habit[], set: AppSettings): { habits: Habit[]; set: AppSettings } {
  const curMonth = monthKey(new Date());
  if (set.lastFreezeGrantMonth === curMonth) {
    return { habits, set };
  }
  return {
    habits: habits.map((h) => (h.arch ? h : { ...h, fz: Math.min(3, (h.fz || 0) + 1) })),
    set: { ...set, lastFreezeGrantMonth: curMonth },
  };
}
