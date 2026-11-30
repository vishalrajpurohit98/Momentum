import type {
  AccentPalette,
  AppSettings,
  AppState,
  Exercise,
  ExerciseGroup,
  ExerciseLibraryItem,
  ExerciseMeasureType,
  HabitCategory,
  HIITConfig,
  JournalNotebook,
} from './types';
import { addDays, fmtDate, monthKey, todayStr } from './utils/date';

export const STORAGE_KEY = 'momentum_v2_state';
export const LEGACY_STORAGE_KEY = 'habits_v2';

export const HABIT_EMOJIS = [
  '💧', '📚', '💪', '🧘', '🏃', '🛏️', '🥗', '✍️',
  '🎯', '🎸', '🚭', '💊', '🦷', '🌅', '🧹', '💻',
  '🗣️', '🚴', '🙏', '🍎', '💤', '📵', '🎨', '🌿',
];

export const HABIT_COLORS = [
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#8B5CF6',
  '#3B82F6',
  '#10B981',
  '#84CC16',
  '#64748B',
];

export const HABIT_CATEGORIES: HabitCategory[] = ['Health', 'Fitness', 'Study', 'Mind', 'Other'];

export interface HabitTemplate {
  name: string;
  emoji: string;
  type: 'check' | 'count' | 'time' | 'neg';
  target: number;
  unit: string;
  cat: HabitCategory;
  section: 'morning' | 'any' | 'evening';
  schedKind?: 'daily' | 'wquota';
  quota?: number;
}

export const HABIT_TEMPLATES: HabitTemplate[] = [
  { name: 'Drink water', emoji: '💧', type: 'count', target: 8, unit: 'cups', cat: 'Health', section: 'any' },
  { name: 'Read', emoji: '📚', type: 'count', target: 15, unit: 'pages', cat: 'Study', section: 'evening' },
  { name: 'Gym workout', emoji: '💪', type: 'check', target: 1, unit: '', cat: 'Fitness', section: 'any', schedKind: 'wquota', quota: 3 },
  { name: 'Meditate', emoji: '🧘', type: 'time', target: 10, unit: 'min', cat: 'Mind', section: 'morning' },
  { name: 'Walk outdoors', emoji: '🏃', type: 'time', target: 30, unit: 'min', cat: 'Fitness', section: 'any' },
  { name: 'Sleep by 11 PM', emoji: '🛏️', type: 'check', target: 1, unit: '', cat: 'Health', section: 'evening' },
  { name: 'No smoking', emoji: '🚭', type: 'neg', target: 1, unit: '', cat: 'Health', section: 'any' },
  { name: 'No junk food', emoji: '🍎', type: 'neg', target: 1, unit: '', cat: 'Health', section: 'any' },
];

export const QUOTES = [
  'Small steps, taken daily, quietly become who you are.',
  "You don't need a perfect day. You need a linked one.",
  "The chain doesn't care how you feel. Just add today's link.",
  'Discipline is choosing the chain over the mood.',
  'A two-minute version still counts. Keep the link.',
  'Missing once is an accident. Missing twice is a decision.',
  'You are one small win away from momentum.',
  'Consistency beats intensity, every single week.',
  "Today's link is the only one you can forge.",
  "Habits are votes for the person you're becoming.",
  'Do it badly if you must — just do it today.',
  "The streak isn't the goal. The person it builds is.",
  'Show up small today so you can show up big later.',
  'Every unbroken week is a promise kept to yourself.',
  'Motivation starts the chain. Identity keeps it.',
  'One day at a time is how every long chain was built.',
  'Protect the streak on hard days — those links count double.',
  'What you repeat, you become. Choose the repeat.',
];

export const MOODS = [
  { label: 'Excellent', emoji: '🤩', color: '#F59E0B', score: 7 },
  { label: 'Happy', emoji: '😄', color: '#84CC16', score: 6 },
  { label: 'Calm', emoji: '😌', color: '#10B981', score: 5 },
  { label: 'Neutral', emoji: '😐', color: '#64748B', score: 4 },
  { label: 'Tired', emoji: '😴', color: '#8B5CF6', score: 3 },
  { label: 'Sad', emoji: '😢', color: '#3B82F6', score: 2 },
  { label: 'Stressed', emoji: '😣', color: '#EF4444', score: 1 },
] as const;

