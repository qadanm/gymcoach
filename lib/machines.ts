export const stations = [
  [
    'Leg press',
    'Horizontal leg press',
    'QUADS',
    'Keep your hips against the pad and knees in line with your toes.',
  ],
  [
    'Chest press',
    'Converging chest press',
    'CHEST',
    'Set the handles near mid-chest. Keep your back supported.',
  ],
  [
    'Lat pulldown',
    'Neutral-grip pulldown',
    'BACK_WIDTH',
    'Secure the thigh pad and pull toward your upper chest.',
    'Secure the thigh pad and use the parallel handles.',
  ],
  [
    'Seated row',
    'Chest-supported row',
    'BACK_THICKNESS',
    'Reach comfortably and draw your elbows back without rocking.',
  ],
  [
    'Seated leg curl',
    'Lying leg curl',
    'HAMSTRINGS',
    'Line up your knees with the pivot and place the roller above your heels.',
  ],
  [
    'Shoulder press',
    'Neutral-grip shoulder press',
    'SHOULDERS_FRONT',
    'Start at shoulder height and keep your back against the pad.',
  ],
  [
    'Biceps curl',
    'Cable curl',
    'BICEPS',
    'Align your elbows with the pivot and keep your upper arms still.',
    'Use a low pulley and keep your elbows by your sides.',
  ],
  [
    'Triceps extension',
    'Cable pushdown',
    'TRICEPS',
    'Align your elbows with the pivot and keep your shoulders relaxed.',
    'Use a high pulley and keep elbows close to your sides.',
  ],
] as const;
export const names = stations.flatMap((s) => [s[0], s[1]] as string[]);
export const mile = 1609.344;
export const pound = 0.45359237;
export type Lift = { name: string; lb: number; reps: number; easy: boolean; at: number };
export function suggestion(history: Lift[], step: number) {
  const last = history.at(-1);
  if (!last) return null;
  const up =
    history.length === 2 &&
    history.every((x) => x.easy && x.reps >= 12 && x.lb === last.lb) &&
    step > 0 &&
    step <= last.lb * 0.1;
  return { lb: +(last.lb + (up ? step : 0)).toFixed(2), up };
}
export function localDay(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function week(d: Date) {
  return Array.from({ length: 7 }, (_, i) =>
    localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + i)),
  );
}
export function complete(sets: Lift[]) {
  return stations.every(([a, b]) => sets.filter((x) => x.name === a || x.name === b).length === 2);
}
