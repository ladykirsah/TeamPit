import { orderChanged } from "./photoOrder";

/** A photo on a form: one already saved, or one picked here that goes up on บันทึก. */
export interface FormPhoto {
  kind: "saved" | "new";
  id: string;
}

export interface PhotoCalls<P extends FormPhoto> {
  /** Gives back the photo's id on the server. */
  upload: (photo: P) => Promise<string>;
  /** A photo already gone counts as removed. */
  remove: (id: string) => Promise<void>;
  order: (ids: readonly string[]) => Promise<void>;
  /** The product's photos as the server has them now, in order. */
  list: () => Promise<string[]>;
}

/**
 * One form's photos: the removed ones go, the new ones go up in the order they were picked, then all
 * are put in the order on screen. บันทึก tapped again after a failure goes on where it stopped, so
 * no photo is there twice (audit, 24 Dec 2026).
 */
export function photoSaver<P extends FormPhoto>(calls: PhotoCalls<P>, stored: readonly string[]) {
  /** What the server holds, in its order. */
  let there = [...stored];
  /** A picked photo's id on the server, once it is up. */
  const sent = new Map<string, string>();
  let unsure: string | null = null;

  return {
    async save(photos: readonly P[]): Promise<void> {
      if (unsure !== null) {
        // The last upload's answer was lost. A photo there that nobody here knows is that one.
        const now = await calls.list();
        const extra = now.find((id) => !there.includes(id));
        if (extra) sent.set(unsure, extra);
        there = now;
        unsure = null;
      }
      const wanted = new Set(photos.map((p) => sent.get(p.id) ?? p.id));
      for (const id of there.filter((x) => !wanted.has(x))) {
        await calls.remove(id);
        there = there.filter((x) => x !== id);
      }
      for (const p of photos) {
        if (p.kind !== "new" || sent.has(p.id)) continue;
        unsure = p.id;
        const id = await calls.upload(p);
        unsure = null;
        sent.set(p.id, id);
        there.push(id);
      }
      const ids = photos.map((p) => sent.get(p.id) ?? p.id);
      if (orderChanged(there, ids)) {
        await calls.order(ids);
        there = ids;
      }
    },
  };
}
