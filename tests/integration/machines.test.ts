import { it, expect, vi } from 'vitest';
import { db } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { POST } from '@/app/api/machines/route';
import { stations } from '@/lib/machines';
vi.mock('@/lib/auth', () => ({ getCurrentUserId: vi.fn() }));
async function account() {
  const u = await db.user.create({
    data: { email: 'fixture@example.invalid', passwordHash: 'fixture' },
  });
  vi.mocked(getCurrentUserId).mockResolvedValue(u.id);
  return u.id;
}
function post(user: string, body: unknown) {
  return POST(
    new Request('http://localhost/api/machines', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-account': user },
      body: JSON.stringify(body),
    }),
  );
}
const walk = { kind: 'walk', miles: 1, minutes: 20, id: crypto.randomUUID() };
it('rejects stale accounts and unauthenticated requests', async () => {
  await account();
  expect((await post('wrong', walk)).status).toBe(403);
  vi.mocked(getCurrentUserId).mockResolvedValue(null);
  expect((await post('wrong', walk)).status).toBe(401);
});
it('replays a saved walk without counting twice', async () => {
  const id = await account();
  for (let i = 0; i < 2; i++) expect((await post(id, walk)).ok).toBe(true);
  const sets = await db.set.findMany();
  expect(sets).toHaveLength(1);
  expect(sets[0]?.distanceM).toBeCloseTo(1609.344, 3);
  expect(sets[0]?.durationSec).toBe(1200);
});
it('stores 16 sets and eight exercise links in standard history', async () => {
  const id = await account();
  const sets = stations.flatMap((s) =>
    [0, 1].map(() => ({ name: s[0], lb: 50, reps: 10, easy: false, at: Date.now() })),
  );
  expect((await post(id, { kind: 'lift', id: crypto.randomUUID(), sets })).ok).toBe(true);
  expect(await db.sessionExercise.count()).toBe(8);
  expect(await db.set.count()).toBe(16);
  expect((await db.set.findFirst())?.weight).toBeCloseTo(22.6796185, 5);
});
it('rolls back mixed variants of a single station', async () => {
  const id = await account();
  const sets = stations[0]
    .slice(0, 2)
    .map((name) => ({ name, lb: 50, reps: 10, easy: true, at: Date.now() }));
  expect((await post(id, { kind: 'lift', id: crypto.randomUUID(), sets })).status).toBe(400);
  expect(await db.session.count()).toBe(0);
});
