/**
 * The app can be open in two tabs of one browser, sharing what is saved there. The browser's own
 * locks let one tab at a time do a job; where there are none (a phone build, an old browser) the job
 * simply runs.
 */
interface Locks {
  request<T>(
    name: string,
    options: { ifAvailable?: boolean; signal?: AbortSignal },
    run: (lock: unknown) => Promise<T>,
  ): Promise<T>;
}

const browserLocks = (): Locks | null =>
  (globalThis.navigator as unknown as { locks?: Locks } | undefined)?.locks ?? null;

/** Runs the job when no other tab is running it; waits its turn otherwise. */
export async function inTurn<T>(
  name: string,
  run: () => Promise<T>,
  locks: Locks | null = browserLocks(),
): Promise<T> {
  if (!locks) return run();
  let started = false;
  try {
    return await locks.request(name, {}, () => {
      started = true;
      return run();
    });
  } catch (e) {
    // The browser would not give a lock at all (private mode, a closing page): the job still runs.
    if (started) throw e;
    return run();
  }
}

/** Runs the job unless another tab is already doing it; says whether it ran. */
export async function unlessBusy(
  name: string,
  run: () => Promise<void>,
  locks: Locks | null = browserLocks(),
): Promise<boolean> {
  if (!locks) {
    await run();
    return true;
  }
  return locks.request(name, { ifAvailable: true }, async (lock) => {
    if (!lock) return false;
    await run();
    return true;
  });
}

/**
 * Takes the name for as long as this tab is open. False when another tab still has it after
 * `waitMs` (a tab being reloaded lets go of its own a moment later, so it is worth a short wait).
 */
export function keepForThisTab(
  name: string,
  waitMs: number,
  locks: Locks | null = browserLocks(),
): Promise<boolean> {
  if (!locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), waitMs);
    locks
      .request(name, { signal: stop.signal }, () => {
        clearTimeout(timer);
        resolve(true);
        return new Promise<never>(() => undefined); // held until the tab closes
      })
      .catch(() => resolve(false));
  });
}
