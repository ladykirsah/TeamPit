import { useEffect } from "react";
import { Platform, View } from "react-native";
import { useAuth, useLang, useTheme } from "./AppProviders";
import { Empty } from "./customers/parts";
import { ICON } from "./orders/icons";
import { SmallButton } from "./orders/parts";
import { SPACE } from "./theme";

/**
 * The app opened with a saved session it could not check: no internet, or the server is down. The
 * session is kept, no page opens, and it asks again on a tap or when the internet comes back.
 */
export function CantReach() {
  const { t } = useLang();
  const { theme } = useTheme();
  const { checkAgain, signInAgain } = useAuth();
  useEffect(() => {
    if (Platform.OS !== "web") return;
    window.addEventListener("online", checkAgain);
    return () => window.removeEventListener("online", checkAgain);
  }, [checkAgain]);
  return (
    <View
      style={{ flex: 1, justifyContent: "center", padding: SPACE.l, backgroundColor: theme.bg }}
    >
      <Empty
        icon={ICON.alert}
        title={t({ th: "ติดต่อเซิร์ฟเวอร์ไม่ได้", en: "Can't reach the server" })}
        detail={t({
          th: "ยังไม่ได้ออกจากระบบ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง",
          en: "You are still signed in. Check the internet, then try again",
        })}
        action={
          <View style={{ flexDirection: "row", gap: SPACE.s }}>
            <SmallButton label={t({ th: "ลองอีกครั้ง", en: "Try again" })} onPress={checkAgain} />
            <SmallButton
              label={t({ th: "เข้าสู่ระบบใหม่", en: "Sign in again" })}
              onPress={signInAgain}
            />
          </View>
        }
      />
    </View>
  );
}
