import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { names, pound, mile } from '@/lib/machines';
import Tracker from './tracker';

export default async function Machines() {
  const { userId } = await requireSession();
  const [sessions, mass, waist] = await Promise.all([
    db.session.findMany({
      where: {
        userId,
        finishedAt: { not: null },
        OR: [
          { importKey: { startsWith: 'machines:' } },
          {
            startedAt: { gte: new Date(Date.now() - 9 * 86400000) },
            sets: { some: { exercise: { name: 'Walking', category: 'CARDIO' } } },
          },
        ],
      },
      orderBy: { startedAt: 'desc' },
      select: {
        startedAt: true,
        importKey: true,
        sets: {
          orderBy: { completedAt: 'asc' },
          select: {
            weight: true,
            reps: true,
            completedAt: true,
            notes: true,
            distanceM: true,
            exercise: { select: { name: true, category: true } },
          },
        },
      },
    }),
    db.bodyweightEntry.findMany({ where: { userId }, orderBy: { measuredAt: 'desc' }, take: 30 }),
    db.bodyMeasurement.findMany({
      where: { userId, site: 'WAIST' },
      orderBy: { measuredAt: 'desc' },
      take: 30,
    }),
  ]);
  return (
    <Tracker
      key={userId}
      userId={userId}
      sessions={sessions.map((s) => ({
        day: s.startedAt.getTime(),
        key: s.importKey,
        miles: s.sets.reduce(
          (n, x) => n + (x.exercise.name === 'Walking' ? (x.distanceM ?? 0) / mile : 0),
          0,
        ),
        sets: s.sets
          .filter((x) => names.includes(x.exercise.name) && x.exercise.category !== 'CARDIO')
          .map((x) => ({
            name: x.exercise.name,
            lb: +(x.weight / pound).toFixed(2),
            reps: x.reps,
            easy: x.notes === 'Two or more reps left',
            at: x.completedAt.getTime(),
          })),
      }))}
      mass={mass.map((x) => [x.measuredAt.getTime(), x.weightKg / pound])}
      waist={waist.map((x) => [x.measuredAt.getTime(), x.valueCm / 2.54])}
    />
  );
}
