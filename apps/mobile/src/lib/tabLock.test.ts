import { describe, expect, it } from "vitest";
import { inTurn, keepForThisTab, unlessBusy } from "./tabLock";

/** The browser's lock manager, as much of it as the app uses. */
function fakeLocks() {
  const held = new Map<string, Promise<unknown>>();
  return {
    async request<T>(
      name: string,
      o: { ifAvailable?: boolean; signal?: AbortSignal },
      run: (lock: unknown) => Promise<T>,
    ): Promise<T> {
      if (held.has(name) && o.ifAvailable) return run(null);
      while (held.has(name)) {
        const aborted = new Promise<never>((_, no) =>
          o.signal?.addEventListener("abort", () => no(new Error("aborted"))),
        );
        await Promise.race([held.get(name), aborted]);
      }
      const job = run({ name });
      held.set(name, job);
      return job.finally(() => held.delete(name));
    },
  };
}

describe("two tabs of one browser", () => {
  it("given the browser refuses to give a lock > the job still runs, once", async () => {
    let ran = 0;
    const refuses = { request: () => Promise.reject(new Error("SecurityError")) };
    expect(await inTurn("q", async () => ++ran, refuses)).toBe(1);
  });

  it("given the job itself fails > it is not run again", async () => {
    let ran = 0;
    const fails = async () => {
      ran += 1;
      throw new Error("no");
    };
    await expect(inTurn("q", fails, fakeLocks())).rejects.toThrow("no");
    expect(ran).toBe(1);
  });

  it("given one tab sending > the other does not send too", async () => {
    const locks = fakeLocks();
    let finish = () => {};
    let ran = 0;
    const first = unlessBusy(
      "send",
      () => {
        ran += 1;
        return new Promise<void>((ok) => (finish = ok));
      },
      locks,
    );
    expect(await unlessBusy("send", async () => void (ran += 1), locks)).toBe(false);
    finish();
    expect(await first).toBe(true);
    expect(ran).toBe(1);
  });

  it("given two saves at once > the second starts after the first ends", async () => {
    const locks = fakeLocks();
    const said: string[] = [];
    const save = (n: string) => async () => {
      said.push(`${n} in`);
      await Promise.resolve();
      said.push(`${n} out`);
    };
    await Promise.all([inTurn("q", save("a"), locks), inTurn("q", save("b"), locks)]);
    expect(said).toEqual(["a in", "a out", "b in", "b out"]);
  });

  it("given a name one tab keeps > the next tab is told no after a short wait", async () => {
    const locks = fakeLocks();
    expect(await keepForThisTab("bill", 5, locks)).toBe(true);
    expect(await keepForThisTab("bill", 5, locks)).toBe(false);
  });

  it("given a browser without locks > the job just runs", async () => {
    let ran = 0;
    await inTurn("q", async () => void (ran += 1), null);
    expect(await unlessBusy("q", async () => void (ran += 1), null)).toBe(true);
    expect(await keepForThisTab("q", 5, null)).toBe(true);
    expect(ran).toBe(2);
  });
});