export const MOOD_REASONS = [
  'Good sleep',
  'Workout',
  'Focused work',
  'Family & friends',
  'Outdoors',
  'Rest & recovery',
  'Low energy',
  'High stress',
];

export const MILESTONE_DAYS = [7, 14, 30, 100, 365];
export const MILESTONE_COPY: Record<number, string> = {
  7: 'One full week. The chain is taking hold.',
  14: 'Two unbroken weeks. Momentum is compounding.',
  30: 'Thirty days. This practice is becoming part of you.',
  100: 'One hundred days. Remarkable consistency.',
  365: 'A whole year. Extraordinary dedication.',
};

export const PALETTE_OPTIONS: { id: AccentPalette; label: string; swatch: string }[] = [
  { id: 'ember', label: 'Ember', swatch: '#F59E0B' },
  { id: 'lagoon', label: 'Lagoon', swatch: '#2FC6A0' },
  { id: 'frost', label: 'Frost', swatch: '#60A5FA' },
  { id: 'sakura', label: 'Sakura', swatch: '#F472B6' },
  { id: 'violet', label: 'Violet', swatch: '#A78BFA' },
  { id: 'mono', label: 'Mono', swatch: '#A1A1AA' },
];

export const DEFAULT_NOTEBOOKS: JournalNotebook[] = [
  { id: 'nb_daily', name: 'Daily', color: '#F59E0B' },
  { id: 'nb_gratitude', name: 'Gratitude', color: '#10B981' },
  { id: 'nb_reflect', name: 'Reflections', color: '#8B5CF6' },
];

export const JOURNAL_TEMPLATES = [
  {
    name: 'Daily Check-in',
    title: 'Daily Check-in',
    body: 'How I feel right now:\n\nWhat went well today:\n\nOne focus for tomorrow:\n',
    tags: ['daily'],
  },
  {
    name: '3 Gratitudes',
    title: 'Three Gratitudes',
    body: '1. \n2. \n3. \n\nWhy today mattered:\n',
    tags: ['gratitude'],
  },
  {
    name: 'Evening Wind-down',
    title: 'Evening Wind-down',
    body: 'Highlight of the day:\n\nLesson learned:\n\nClosing thought before rest:\n',
    tags: ['evening'],
  },
  {
    name: 'Training Log',
    title: 'Session Reflection',
    body: 'How my body felt:\n\nEnergy & focus:\n\nNext session note:\n',
    tags: ['fitness'],
  },
];

export const MEASURE_META: Record<ExerciseMeasureType, { label: string; unit: string; setDefault: boolean }> = {
  reps: { label: 'Reps', unit: 'reps', setDefault: true },
  weight: { label: 'Weight', unit: 'kg', setDefault: true },
  time: { label: 'Duration', unit: 'min', setDefault: false },
  distance: { label: 'Distance', unit: 'km', setDefault: false },
};

export const EXERCISE_GROUPS: ExerciseGroup[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
  'Legs',
  'Core',
  'Cardio',
  'Full body',
  'Home',
  'Planks',
];

