export type AppTab = 'today' | 'habits' | 'journal' | 'workouts' | 'insights' | 'settings';

export type HabitType = 'check' | 'count' | 'time' | 'neg';
export type HabitSection = 'morning' | 'any' | 'evening';
export type HabitCategory = 'Health' | 'Fitness' | 'Study' | 'Mind' | 'Other';
export type ScheduleKind = 'daily' | 'dow' | 'everyx' | 'weekend' | 'odd' | 'even' | 'wquota' | 'mquota';

export interface HabitSchedule {
  kind: ScheduleKind;
  dows: number[]; // 0=Sun..6=Sat
  x: number; // every N days
  quota: number; // weekly or monthly quota
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: string;
  cat: HabitCategory;
  notes: string;
  quote: string;
  type: HabitType;
  target: number;
  unit: string;
  sched: HabitSchedule;
  section: HabitSection;
  remTimes: string[]; // HH:MM
  created: string; // YYYY-MM-DD
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD | ''
  done: Record<string, number>; // date -> value
  frozen: Record<string, boolean>; // date -> frozen
  dnotes: Record<string, string>; // date -> daily note
  fz: number; // streak freezes available (0..3)
  arch: boolean;
  archAt: string;
}

export interface HabitTimer {
  start: number; // epoch ms when running, 0 when paused
  acc: number; // accumulated seconds
}

export interface JournalNotebook {
  id: string;
  name: string;
  color: string;
}

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  title: string;
  body: string; // plain text / clean markdown-ish paragraphs
  notebookId: string;
  mood: number | null; // 0..6 index matching MOODS, or null
  tags: string[];
  location: string;
  favorite: boolean;
  photos: string[]; // base64 compressed data URLs
  createdAt: number;
  updatedAt: number;
}

export interface JournalDraft {
  id: string;
  title: string;
  body: string;
  notebookId: string;
  mood: number | null;
  tags: string[];
  updatedAt: number;
}

export type ExerciseMeasureType = 'reps' | 'weight' | 'time' | 'distance';
export type ExerciseGroup =
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Arms'
  | 'Legs'
  | 'Core'
  | 'Cardio'
  | 'Full body'
  | 'Home'
  | 'Planks';

export interface ExerciseLibraryItem {
  id: string;
  name: string;
  group: ExerciseGroup;
  type: ExerciseMeasureType;
  goal: number;
  how: string[];
  tips: string[];
}

export interface Exercise {
  id: string;
  name: string;
  group: ExerciseGroup;
  mtype: ExerciseMeasureType;
  unit: string;
  sets: boolean;
  goal: number;
  active: boolean;
  created: number;
  lib?: string;
}

export interface WorkoutLogEntry {
  id: string;
  exId: string;
  d: string; // YYYY-MM-DD
  sets: number[];
  note?: string;
  durationSec?: number;
  ts: number;
}

export interface HIITConfig {
  w: number;
  r: number;
  rounds: number;
  prep: number;
}

export interface TrashItem {
  id: string;
  kind: 'habit' | 'journal';
  deletedAt: number;
  label: string;
  payload: Habit | JournalEntry;
}

export type ThemeMode = 'dark' | 'amoled' | 'light' | 'auto';
export type AccentPalette = 'ember' | 'lagoon' | 'frost' | 'sakura' | 'violet' | 'mono';
export type FontChoice = 'oswald' | 'outfit' | 'bricolage' | 'fraunces' | 'jakarta';
export type DensityMode = 'compact' | 'default' | 'spacious';

export interface AppSettings {
  uname: string;
  theme: ThemeMode;
  palette: AccentPalette;
  font: FontChoice;
  density: DensityMode;
  greyscale: boolean;
  paperGrain: boolean;
  jrListStyle: 'list' | 'cards';
  vacFrom: string;
  vacUntil: string;
  wkHabitId: string; // '' = auto, 'none' = disabled, or habit id
  restSec: number;
  hiit: HIITConfig;
  milesAwarded: Record<string, number>;
  recapHiddenWeek: string;
  lastFreezeGrantMonth: string;
  variation3Applied?: boolean;
}

export interface AppState {
  habits: Habit[];
  timers: Record<string, HabitTimer>;
  mood: Record<string, number>; // YYYY-MM-DD -> 0..6
  moodNotes: Record<string, string>; // YYYY-MM-DD -> short reason/note
  jr: JournalEntry[];
  jrBooks: JournalNotebook[];
  jrDraft: JournalDraft | null;
  exs: Exercise[];
  wlog: WorkoutLogEntry[];
  trash: TrashItem[];
  set: AppSettings;
  mtime: number;
}
