import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { WEB_EDGE_FADE, bandHeight, bandStops, type BottomBar } from "@/lib/frame";
import { useTheme } from "./AppProviders";
import { ToastDrop } from "./motion";
import { PHONE_PAGE_SCROLLS, PINNED_TO_SCREEN } from "./pageScroll";
import type { Chrome } from "./ScreenChrome";
import { SPACE, TYPE } from "./theme";

interface PinnedMessageProps {
  chrome: Chrome;
  bar: BottomBar;
  /** Distance from the screen's bottom edge to the message. */
  bottom: number;
}

/**
 * A short message held above the tab bar until it goes away, on a band of the page colour that fades
 * out upward. On a page that ends in its main buttons the band only backs the tab bar (bandHeight).
 */
export function PinnedMessage({ chrome, bar, bottom }: PinnedMessageProps) {
  const { theme } = useTheme();
  const band = bandHeight({
    bar,
    message: bottom,
    buttons: chrome.footer.length > 0,
    shown: chrome.toast !== null,
  });
  return (
    <>
      {band > 0 && (
        <View style={[styles.band, PINNED_TO_SCREEN, { height: band }]} pointerEvents="none">
          <Svg width="100%" height={band}>
            <Defs>
              <LinearGradient id="message-band" x1="0" y1="0" x2="0" y2="1">
                {bandStops(band, PHONE_PAGE_SCROLLS ? WEB_EDGE_FADE : 0).map((stop) => (
                  <Stop
                    key={stop.offset}
                    offset={stop.offset}
                    stopColor={theme.bg}
                    stopOpacity={stop.opacity}
                  />
                ))}
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height={band} fill="url(#message-band)" />
          </Svg>
        </View>
      )}
      {chrome.toast && (
        <View style={[styles.message, PINNED_TO_SCREEN, { bottom }]} pointerEvents="none">
          <ToastDrop key={`${chrome.toast.title}|${chrome.toast.detail ?? ""}`}>
            <View style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Text style={styles.toastTitle}>{chrome.toast.title}</Text>
              {chrome.toast.detail ? (
                <Text style={styles.toastDetail}>{chrome.toast.detail}</Text>
              ) : null}
            </View>
          </ToastDrop>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", left: 0, right: 0, bottom: 0 },
  message: { position: "absolute", left: SPACE.l, right: SPACE.l },
  toast: {
    marginHorizontal: SPACE.l,
    paddingVertical: SPACE.m,
    paddingHorizontal: SPACE.l,
    borderRadius: 16,
    backgroundColor: "rgba(28,28,30,0.92)",
    alignItems: "center",
    boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
  },
  toastTitle: { ...TYPE.subhead, color: "#FFFFFF", textAlign: "center" },
  toastDetail: { ...TYPE.subhead, color: "rgba(255,255,255,0.72)", textAlign: "center" },
});