export const EX_LIBRARY: ExerciseLibraryItem[] = [
  {
    id: 'pushup',
    name: 'Push-ups',
    group: 'Chest',
    type: 'reps',
    goal: 30,
    how: [
      'Place hands slightly wider than shoulders with body in a straight line from head to heels.',
      'Lower until your chest hovers a fist height above the floor, elbows at roughly 45 degrees.',
      'Press back up cleanly without letting your hips sag or pike.',
    ],
    tips: [
      'Squeeze your glutes and brace your core throughout.',
      'Elevate hands on a bench to scale down, or elevate feet to increase difficulty.',
    ],
  },
  {
    id: 'bench',
    name: 'Bench press',
    group: 'Chest',
    type: 'weight',
    goal: 50,
    how: [
      'Lie with eyes under the bar, feet planted flat, shoulder blades pulled back and down.',
      'Grip slightly wider than shoulders and lower the bar to your lower chest with control.',
      'Press up and slightly back until arms lock out smoothly.',
    ],
    tips: [
      'Keep wrists stacked directly over elbows.',
      'Use safety pins or a spotter on heavy sets.',
    ],
  },
  {
    id: 'dbfly',
    name: 'Dumbbell fly',
    group: 'Chest',
    type: 'weight',
    goal: 12,
    how: [
      'Lie on a bench holding dumbbells above your chest with a soft elbow bend.',
      'Open arms in a wide arc until you feel a controlled stretch across the chest.',
      'Bring the dumbbells back together along the same arc.',
    ],
    tips: [
      'Maintain the fixed elbow angle — avoid turning it into a press.',
      'Control the stretch at the bottom with moderate weight.',
    ],
  },
  {
    id: 'pullup',
    name: 'Pull-ups',
    group: 'Back',
    type: 'reps',
    goal: 10,
    how: [
      'Hang from the bar with hands just outside shoulder width and shoulders depressed.',
      'Pull your chest toward the bar by driving elbows down and back.',
      'Lower all the way to straight arms under full control.',
    ],
    tips: [
      'Use resistance bands or 5-second negatives to build strength.',
      'Avoid swinging or kipping through the hips.',
    ],
  },
  {
    id: 'row',
    name: 'Bent-over row',
    group: 'Back',
    type: 'weight',
    goal: 40,
    how: [
      'Hinge at the hips with a flat back and weights hanging at arm length.',
      'Pull toward your lower ribs while squeezing shoulder blades together.',
      'Lower slowly to a full stretch at the bottom.',
    ],
    tips: [
      'Keep neck neutral by looking at the floor a metre ahead.',
      'Reduce weight if your lower back begins rounding.',
    ],
  },
  {
    id: 'latpull',
    name: 'Lat pulldown',
    group: 'Back',
    type: 'weight',
    goal: 45,
    how: [
      'Secure thighs under the pad and grip the bar slightly wider than shoulders.',
      'Pull the bar toward your upper chest with a slight torso lean.',
      'Return overhead slowly until lats reach a full stretch.',
    ],
    tips: [
      'Think of driving elbows down to your pockets.',
      'Avoid swinging backward beyond 15 degrees.',
    ],
  },
  {
    id: 'deadlift',
    name: 'Deadlift',
    group: 'Back',
    type: 'weight',
    goal: 80,
    how: [
      'Stand with bar over mid-foot and hinge down to grip just outside your shins.',
      'Flatten your back, lift chest, push the floor away, and stand tall.',
      'Push hips back first to lower the bar smoothly along your legs.',
    ],
    tips: [
      'Take a deep belly breath and brace before every rep.',
      'Keep the bar touching or near your shins and thighs.',
    ],
  },
  {
    id: 'ohp',
    name: 'Overhead press',
    group: 'Shoulders',
    type: 'weight',
    goal: 30,
    how: [
      'Hold the bar at collarbone height with elbows tucked slightly forward.',
      'Press straight up overhead, clearing your chin and locking biceps by ears.',
      'Lower cleanly back to the collarbone.',
    ],
    tips: [
      'Squeeze glutes and abs to prevent lower back arching.',
      'Try neutral-grip dumbbells if your shoulders feel tight.',
    ],
  },
  {
    id: 'latraise',
    name: 'Lateral raise',
    group: 'Shoulders',
    type: 'weight',
    goal: 10,
    how: [
      'Stand tall holding dumbbells at your sides with soft elbows.',
      'Raise arms out to the sides until level with shoulders.',
      'Lower slowly over two seconds.',
    ],
    tips: [
      'Lead with elbows rather than wrists.',
      'Use light loads to prevent torso momentum.',
    ],
  },
  {
    id: 'facepull',
    name: 'Face pull',
    group: 'Shoulders',
    type: 'reps',
    goal: 15,
    how: [
      'Set a cable rope at face height and grip with thumbs pointing back.',
      'Pull toward your forehead while spreading the rope ends apart.',
      'Pause briefly, then extend back under control.',
    ],
    tips: [
      'Keep elbows high for rear-delt and posture support.',
      'Avoid leaning back excessively.',
    ],
  },
  {
    id: 'curl',
    name: 'Biceps curl',
    group: 'Arms',
    type: 'weight',
    goal: 14,
    how: [
      'Stand tall with dumbbells at your sides, palms facing forward.',
      'Curl up while keeping upper arms pinned to your torso.',
      'Lower slowly to full arm extension.',
    ],
    tips: [
      'Control the eccentric lowering phase.',
      'Avoid swinging shoulders forward.',
    ],
  },
  {
    id: 'tricep',
    name: 'Triceps dip',
    group: 'Arms',
    type: 'reps',
    goal: 15,
    how: [
      'Support bodyweight on parallel bars or a sturdy bench.',
      'Lower until upper arms reach parallel to the floor.',
      'Press through palms to full lockout.',
    ],
    tips: [
      'Stay upright to bias triceps over chest.',
      'Stop immediately if you feel front-shoulder pinching.',
    ],
  },
  {
    id: 'squat',
    name: 'Squat',
    group: 'Legs',
    type: 'weight',
    goal: 60,
    how: [
      'Set feet shoulder-width apart with toes angled slightly out.',
      'Sit hips back and down, knees tracking over toes, chest tall.',
      'Drive through your mid-foot to return to standing.',
    ],
    tips: [
      'Brace core before descending and exhale smoothly on ascent.',
      'Adjust stance width to match your hip anatomy.',
    ],
  },
  {
    id: 'lunge',
    name: 'Lunge',
    group: 'Legs',
    type: 'reps',
    goal: 14,
    how: [
      'Step forward into a balanced stride with torso upright.',
      'Lower until both knees reach around 90 degrees.',
      'Push through your front heel back to standing.',
    ],
    tips: [
      'Keep front knee stacked cleanly over the ankle.',
      'Alternate legs each rep.',
    ],
  },
  {
    id: 'rdl',
    name: 'Romanian deadlift',
    group: 'Legs',
    type: 'weight',
    goal: 50,
    how: [
      'Hold weight at hip height with soft, unlocked knees.',
      'Push hips straight back while sliding weight down your thighs.',
      'Drive hips forward once you feel a deep hamstring stretch.',
    ],
    tips: [
      'Keep spine neutral — never round the lower back.',
      'Stop the descent when hips stop moving backward.',
    ],
  },
  {
    id: 'glute',
    name: 'Glute bridge',
    group: 'Legs',
    type: 'reps',
    goal: 20,
    how: [
      'Lie on your back with knees bent and feet planted near hips.',
      'Drive through heels to lift hips until shoulders-to-knees align.',
      'Squeeze glutes at the top, then lower smoothly.',
    ],
    tips: [
      'Keep ribs tucked so the lower back does not hyperextend.',
      'Pause 2 seconds at peak contraction.',
    ],
  },
  {
    id: 'plank',
    name: 'Plank',
    group: 'Planks',
    type: 'time',
    goal: 2,
    how: [
      'Rest on forearms with elbows directly beneath shoulders.',
      'Form a straight rigid line from head through heels.',
      'Hold steady while breathing smoothly through the nose.',
    ],
    tips: [
      'Tuck pelvis slightly to engage deep abs.',
      'Stop when form sags rather than pushing sloppy seconds.',
    ],
  },
  {
    id: 'deadbug',
    name: 'Dead bug',
    group: 'Core',
    type: 'reps',
    goal: 16,
    how: [
      'Lie on your back, arms reaching skyward and knees at 90 degrees.',
      'Slowly extend opposite arm and leg toward the floor while pressing lower back flat.',
      'Return to center and alternate sides.',
    ],
    tips: [
      'Exhale fully during extension to keep ribs anchored.',
      'Move slowly for maximum core tension.',
    ],
  },
  {
    id: 'run',
    name: 'Running',
    group: 'Cardio',
    type: 'distance',
    goal: 5,
    how: [
      'Begin with 5 minutes of easy warm-up pacing.',
      'Settle into a rhythmic conversational stride.',
      'Cool down with 3–5 minutes of brisk walking.',
    ],
    tips: [
      'Quick, light cadence reduces impact on knees.',
      'Increase weekly mileage gradually (~10% per week).',
    ],
  },
  {
    id: 'walk',
    name: 'Walking',
    group: 'Cardio',
    type: 'distance',
    goal: 4,
    how: [
      'Stand tall with relaxed shoulders and natural arm swing.',
      'Maintain a brisk pace that gently elevates breathing.',
      'Stay steady rather than sprinting and stopping.',
    ],
    tips: [
      'Post-meal 15-minute walks work wonders for energy.',
      'Choose supportive footwear.',
    ],
  },
  {
    id: 'cycle',
    name: 'Cycling',
    group: 'Cardio',
    type: 'distance',
    goal: 15,
    how: [
      'Adjust saddle height so your knee stays slightly bent at the bottom stroke.',
      'Hold a smooth cadence between 80–90 rpm.',
      'Keep hands relaxed on the bars and shoulders away from ears.',
    ],
    tips: [
      'Shift gears early on inclines to maintain rhythm.',
      'Hydrate regularly on longer sessions.',
    ],
  },
  {
    id: 'jump',
    name: 'Jump rope',
    group: 'Cardio',
    type: 'time',
    goal: 10,
    how: [
      'Keep elbows close to your ribs and turn the rope from the wrists.',
      'Jump only high enough to clear the cord, landing softly on balls of feet.',
      'Maintain a relaxed, repeatable rhythm.',
    ],
    tips: [
      'Quiet landings protect your calves and shins.',
      'Work in 60-second intervals if building endurance.',
    ],
  },
  {
    id: 'burpee',
    name: 'Burpees',
    group: 'Full body',
    type: 'reps',
    goal: 15,
    how: [
      'Squat down, place hands on the floor, and jump or step feet back into plank.',
      'Keep hips tight, jump feet back forward, and rise into a tall reach or jump.',
      'Land softly straight into the next rep.',
    ],
    tips: [
      'Step back instead of jumping for low-impact conditioning.',
      'Pace breathing smoothly across sets.',
    ],
  },
  {
    id: 'kbswing',
    name: 'Kettlebell swing',
    group: 'Full body',
    type: 'reps',
    goal: 20,
    how: [
      'Hinge at hips with flat back and hike the kettlebell between thighs.',
      'Snap hips forward explosively to float the bell to chest height.',
      'Let gravity guide the bell back into the hip hinge.',
    ],
    tips: [
      'Arms stay relaxed like ropes; hips generate all power.',
      'Stand tall and brace core at the top of every swing.',
    ],
  },
  {
    id: 'airsquat',
    name: 'Air squat',
    group: 'Home',
    type: 'reps',
    goal: 25,
    how: [
      'Stand shoulder-width apart with arms reaching forward for counterbalance.',
      'Lower hips down and back until thighs are parallel to the floor.',
      'Drive evenly through heels and midfoot back to standing.',
    ],
    tips: [
      'Keep knees tracking over second and third toes.',
      'Slow 3-second descents heighten muscle engagement.',
    ],
  },
  {
    id: 'birddog',
    name: 'Bird dog',
    group: 'Home',
    type: 'reps',
    goal: 16,
    how: [
      'Start on hands and knees with neutral spine.',
      'Extend opposite arm and leg until both are parallel to the floor.',
      'Hold briefly with square hips, return, and switch.',
    ],
    tips: [
      'Avoid rotating hips or flaring lower ribs.',
      'Reach long rather than lifting high.',
    ],
  },
  {
    id: 'hollow',
    name: 'Hollow hold',
    group: 'Home',
    type: 'time',
    goal: 1,
    how: [
      'Lie flat on your back with lower back firmly pressed into the floor.',
      'Lift shoulder blades and straight legs slightly off the ground.',
      'Hold the curved banana shape while breathing steadily.',
    ],
    tips: [
      'Bend knees slightly if your lower back lifts off the mat.',
      'Quality tension beats duration.',
    ],
  },
];

