import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chosenFile } from "./pickFile";

function chooser() {
  const on: Record<string, () => void> = {};
  const box = {
    files: null as File[] | null,
    addEventListener: (name: string, then: () => void) => void (on[name] = then),
    click: vi.fn(),
  };
  const win = { addEventListener: box.addEventListener };
  return { box, win, say: (name: string) => on[name]?.() };
}

describe("choosing a file", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("given a photo that takes 20 seconds to arrive > it is still taken", async () => {
    const { box, win, say } = chooser();
    const picked = chosenFile(box, win);
    say("focus");
    await vi.advanceTimersByTimeAsync(20_000);
    const photo = new File(["x"], "a.jpg");
    box.files = [photo];
    say("change");
    expect(await picked).toBe(photo);
  });

  it("given the chooser closed without a file > null at once", async () => {
    const { box, win, say } = chooser();
    const picked = chosenFile(box, win);
    say("cancel");
    expect(await picked).toBeNull();
  });

  it("given an old browser that says nothing > null in the end, never waiting for ever", async () => {
    const { box, win, say } = chooser();
    const picked = chosenFile(box, win);
    say("focus");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await picked).toBeNull();
  });
});
