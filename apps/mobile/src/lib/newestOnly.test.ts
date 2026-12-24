import { describe, expect, it } from "vitest";
import { newestOnly, requestCounter } from "./newestOnly";

const later = <T>() => {
  let answer!: (v: T) => void;
  let refuse!: (e: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    answer = res;
    refuse = rej;
  });
  return { promise, answer, refuse };
};

function page() {
  const seen: string[] = [];
  const ask = newestOnly();
  const search = (load: Promise<string>) =>
    ask(
      () => load,
      (v) => seen.push(v),
      () => seen.push("failed"),
    );
  return { seen, search };
}

describe("newestOnly", () => {
  it("given an older answer landing after a newer one > then the newer one stays", async () => {
    const { seen, search } = page();
    const old = later<string>();
    const now = later<string>();
    const first = search(old.promise);
    const second = search(now.promise);
    now.answer("1กก 1234");
    await second;
    old.answer("1กก");
    await first;
    expect(seen).toEqual(["1กก 1234"]);
  });

  it("given an older request failing late > then the newer answer is not called failed", async () => {
    const { seen, search } = page();
    const old = later<string>();
    const first = search(old.promise);
    await search(Promise.resolve("new"));
    old.refuse(new Error("late"));
    await first;
    expect(seen).toEqual(["new"]);
  });

  it("given the newest one fails > then it says so", async () => {
    const { seen, search } = page();
    await search(Promise.reject(new Error("down")));
    expect(seen).toEqual(["failed"]);
  });
});

describe("requestCounter", () => {
  it("given August is asked after July > then July's late answer is not the newest", () => {
    const ask = requestCounter();
    const july = ask();
    expect(july()).toBe(true);
    const august = ask();
    expect(july()).toBe(false);
    expect(august()).toBe(true);
  });
});