export const HIIT_PRESETS: { name: string; cfg: HIITConfig }[] = [
  { name: 'Tabata', cfg: { w: 20, r: 10, rounds: 8, prep: 10 } },
  { name: '30 / 30', cfg: { w: 30, r: 30, rounds: 10, prep: 10 } },
  { name: '40 / 20', cfg: { w: 40, r: 20, rounds: 8, prep: 10 } },
  { name: '45 / 15', cfg: { w: 45, r: 15, rounds: 10, prep: 10 } },
  { name: 'EMOM 60', cfg: { w: 60, r: 0, rounds: 10, prep: 5 } },
];

export const DEFAULT_SETTINGS: AppSettings = {
  uname: '',
  theme: 'light',
  palette: 'mono',
  font: 'oswald',
  density: 'default',
  greyscale: false,
  paperGrain: false,
  jrListStyle: 'list',
  vacFrom: '',
  vacUntil: '',
  wkHabitId: '',
  restSec: 90,
  hiit: { w: 20, r: 10, rounds: 8, prep: 10 },
  milesAwarded: {},
  recapHiddenWeek: '',
  lastFreezeGrantMonth: monthKey(new Date()),
  variation3Applied: true,
};

export const DEFAULT_EXERCISES: Exercise[] = [
  { id: 'ex_pushup', name: 'Push-ups', group: 'Chest', mtype: 'reps', unit: 'reps', sets: true, goal: 30, active: true, created: Date.now(), lib: 'pushup' },
  { id: 'ex_squat', name: 'Air squat', group: 'Home', mtype: 'reps', unit: 'reps', sets: true, goal: 25, active: true, created: Date.now(), lib: 'airsquat' },
  { id: 'ex_plank', name: 'Plank', group: 'Planks', mtype: 'time', unit: 'min', sets: false, goal: 2, active: true, created: Date.now(), lib: 'plank' },
  { id: 'ex_run', name: 'Running', group: 'Cardio', mtype: 'distance', unit: 'km', sets: false, goal: 5, active: true, created: Date.now(), lib: 'run' },
];

