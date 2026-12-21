import { z } from 'zod';
import { ApiError, handleApiError, parseJsonBody, requireApiUserId } from '@/lib/api';
import { db } from '@/lib/db';
import { names, stations, pound, mile } from '@/lib/machines';

const input = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('walk'),
    id: z.string().uuid(),
    miles: z.number().positive().max(100),
    minutes: z.number().positive().max(1440),
  }),
  z.object({
    kind: z.literal('lift'),
    id: z.string().uuid(),
    sets: z
      .array(
        z.object({
          name: z.string().refine((n) => names.includes(n)),
          lb: z.number().positive().max(1102),
          reps: z.number().int().min(1).max(100),
          easy: z.boolean(),
          at: z.number().int().positive().max(8640000000000000),
        }),
      )
      .min(1)
      .max(16),
  }),
]);
export async function POST(req: Request) {
  try {
    const userId = await requireApiUserId();
    if (req.headers.get('x-account') !== userId)
      throw new ApiError(403, 'Account changed. Sign in again.');
    const data = await parseJsonBody(req, input);
    const importKey = 'machines:' + data.id;
    const now = Date.now();
    const rows =
      data.kind === 'walk'
        ? [{ name: 'Walking', lb: 0, reps: 1, easy: false, at: now }]
        : data.sets;
    const first = rows[0]!;
    const start = data.kind === 'walk' ? now - data.minutes * 60000 : first.at;
    const result = await db.$transaction(async (tx) => {
      const existing = await tx.session.findUnique({
        where: { userId_importKey: { userId, importKey } },
        select: { id: true },
      });
      if (existing) return existing;
      const order = new Map<number, string>();
      const session = await tx.session.create({
        data: {
          userId,
          importKey,
          freestyle: true,
          startedAt: new Date(start),
          finishedAt: new Date(rows.at(-1)!.at),
          notes: data.kind === 'walk' ? 'Daily walk' : 'Machine day',
        },
      });
      for (const [i, row] of rows.entries()) {
        const { name, at } = row;
        const index = stations.findIndex((s) => s[0] === name || s[1] === name);
        const prior = rows.slice(0, i).filter((x) => x.name === name);
        if (
          prior.length >= 2 ||
          at > now + 300000 ||
          at - start > 86400000 ||
          at < (rows[i - 1]?.at ?? start) ||
          (order.has(index) && order.get(index) !== name)
        )
          throw new ApiError(400, 'Check station and set times.');
        const walk = data.kind === 'walk';
        const exercise = await tx.exercise.upsert({
          where: { userId_name: { userId, name } },
          update: {},
          create: {
            userId,
            name,
            muscleGroup: stations[index]?.[2] ?? 'OTHER',
            category: walk ? 'CARDIO' : [4, 6, 7].includes(index) ? 'ISOLATION' : 'COMPOUND',
            equipmentType: walk ? 'CARDIO' : name.startsWith('Cable') ? 'CABLE' : 'MACHINE',
          },
        });
        if ((exercise.category === 'CARDIO') !== walk)
          throw new ApiError(
            409,
            'An exercise named ' + name + ' has a different type. Rename it first.',
          );
        const ids = { sessionId: session.id, exerciseId: exercise.id };
        if (!order.has(index)) {
          await tx.sessionExercise.create({
            data: {
              ...ids,
              order: order.size,
              targetSets: walk ? 1 : 2,
              targetRepsMin: walk ? 1 : 10,
              targetRepsMax: walk ? 1 : 12,
              targetRIR: 2,
              restSec: 90,
            },
          });
          order.set(index, name);
        }
        await tx.set.create({
          data: {
            ...ids,
            setNumber: prior.length + 1,
            completedAt: new Date(at),
            weight: row.lb * pound,
            reps: row.reps,
            notes: row.easy ? 'Two or more reps left' : null,
            ...(data.kind === 'walk'
              ? {
                  durationSec: Math.max(1, Math.round(data.minutes * 60)),
                  distanceM: data.miles * mile,
                }
              : {}),
          },
        });
      }
      return { id: session.id };
    });
    return Response.json(result);
  } catch (e) {
    return handleApiError(e);
  }
}
