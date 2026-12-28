import { StyleSheet, View } from "react-native";
import { BigButton } from "./BigButton";
import type { Chrome } from "./ScreenChrome";
import { Segmented } from "./Segmented";
import { SPACE } from "./theme";

/**
 * A phone page's main button(s), with an optional choice above them, at the end of the page. They
 * scroll with it and never float over it (owner, 28 Dec 2026: "make the CTA to stay still on the
 * page only nav bar can move").
 */
export function PageButtons({ chrome }: { chrome: Pick<Chrome, "footer" | "choice"> }) {
  if (chrome.footer.length === 0) return null;
  return (
    <View style={styles.stack}>
      {chrome.choice && (
        <Segmented
          label={chrome.choice.label}
          options={chrome.choice.options}
          value={chrome.choice.value ?? ""}
          onChange={chrome.choice.onChange}
        />
      )}
      {chrome.footer.map((b) => (
        <BigButton key={b.label} label={b.label} onPress={b.onPress} kind={b.kind} icon={b.icon} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { marginTop: SPACE.xxl, gap: 10 },
});
