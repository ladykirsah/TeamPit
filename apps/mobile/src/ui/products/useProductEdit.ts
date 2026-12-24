import type { Phrase } from "@l-shopee/shared/lang";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/config";
import {
  formFrom,
  stockMoves,
  validateForm,
  type FormErrors,
  type ProductDetail,
  type ProductForm,
} from "@/lib/productEdit";
import {
  codeTakenBy,
  fetchAttributes,
  fetchCarBrands,
  fetchProductDetail,
  imageProblem,
  saveProduct,
  type Attributes,
  type CarBrand,
  type CodeOwner,
} from "@/lib/productsApi";
import { moveItem } from "@/lib/photoOrder";
import { photoSaver } from "@/lib/photoSave";
import { isCodeTaken, partlySaved, productSaver, saveProblem } from "@/lib/productSave";
import { stockSaver, type StockSaver } from "@/lib/stockSave";
import { useAuth } from "../AppProviders";
import { photoPreview, pickPhoto } from "./pickPhoto";
import { photoCalls, stockCalls, storedPhotos } from "./saveCalls";
import { useRights } from "./useRights";

const TOAST_MS = 3500;
const MAX_PHOTOS = 10;

/** A photo on the page: one already saved, or one picked here that goes up on บันทึก. */
export type EditPhoto =
  | { kind: "saved"; id: string; imageKey: string }
  | { kind: "new"; id: string; blob: Blob; uri: string };

export type EditSheet = "brand" | "usage" | "type" | "car" | null;

/**
 * The photos on a product form. ถ่ายรูป / เลือกจากคลังภาพ must run in the tap itself (the browser
 * opens its chooser then); a picked photo waits on the page until บันทึก sends it.
 */
export function usePhotoPicks(showToast: (title: Phrase) => void) {
  const [photos, setPhotos] = useState<EditPhoto[]>([]);
  const nextId = useRef(0);

  const addPhoto = (source: "camera" | "library") => {
    if (photos.length >= MAX_PHOTOS) {
      showToast({ th: "ใส่รูปได้ไม่เกิน 10 รูป", en: "Up to 10 photos" });
      return;
    }
    void pickPhoto(source).then((blob) => {
      if (!blob) return;
      const problem = imageProblem(blob);
      if (problem) return showToast(problem);
      nextId.current += 1;
      setPhotos((all) => [
        ...all,
        { kind: "new", id: `new-${nextId.current}`, blob, uri: photoPreview(blob) },
      ]);
    });
  };

  const removePhoto = (photoId: string) => setPhotos((all) => all.filter((p) => p.id !== photoId));
  /** A picture dragged to another spot (as on Shopee Seller Centre, 8 Dec 2026). */
  const movePhoto = (from: number, to: number) => setPhotos((all) => moveItem(all, from, to));

  return { photos, setPhotos, addPhoto, removePhoto, movePhoto };
}

/**
 * แก้ไขสินค้า's state. Nothing is written until บันทึก — photos included — so ยกเลิก really changes
 * nothing (end card, canvas v194).
 */
