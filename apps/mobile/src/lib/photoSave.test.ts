import { describe, expect, it } from "vitest";
import { photoSaver, type FormPhoto } from "./photoSave";

function album(start: string[] = []) {
  let there = [...start];
  let n = 0;
  const fail = { before: 0, lost: false };
  const calls = {
    upload: async () => {
      if (fail.before > 0 && --fail.before === 0) throw new Error("HTTP 500");
      const id = `s${++n}`;
      there.push(id);
      if (fail.lost) {
        fail.lost = false;
        throw new TypeError("Load failed");
      }
      return id;
    },
    remove: async (id: string) => void (there = there.filter((x) => x !== id)),
    order: async (ids: readonly string[]) => void (there = [...ids]),
    list: async () => [...there],
  };
  return { calls, fail, there: () => there };
}
const pick = (id: string): FormPhoto => ({ kind: "new", id });
const kept = (id: string): FormPhoto => ({ kind: "saved", id });

describe("a form's photos, saved again after a failure", () => {
  it("given the second of two uploads failed > tapping again leaves two photos, not three", async () => {
    const a = album();
    const photos = photoSaver(a.calls, []);
    a.fail.before = 2;
    await expect(photos.save([pick("a"), pick("b")])).rejects.toThrow();
    await photos.save([pick("a"), pick("b")]);
    expect(a.there()).toEqual(["s1", "s2"]);
  });

  it("given an upload whose answer was lost > it is found there, not sent again", async () => {
    const a = album(["old"]);
    const photos = photoSaver(a.calls, ["old"]);
    a.fail.lost = true;
    await expect(photos.save([kept("old"), pick("a")])).rejects.toThrow();
    await photos.save([pick("a"), kept("old")]);
    expect(a.there()).toEqual(["s1", "old"]);
  });

  it("given a photo uploaded, then taken off before the next tap > it goes from the shop too", async () => {
    const a = album(["old"]);
    const photos = photoSaver(a.calls, ["old"]);
    await photos.save([kept("old"), pick("a")]);
    await photos.save([kept("old")]);
    expect(a.there()).toEqual(["old"]);
  });
});
