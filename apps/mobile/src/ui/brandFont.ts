import type { TextStyle } from "react-native";
import { APP_FONT } from "./appFont";

/**
 * The app's name is lettered in the app's own Apple font (owner, 7 Dec 2026: "Apple font everywhere"),
 * replacing Space Grotesk. Kept as a hook so the name's places stay as they are.
 */
export function useBrandFont(): TextStyle | undefined {
  return { fontFamily: APP_FONT };
}
