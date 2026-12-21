'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppleHealthImport } from '@/components/settings/apple-health-import';
import { complete, localDay, stations, suggestion, week, pound, type Lift } from '@/lib/machines';
import styles from './tracker.module.css';

type Entry = [number, number];
type Config = { seat?: string; notes?: string; step?: string; photo?: string };
type Draft = { id: string; sets: Lift[]; rest: number; swaps: boolean[]; index: number };
type State = { draft: Draft; config: Record<string, Config> };
type Props = {
  userId: string;
  sessions: { day: number; key: string | null; sets: Lift[]; miles: number }[];
  mass: Entry[];
  waist: Entry[];
};
function fresh(): Draft {
  return { id: crypto.randomUUID(), sets: [], rest: 0, swaps: [], index: 0 };
}
function trend(title: string, values: Entry[], unit: string) {
  const series = values.map((x) => x[1]).reverse();
  const min = Math.min(...series),
    range = Math.max(...series) - min || 1;
  const last = series.at(-1);
  return (
    <div>
      <small>{title}</small>
      <h3>{last ? last.toFixed(1) + ' ' + unit : 'No entries'}</h3>
      {last && series.length > 1 && (
        <>
          <svg viewBox="0 0 150 42" role="img" aria-label={title + ' over time'}>
            <polyline
              points={series
                .map((v, i) => [3 + (i * 144) / (series.length - 1), 38 - (v - min) * 34].join(','))
                .join(' ')}
              stroke="currentColor"
              strokeWidth="2"
              fill="none"
            />
          </svg>
          <small>
            {(last - series[0]!).toFixed(1)} {unit} since{' '}
            {new Date(values.at(-1)![0]).toLocaleDateString()}
          </small>
        </>
      )}
    </div>
  );
}
async function photo(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const c = document.createElement('canvas'),
      scale = Math.min(1, 540 / Math.max(bitmap.width, bitmap.height));
    c.width = bitmap.width * scale;
    c.height = bitmap.height * scale;
    c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.65);
    if (url.length > 125000 || url === 'data:,') throw Error();
    return url;
  } finally {
    bitmap.close();
  }
}
async function send(path: string, body: unknown, user: string) {
  const r = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-account': user },
    body: JSON.stringify(body),
  });
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json'))
    throw Error(
      (await r.json().catch(() => null))?.error ||
        'Could not save. Check your connection and sign-in.',
    );
}
export default function Tracker({ userId, sessions, mass, waist }: Props) {
  const router = useRouter();
  const storage = 'machine-day:' + userId;
  const [state, set] = useState<State>();
  const [now, tick] = useState(0);
  const [message, report] = useState('');
  const [busy, lock] = useState(false);
  const [open, start] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storage);
      const saved: State = raw ? JSON.parse(raw) : { draft: fresh(), config: {} };
      if (sessions.some((s) => s.key === 'machines:' + saved.draft.id)) saved.draft = fresh();
      set(saved);
    } catch {
      report('Device storage is unavailable. Allow site storage and reload.');
    }
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [storage, sessions]);
  if (!state) return <p role="status">{message || 'Opening your plan…'}</p>;
  const { draft, config } = state;
  const { sets, index, swaps } = draft;
  const date = new Date(now),
    today = localDay(date),
    days = week(date);
  const daily = days.map((day) => {
    const items = sessions.filter((s) => localDay(new Date(s.day)) === day);
    return {
      day,
      lift: items.some((s) => complete(s.sets)),
      walk: items.reduce((n, s) => n + s.miles, 0),
    };
  });
  const current = daily.find((d) => d.day === today)!;
  const planned = [1, 3, 5].includes(date.getDay());
  const active = sets.length > 0 || open;
  const station = stations[index]!;
  const nameAt = (i: number) => stations[i]![swaps[i] ? 1 : 0];
  const name = nameAt(index);
  const counts = stations.map((_, i) => sets.filter((x) => x.name === nameAt(i)).length);
  const done = complete(sets);
  const cfg = config[name] ?? {};
  const previous =
    sessions
      .find((s) => s.sets.some((x) => x.name === name))
      ?.sets.filter((x) => x.name === name) ?? [];
  const suggested = suggestion(previous, Number(cfg.step));
  const last = sets.findLast((x) => x.name === name);
  const rest = Math.max(0, Math.ceil((draft.rest - now) / 1000));
  function save(next: State) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      set(next);
      report('');
      return true;
    } catch {
      report('Device storage full. Remove a photo and retry.');
      return false;
    }
  }
  function update(changes: Partial<Draft>) {
    return save({ config, draft: { ...draft, ...changes } });
  }
  function setup(change: Config) {
    save({ draft, config: { ...config, [name]: { ...cfg, ...change } } });
  }
  async function sync(action: () => Promise<void>, success: string) {
    lock(true);
    report('');
    try {
      await action();
      report(success);
      router.refresh();
    } catch (e) {
      report(e instanceof Error ? e.message : 'Save failed. Try again.');
    } finally {
      lock(false);
    }
  }
  function finish() {
    if (
      !done &&
      !confirm(
        'Save this partial workout? It will stay in history but will not count as a full day.',
      )
    )
      return;
    void sync(async () => {
      await send('machines', { kind: 'lift', id: draft.id, sets }, userId);
      update(fresh());
      start(false);
    }, 'Workout saved to history.');
  }
  return (
    <main className={styles.page}>
      <header>
        <small>
          {date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        </small>
        <h1>
          {active
            ? 'Full body'
            : current.lift
              ? 'Workout complete'
              : planned
                ? 'Machine day'
                : 'Walking day'}
        </h1>
        <p>
          {daily.filter((d) => d.lift).length}/3 full workouts ·{' '}
          {daily.filter((d) => d.walk >= 0.99999).length}/7 mile goals
        </p>
        <div className={styles.week}>
          {daily.map((d, i) => (
            <div key={d.day} aria-current={d.day === today ? 'date' : undefined}>
              <b>{'MTWTFSS'[i]}</b>
              <span aria-label={d.lift ? 'Full workout' : 'No full workout'}>
                {d.lift ? '✓' : [0, 2, 4].includes(i) ? '○' : '·'}
              </span>
              <span aria-label={d.walk.toFixed(2) + ' miles'}>{d.walk >= 0.99999 ? '✓' : '○'}</span>
            </div>
          ))}
        </div>
        <small>Top row · Lifting M/W/F &nbsp; Bottom · One mile daily</small>
      </header>
      {message && (
        <p role="status" className={styles.status}>
          {message}
        </p>
      )}
      <fieldset disabled={busy}>
        {!active && (
          <button className={styles.primary} onClick={() => start(true)}>
            {planned && !current.lift ? 'Start full body · 8 machines' : 'Open full body plan'}
          </button>
        )}
        {active && (
          <>
            {rest > 0 && (
              <aside>
                Rest {Math.floor(rest / 60)}:{String(rest % 60).padStart(2, '0')}
                <button onClick={() => update({ rest: draft.rest + 30000 })}>+30s</button>
                <button onClick={() => update({ rest: 0 })}>Skip</button>
              </aside>
            )}
            {!done && (
              <section key={name}>
                <small>
                  Station {index + 1} of 8 · {sets.length}/16 sets logged
                </small>
                <h2>{name}</h2>
                {cfg.photo && <img src={cfg.photo} alt={name + ' setup'} />}
                <p>{swaps[index] && station.length === 5 ? station[4] : station[3]}</p>
                {(cfg.seat || cfg.notes) && (
                  <b>
                    {cfg.seat && 'Seat ' + cfg.seat} {cfg.notes}
                  </b>
                )}
                <details>
                  <summary>Machine photo and settings</summary>
                  <label>
                    Seat position
                    <input
                      maxLength={35}
                      value={cfg.seat ?? ''}
                      onChange={(e) => setup({ seat: e.target.value })}
                    />
                  </label>
                  <label>
                    Adjustments
                    <input
                      value={cfg.notes ?? ''}
                      maxLength={200}
                      placeholder="Pad, handles, machine number"
                      onChange={(e) => setup({ notes: e.target.value })}
                    />
                  </label>
                  <label>
                    Smallest weight increase (lb)
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={cfg.step ?? ''}
                      onChange={(e) => setup({ step: e.target.value })}
                    />
                  </label>
                  <label>
                    Photo from this gym
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        lock(true);
                        try {
                          setup({ photo: await photo(file) });
                        } catch {
                          report('Try a smaller JPEG photo.');
                        } finally {
                          lock(false);
                        }
                      }}
                    />
                  </label>
                  {cfg.photo && (
                    <button onClick={() => setup({ photo: undefined })}>Remove photo</button>
                  )}
                  <small>
                    Settings, photos and unfinished sets stay on this device. Use a private device.
                  </small>
                </details>
                {!last && (
                  <button
                    onClick={() =>
                      update({
                        swaps: stations.map((_, i) => (i === index ? !swaps[i] : !!swaps[i])),
                      })
                    }
                  >
                    Swap to {station[swaps[index] ? 0 : 1]}
                  </button>
                )}
                <hr />
                <p>
                  {previous.length
                    ? 'Last time · ' + previous.map((x) => x.lb + ' lb × ' + x.reps).join(', ')
                    : 'First visit · Choose a comfortable starting weight.'}
                </p>
                {suggested && !last && (
                  <p>
                    {suggested.up
                      ? 'Both sets felt manageable at 12 reps. Try one step up if comfortable.'
                      : 'Repeat your last weight or adjust as needed.'}
                  </p>
                )}
                {last && (
                  <b>
                    Set 1 · {last.lb} lb × {last.reps}
                  </b>
                )}
                <form
                  key={sets.length}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget),
                      at = Date.now();
                    const row = {
                      name,
                      at,
                      lb: Number(data.get('lb')),
                      reps: Number(data.get('reps')),
                      easy: data.has('easy'),
                    };
                    const next = stations
                      .map((_, i) => (index + 1 + i) % 8)
                      .find((i) => i !== index && counts[i]! < 2);
                    update({
                      sets: [...sets, row],
                      rest: at + 90000,
                      index: last ? (next ?? index) : index,
                    });
                  }}
                >
                  <div className={styles.pair}>
                    <label>
                      Weight (lb)
                      <input
                        name="lb"
                        type="number"
                        inputMode="decimal"
                        step=".01"
                        min=".01"
                        max="1102"
                        required
                        defaultValue={last?.lb ?? suggested?.lb}
                      />
                    </label>
                    <label>
                      Reps · aim for 10–12
                      <input
                        name="reps"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="100"
                        required
                        defaultValue={last?.reps ?? previous.at(-1)?.reps ?? 10}
                      />
                    </label>
                  </div>
                  <label>
                    <input name="easy" type="checkbox" /> I had at least 2 reps left
                  </label>
                  <button className={styles.primary}>Log set {last ? 2 : 1} of 2</button>
                </form>
              </section>
            )}
            {sets.length > 0 && (
              <div className={styles.pair}>
                <button
                  onClick={() => {
                    const n = sets.at(-1)!.name;
                    update({
                      sets: sets.slice(0, -1),
                      rest: 0,
                      index: stations.findIndex((s) => s[0] === n || s[1] === n),
                    });
                  }}
                >
                  Undo last set
                </button>
                <button className={done ? styles.primary : ''} onClick={finish}>
                  {done ? 'Finish workout' : 'Finish early'}
                </button>
              </div>
            )}
            <details open={done}>
              <summary>Workout · {counts.filter((n) => n === 2).length}/8 machines</summary>
              {stations.map((_, i) => (
                <button key={i} disabled={counts[i] === 2} onClick={() => update({ index: i })}>
                  {nameAt(i)} · {counts[i]}/2
                </button>
              ))}
            </details>
          </>
        )}
        <section>
          <h2>Daily walk</h2>
          <p>{current.walk.toFixed(2)} / 1 mile</p>
          <progress max="1" value={current.walk} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                d = new FormData(form);
              void sync(async () => {
                await send(
                  'machines',
                  {
                    kind: 'walk',
                    id: crypto.randomUUID(),
                    miles: Number(d.get('miles')),
                    minutes: Number(d.get('minutes')),
                  },
                  userId,
                );
                form.reset();
              }, 'Walk saved.');
            }}
          >
            <div className={styles.pair}>
              <label>
                Miles
                <input
                  name="miles"
                  type="number"
                  step=".01"
                  min=".01"
                  max="100"
                  required
                  inputMode="decimal"
                  defaultValue="1"
                />
              </label>
              <label>
                Minutes
                <input
                  name="minutes"
                  type="number"
                  min="1"
                  max="1440"
                  required
                  inputMode="numeric"
                />
              </label>
            </div>
            <button>Add walk</button>
          </form>
        </section>
        <section>
          <h2>Measurements</h2>
          <div className={styles.pair}>
            {trend('Weight', mass, 'lb')}
            {trend('Waist', waist, 'in')}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                d = new FormData(form),
                v = Number(d.get('value'));
              void sync(async () => {
                if (d.get('metric') === 'weight')
                  await send('bodyweight', { weightKg: v * pound }, userId);
                else await send('measurements', { site: 'WAIST', valueCm: v * 2.54 }, userId);
                form.reset();
              }, 'Measurement saved.');
            }}
          >
            <div className={styles.pair}>
              <select aria-label="Measurement" name="metric">
                <option value="weight">Weight (lb)</option>
                <option value="waist">Waist (in)</option>
              </select>
              <input
                aria-label="Reading"
                type="number"
                name="value"
                required
                step=".01"
                min=".01"
                inputMode="decimal"
              />
            </div>
            <button>Save reading</button>
          </form>
        </section>
        <details>
          <summary>Apple Health</summary>
          <p>
            Import your Health export file for walking workouts and weight. Avoid manually logging
            the same walk. Refresh after importing.
          </p>
          <AppleHealthImport />
          <button onClick={() => router.refresh()}>Refresh progress</button>
        </details>
      </fieldset>
    </main>
  );
}
