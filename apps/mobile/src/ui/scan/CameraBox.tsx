import { CameraView, useCameraPermissions, type BarcodeType } from "expo-camera";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { cameraBoxHeight } from "@/lib/cameraFit";
import { inAppBrowser, openOutsideHref, type InAppBrowser } from "@/lib/inAppBrowser";
import { sightCode, type Sighting } from "@/lib/wedge";
import { useLang } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { RADIUS, SPACE, TYPE } from "../theme";
import { useWebScanner } from "./useWebScanner";

/**
 * Every barcode a part box or a shelf label in the shop is likely to carry. Barcodes only, no QR:
 * a DENSO box has a QR beside its barcode, and the shop has no QR to scan (owner, 18 Dec 2026).
 */
const BARCODE_TYPES: BarcodeType[] = [
  "ean13",
  "ean8",
  "upc_a",
  "upc_e",
  "code128",
  "code39",
  "code93",
  "itf14",
];
/** The web reads with useWebScanner; the app keeps the camera's own reader. */
const WEB = Platform.OS === "web";
const TORCH_ICON = "M13 2L4 14h7l-1 8 9-12h-7z";
const FRAME_WIDTH = 236;

interface CameraBoxProps {
  /** The usual height; the box grows to the camera's own shape once the camera says its size. */
  height: number;
  /** "Aim inside the frame" — on the big camera only. */
  showHint: boolean;
  onCode: (code: string) => void;
}

/**
 * The camera, inside the guide's four white corners. It asks for the camera on first open; where
 * there is none, or it is refused, it says so and points at the other two ways in — the handheld
 * scanner, which always works, and typing the code.
 */
export function CameraBox({ height, showHint, onCode }: CameraBoxProps) {
  const { t } = useLang();
  const [permission, requestPermission] = useCameraPermissions();
  const [failed, setFailed] = useState(false);
  const [torch, setTorch] = useState(false);
  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState(0);
  const [video, setVideo] = useState<{ width: number; height: number } | null>(null);
  const box = useRef<ComponentRef<typeof View>>(null);
  const last = useRef<Sighting | null>(null);
  // The web camera keeps the first handler it is given, so it calls through to the newest one.
  const latest = useRef(onCode);
  useEffect(() => {
    latest.current = onCode;
  });

  // Asked and refused: the web always says "can ask again", so the box says what to do instead.
  const [refused, setRefused] = useState(false);
  const ask = useCallback(async () => {
    const answer = await requestPermission();
    setRefused(!answer.granted);
  }, [requestPermission]);
  useEffect(() => {
    if (permission?.status === "undetermined" && permission.canAskAgain) void ask();
  }, [permission, ask]);

  const onScanned = useCallback(({ data }: { data: string }) => {
    const seen = sightCode(last.current, data, Date.now());
    last.current = seen.last;
    if (seen.isNew) latest.current(data);
  }, []);

  const live = permission?.granted === true && !failed;
  const chatApp = useChatApp();
  // On the web (iPhone Safari) our own reader: the sharpest picture, read across the box.
  useWebScanner(box, live, torch, (data) => onScanned({ data }));
  // On the web the picture is a <video> that shrank to fit, leaving dark sides on an iPhone: make it
  // fill the box, and learn the camera's shape so the box can take it (owner, 4 Nov 2026).
  useEffect(() => {
    if (Platform.OS !== "web" || !live || !ready) return;
    const el = (box.current as unknown as HTMLElement | null)?.querySelector?.("video");
    if (!el) return;
    el.style.objectFit = "cover";
    const measure = () => {
      if (el.videoWidth > 0) setVideo({ width: el.videoWidth, height: el.videoHeight });
    };
    measure();
    el.addEventListener("loadedmetadata", measure);
    el.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("loadedmetadata", measure);
      el.removeEventListener("resize", measure);
    };
  }, [live, ready]);

  const boxHeight = live ? cameraBoxHeight(width, video, height) : height;
  const frameHeight = Math.min(124, boxHeight - 56);
  return (
    <View
      ref={box}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.box, { height: boxHeight }]}
    >
      {live ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={WEB ? undefined : { barcodeTypes: BARCODE_TYPES }}
          onBarcodeScanned={WEB ? undefined : onScanned}
          onCameraReady={() => setReady(true)}
          onMountError={() => setFailed(true)}
        />
      ) : (
        <View style={styles.off}>
          {chatApp ? (
            <ChatAppNote kind={chatApp.kind} href={chatApp.href} />
          ) : (
            <>
              <Text style={styles.offText}>
                {!permission
                  ? t({ th: "กำลังเปิดกล้อง…", en: "Opening the camera…" })
                  : refused && !failed
                    ? t({
                        th: "เบราว์เซอร์ไม่ให้ใช้กล้อง · อนุญาตกล้องในการตั้งค่า แล้วลองอีกครั้ง",
                        en: "The browser blocked the camera · allow it in settings, then try again",
                      })
                    : permission.canAskAgain && !failed
                      ? t({
                          th: "แตะเพื่อให้แอปใช้กล้องสแกนบาร์โค้ด",
                          en: "Tap to let the app use the camera for barcodes",
                        })
                      : t({
                          th: "ใช้กล้องไม่ได้บนเครื่องนี้ · ใช้เครื่องสแกนมือ หรือแตะปุ่มแป้นพิมพ์ด้านบนเพื่อพิมพ์รหัส",
                          en: "No camera here · use the handheld scanner, or the keyboard button above to type a code",
                        })}
              </Text>
              {permission && permission.canAskAgain && !failed && (
                <Pressable
                  onPress={() => void ask()}
                  accessibilityRole="button"
                  style={styles.allow}
                >
                  <Text style={styles.allowText}>
                    {refused
                      ? t({ th: "ลองอีกครั้ง", en: "Try again" })
                      : t({ th: "เปิดกล้อง", en: "Turn on camera" })}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      )}
      {live && (
        <View
          pointerEvents="none"
          style={[
            styles.frame,
            {
              width: FRAME_WIDTH,
              height: frameHeight,
              top: (boxHeight - frameHeight) / 2 - (showHint ? 16 : 0),
            },
          ]}
        >
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </View>
      )}
      {live && showHint && (
        <Text style={styles.hint} pointerEvents="none">
          {t({ th: "เล็งบาร์โค้ดให้อยู่ในกรอบ", en: "Aim the barcode inside the frame" })}
        </Text>
      )}
      {live && (
        <Pressable
          onPress={() => setTorch((on) => !on)}
          accessibilityRole="switch"
          accessibilityState={{ checked: torch }}
          accessibilityLabel={t({ th: "ไฟฉาย", en: "Torch" })}
          style={[styles.torch, torch && styles.torchOn]}
        >
          <LineIcon
            d={TORCH_ICON}
            color={torch ? "#000000" : "#FFFFFF"}
            size={16}
            strokeWidth={2}
          />
        </Pressable>
      )}
    </View>
  );
}

const CORNER = 26;
const styles = StyleSheet.create({
  box: {
    borderRadius: RADIUS.card,
    overflow: "hidden",
    backgroundColor: "#1C1E21",
    marginTop: SPACE.m,
  },
  off: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.m,
    paddingHorizontal: SPACE.xl,
  },
  offText: { ...TYPE.subhead, color: "rgba(255,255,255,0.85)", textAlign: "center" },
  allow: {
    height: 34,
    paddingHorizontal: 16,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
  },
  allowText: { ...TYPE.subhead, color: "#FFFFFF", fontWeight: "600" },
  frame: { position: "absolute", alignSelf: "center" },
  corner: { position: "absolute", width: CORNER, height: CORNER, borderColor: "#FFFFFF" },
  topLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 6 },
  topRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 6 },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 6,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 6,
  },
  hint: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 18,
    textAlign: "center",
    ...TYPE.subhead,
    color: "rgba(255,255,255,0.9)",
  },
  torch: {
    position: "absolute",
    top: SPACE.m,
    right: SPACE.m,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  torchOn: { backgroundColor: "#FFFFFF" },
});