export function createEmptyState(): AppState {
  return {
    habits: [],
    timers: {},
    mood: {},
    moodNotes: {},
    jr: [],
    jrBooks: [...DEFAULT_NOTEBOOKS],
    jrDraft: null,
    exs: [...DEFAULT_EXERCISES],
    wlog: [],
    trash: [],
    set: { ...DEFAULT_SETTINGS },
    mtime: Date.now(),
  };
}

export function createStarterDemoState(): AppState {
  const now = new Date();
  const t = todayStr();
  const startIso = fmtDate(addDays(now, -21));

  const h1Done: Record<string, number> = {};
  const h2Done: Record<string, number> = {};
  const h3Done: Record<string, number> = {};
  const h4Done: Record<string, number> = {};
  const moodMap: Record<string, number> = {};
  const moodNotes: Record<string, string> = {};

  for (let i = 14; i >= 1; i--) {
    const d = fmtDate(addDays(now, -i));
    if (i !== 5) h1Done[d] = 1;
    if (i % 3 !== 0) h2Done[d] = 8;
    if (i !== 9 && i !== 4) h3Done[d] = 15;
    if (i % 2 === 0) h4Done[d] = 1;
    moodMap[d] = i % 4 === 0 ? 0 : i % 3 === 0 ? 2 : i % 5 === 0 ? 4 : 1;
    if (i === 1) moodNotes[d] = 'Good sleep';
    if (i === 2) moodNotes[d] = 'Workout';
  }

  const wlogs = [1, 3, 6, 8, 11].map((ago, idx) => {
    const d = fmtDate(addDays(now, -ago));
    return {
      id: `wl_demo_${idx}`,
      exId: idx % 2 === 0 ? 'ex_pushup' : 'ex_squat',
      d,
      sets: idx % 2 === 0 ? [15, 14, 12] : [20, 20, 15],
      durationSec: 1620,
      ts: addDays(now, -ago).getTime(),
    };
  });

  const journalEntries = [
    {
      id: 'jr_demo_1',
      date: fmtDate(addDays(now, -1)),
      time: '21:15',
      title: 'Quiet evening reset',
      body: 'Kept my morning meditation streak alive even though the afternoon felt packed. Twenty minutes of brisk walking cleared my head completely before dinner.',
      notebookId: 'nb_daily',
      mood: 2,
      tags: ['calm', 'evening'],
      location: 'Home',
      favorite: true,
      photos: [],
      createdAt: addDays(now, -1).getTime(),
      updatedAt: addDays(now, -1).getTime(),
    },
    {
      id: 'jr_demo_2',
      date: fmtDate(addDays(now, -3)),
      time: '08:30',
      title: 'Morning training & clarity',
      body: 'Three clean sets of push-ups and air squats before opening my laptop. Starting with physical momentum makes the entire morning feel intentional.',
      notebookId: 'nb_reflect',
      mood: 0,
      tags: ['fitness', 'morning'],
      location: '',
      favorite: false,
      photos: [],
      createdAt: addDays(now, -3).getTime(),
      updatedAt: addDays(now, -3).getTime(),
    },
    {
      id: 'jr_demo_3',
      date: fmtDate(addDays(now, -6)),
      time: '20:40',
      title: 'Small things worth keeping',
      body: '1. Fresh coffee in the morning sun.\n2. Finishing 20 pages of reading before sleep.\n3. Feeling stronger after staying consistent all week.',
      notebookId: 'nb_gratitude',
      mood: 1,
      tags: ['gratitude'],
      location: '',
      favorite: true,
      photos: [],
      createdAt: addDays(now, -6).getTime(),
      updatedAt: addDays(now, -6).getTime(),
    },
  ];

  return {
    habits: [
      {
        id: 'hb_meditate',
        name: 'Morning meditation',
        emoji: '🧘',
        color: '#8B5CF6',
        cat: 'Mind',
        notes: 'Sit quietly for 10 minutes right after waking up.',
        quote: 'Calmness is a practice, not an accident.',
        type: 'time',
        target: 10,
        unit: 'min',
        sched: { kind: 'daily', dows: [1, 2, 3, 4, 5, 6, 0], x: 2, quota: 3 },
        section: 'morning',
        remTimes: ['07:30'],
        created: startIso,
        start: startIso,
        end: '',
        done: h3Done,
        frozen: {},
        dnotes: {},
        fz: 2,
        arch: false,
        archAt: '',
      },
      {
        id: 'hb_water',
        name: 'Drink water',
        emoji: '💧',
        color: '#3B82F6',
        cat: 'Health',
        notes: 'Keep a glass on the desk throughout the day.',
        quote: '',
        type: 'count',
        target: 8,
        unit: 'cups',
        sched: { kind: 'daily', dows: [1, 2, 3, 4, 5, 6, 0], x: 2, quota: 3 },
        section: 'any',
        remTimes: ['11:00', '16:00'],
        created: startIso,
        start: startIso,
        end: '',
        done: h2Done,
        frozen: {},
        dnotes: {},
        fz: 1,
        arch: false,
        archAt: '',
      },
      {
        id: 'hb_train',
        name: 'Strength or cardio',
        emoji: '💪',
        color: '#F59E0B',
        cat: 'Fitness',
        notes: 'Links automatically when a workout is logged.',
        quote: '',
        type: 'check',
        target: 1,
        unit: '',
        sched: { kind: 'wquota', dows: [1, 3, 5], x: 2, quota: 4 },
        section: 'any',
        remTimes: ['18:00'],
        created: startIso,
        start: startIso,
        end: '',
        done: h4Done,
        frozen: {},
        dnotes: {},
        fz: 2,
        arch: false,
        archAt: '',
      },
      {
        id: 'hb_read',
        name: 'Evening reading',
        emoji: '📚',
        color: '#10B981',
        cat: 'Study',
        notes: 'Read 15 pages away from screens before bed.',
        quote: '',
        type: 'check',
        target: 1,
        unit: '',
        sched: { kind: 'daily', dows: [1, 2, 3, 4, 5, 6, 0], x: 2, quota: 3 },
        section: 'evening',
        remTimes: ['21:30'],
        created: startIso,
        start: startIso,
        end: '',
        done: h1Done,
        frozen: {},
        dnotes: { [t]: '' },
        fz: 2,
        arch: false,
        archAt: '',
      },
    ],
    timers: {},
    mood: moodMap,
    moodNotes,
    jr: journalEntries,
    jrBooks: [...DEFAULT_NOTEBOOKS],
    jrDraft: null,
    exs: [...DEFAULT_EXERCISES],
    wlog: wlogs,
    trash: [],
    set: {
      ...DEFAULT_SETTINGS,
      wkHabitId: 'hb_train',
    },
    mtime: Date.now(),
  };
}