export function useProductEdit(id: string) {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const rights = useRights();
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [attrs, setAttrs] = useState<Attributes | null>(null);
  const [cars, setCars] = useState<CarBrand[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [codeOwner, setCodeOwner] = useState<CodeOwner | null>(null);
  const [sheet, setSheet] = useState<EditSheet>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToastState] = useState<{ title: Phrase; detail: Phrase } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** What each part of บันทึก has already done, so tapping it again repeats nothing. */
  const savers = useRef<{
    product: ReturnType<typeof productSaver>;
    stock: StockSaver | null;
    photos: ReturnType<typeof photoSaver<EditPhoto>>;
  } | null>(null);

  const showToast = useCallback((title: Phrase, detail: Phrase = { th: "", en: "" }) => {
    if (timer.current) clearTimeout(timer.current);
    setToastState({ title, detail });
    timer.current = setTimeout(() => setToastState(null), TOAST_MS);
  }, []);
  const { photos, setPhotos, addPhoto, removePhoto, movePhoto } = usePhotoPicks(showToast);

  useEffect(() => {
    if (!token || !id) return;
    let live = true;
    Promise.all([
      fetchProductDetail(fetch, API_BASE, token, id),
      fetchAttributes(fetch, API_BASE, token),
      fetchCarBrands(fetch, API_BASE, token),
    ])
      .then(([d, lists, brands]) => {
        if (!live) return;
        if (!d) return setFailed(true);
        setDetail(d);
        setForm(formFrom(d));
        savers.current = {
          product: productSaver(
            {
              save: (body) => saveProduct(fetch, API_BASE, token, body),
              reload: () => fetchProductDetail(fetch, API_BASE, token, id),
            },
            d,
            rights,
          ),
          // A product with sizes keeps its stock on each size, not here.
          stock:
            d.variantId && !d.choices?.length
              ? stockSaver({
                  calls: stockCalls(token, id, d.variantId),
                  before: d,
                  plan: (before, typed) => stockMoves(d, typed, before),
                })
              : null,
          photos: photoSaver(photoCalls(token, id), storedPhotos(d)),
        };
        setPhotos(
          [...d.images]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((i) => ({ kind: "saved", id: i.id, imageKey: i.imageKey })),
        );
        setAttrs(lists);
        setCars(brands);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [token, id]);

  const set = (next: Partial<ProductForm>) => {
    setForm((f) => (f ? { ...f, ...next } : f));
    // A field being fixed stops showing its old problem.
    setErrors((e) => {
      const left = { ...e };
      for (const key of Object.keys(next)) delete left[key as keyof FormErrors];
      return left;
    });
    if ("code" in next) setCodeOwner(null);
  };

  const save = async () => {
    if (!detail || !form || busy) return;
    const found = validateForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      showToast(
        { th: "ยังบันทึกไม่ได้", en: "Not saved yet" },
        { th: "แก้ช่องที่มีเส้นแดงก่อน", en: "Fix the fields marked in red" },
      );
      return;
    }
    setBusy(true);
    try {
      if (form.code.trim() !== detail.product.productRef) {
        const owner = await codeTakenBy(fetch, API_BASE, token, form.code, detail.product.id);
        if (owner) {
          setCodeOwner(owner);
          return;
        }
      }
      const { product, stock, photos: album } = savers.current!;
      await product(form);
      const refused = stock ? await stock.save(form) : [];
      await album.save(photos);
      if (refused.length > 0) return await sayPartly(refused);
      leave();
    } catch (e) {
      if (isCodeTaken(e)) {
        const owner = codeTakenBy(fetch, API_BASE, token, form.code, detail.product.id);
        setCodeOwner(await owner.catch(() => null));
      }
      showToast({ th: "บันทึกไม่สำเร็จ", en: "Not saved" }, saveProblem(e));
    } finally {
      setBusy(false);
    }
  };

  /** The rest is saved; the stock was refused, so the page stays with the numbers the shop has. */
  const sayPartly = async (refused: string[]) => {
    const said = partlySaved(refused);
    showToast(said.title, said.detail);
    const now = await fetchProductDetail(fetch, API_BASE, token, id).catch(() => null);
    if (now) set({ sellable: now.onHand, held: now.held });
  };

  const leave = () =>
    router.canGoBack()
      ? router.back()
      : router.replace(`/products/${encodeURIComponent(id)}` as never);

  return {
    token,
    rights,
    detail,
    form,
    set,
    attrs,
    setAttrs,
    cars,
    setCars,
    photos,
    addPhoto,
    removePhoto,
    movePhoto,
    failed,
    errors,
    codeOwner,
    sheet,
    setSheet,
    busy,
    save,
    leave,
    toast,
    showToast,
  };
}

export type ProductEdit = ReturnType<typeof useProductEdit>;

/** What the form's parts and sheets use; แก้ไขสินค้า and เพิ่มสินค้า both provide it. */
export type ProductFormState = Pick<
  ProductEdit,
  | "token"
  | "rights"
  | "form"
  | "set"
  | "attrs"
  | "setAttrs"
  | "cars"
  | "setCars"
  | "photos"
  | "addPhoto"
  | "removePhoto"
  | "movePhoto"
  | "errors"
  | "codeOwner"
  | "sheet"
  | "setSheet"
>;