/** On the web inside LINE, Messenger and the like: which one, and the link that leaves it. */
function useChatApp(): { kind: InAppBrowser; href: string | null } | null {
  return useMemo(() => {
    if (Platform.OS !== "web" || typeof navigator === "undefined") return null;
    const ua = navigator.userAgent;
    const kind = inAppBrowser(ua);
    return kind ? { kind, href: openOutsideHref(kind, window.location.href, ua) } : null;
  }, []);
}

/** The chat app's browser has no camera to give: say so, and open the page in Chrome. */
function ChatAppNote({ kind, href }: { kind: InAppBrowser; href: string | null }) {
  const { t } = useLang();
  const app =
    kind === "line"
      ? "LINE"
      : kind === "instagram"
        ? "Instagram"
        : kind === "facebook"
          ? "Messenger"
          : "แอปแชท";
  return (
    <>
      <Text style={styles.offText}>
        {t({
          th: `หน้านี้เปิดอยู่ใน ${app} ซึ่งใช้กล้องไม่ได้ · เปิด TeamPit ใน Chrome เพื่อสแกน`,
          en: `This page is open inside ${app === "แอปแชท" ? "a chat app" : app}, which can't use the camera · open TeamPit in Chrome to scan`,
        })}
      </Text>
      {href ? (
        <Pressable
          onPress={() => {
            window.location.href = href;
          }}
          accessibilityRole="link"
          style={styles.allow}
        >
          <Text style={styles.allowText}>{t({ th: "เปิดใน Chrome", en: "Open in Chrome" })}</Text>
        </Pressable>
      ) : (
        <Text style={styles.offText}>
          {t({
            th: "กด ⋯ มุมจอ แล้วเลือก เปิดในเบราว์เซอร์",
            en: "Tap ⋯ in the corner, then Open in browser",
          })}
        </Text>
      )}
    </>
  );
}
