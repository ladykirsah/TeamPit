import { otherLang, readLang, say, type Lang, type Phrase } from "@l-shopee/shared/lang";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useColorScheme, useWindowDimensions } from "react-native";
import { API_BASE } from "@/lib/config";
import { signIn, type Credentials, type SignedInStaff, type SignInResult } from "@/lib/signIn";
import { currentStaff, signOut } from "@/lib/staffApi";
import { migratePrefs, readPref, readToken, writePref, writeToken } from "./prefs";
import { PREF } from "@/lib/prefNames";
import { workingBillKey } from "@/lib/workingBill";
import { moveFromOldAddress } from "./oldAddressMove";
import { DARK, LIGHT, PHONE_MAX_WIDTH, forScreen, raised, type Theme } from "./theme";

/**
 * The three things every screen reads: which language, which colours, and who is signed in.
 * Thai is the default, as on the web (owner, 2026-08-25); light/dark follows the phone unless the
 * moon button has picked one.
 */

interface LangValue {
  lang: Lang;
  t: (p: Phrase) => string;
  toggleLang: () => void;
}

interface ThemeValue {
  theme: Theme;
  isDark: boolean;
  toggleTheme: () => void;
}

type AuthValue =
  | { status: "loading"; staff: null }
  /** `byChoice`: signed out with ออกจากระบบ, so the next sign-in starts at หน้าหลัก (plan 8.6). */
  | { status: "signed-out"; staff: null; byChoice?: boolean }
  /** A saved session that could not be checked: no internet, or the server is down. */
  | { status: "unreachable"; staff: null }
  /** `token` is what each screen sends with its own API calls; the API checks it every time. */
  | { status: "signed-in"; staff: SignedInStaff; token: string };

interface AuthActions {
  signInWith: (c: Credentials) => Promise<SignInResult>;
  signOutNow: () => Promise<void>;
  /** ลองอีกครั้ง on the can't-reach-the-server page. */
  checkAgain: () => void;
  /** เข้าสู่ระบบใหม่ on the same page: back to the sign-in page. */
  signInAgain: () => void;
}

const LangContext = createContext<LangValue | null>(null);
const ThemeContext = createContext<ThemeValue | null>(null);
const AuthContext = createContext<(AuthValue & AuthActions) | null>(null);

function must<T>(value: T | null, name: string): T {
  if (value === null) throw new Error(`${name} used outside <AppProviders>`);
  return value;
}

export const useLang = () => must(useContext(LangContext), "useLang");
export const useTheme = () => must(useContext(ThemeContext), "useTheme");
export const useAuth = () => must(useContext(AuthContext), "useAuth");

function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("th");
  useEffect(() => {
    void readPref(PREF.lang).then((raw) => setLang(readLang(raw)));
  }, []);
  const toggleLang = useCallback(() => {
    setLang((current) => {
      const next = otherLang(current);
      void writePref(PREF.lang, next);
      return next;
    });
  }, []);
  const value = useMemo(
    () => ({ lang, t: (p: Phrase) => say(lang, p), toggleLang }),
    [lang, toggleLang],
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  // A computer window gets the computer colours (white page, lined cards); a phone is unchanged.
  const wide = useWindowDimensions().width > PHONE_MAX_WIDTH;
  const [chosen, setChosen] = useState<"light" | "dark" | null>(null);
  useEffect(() => {
    void readPref(PREF.theme).then((raw) => {
      if (raw === "light" || raw === "dark") setChosen(raw);
    });
  }, []);
  const isDark = (chosen ?? system) === "dark";
  const toggleTheme = useCallback(() => {
    const next = isDark ? "light" : "dark";
    setChosen(next);
    void writePref(PREF.theme, next);
  }, [isDark]);
  const value = useMemo(
    () => ({ theme: forScreen(isDark ? DARK : LIGHT, wide), isDark, toggleTheme }),
    [isDark, wide, toggleTheme],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Everything inside a popup takes the raised colours (theme.ts `raised`), so it stands off the page. */
export function RaisedLayer({ children }: { children: ReactNode }) {
  const base = useTheme();
  const value = useMemo(() => ({ ...base, theme: raised(base.theme, base.isDark) }), [base]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthValue>({ status: "loading", staff: null });

  // On launch: a saved session is only as good as the API says it is. It is forgotten when the API
  // refuses it, never because the API could not be asked.
  const checkAgain = useCallback(() => {
    setAuth({ status: "loading", staff: null });
    void (async () => {
      const saved = await readToken();
      if (!saved) return setAuth({ status: "signed-out", staff: null });
      const check = await currentStaff(fetch, API_BASE, saved);
      if (check.kind === "signed-in") {
        setToken(saved);
        setAuth({ status: "signed-in", staff: check.staff, token: saved });
      } else if (check.kind === "refused") {
        await writeToken(null);
        setAuth({ status: "signed-out", staff: null });
      } else setAuth({ status: "unreachable", staff: null });
    })();
  }, []);
  useEffect(checkAgain, [checkAgain]);

  const signInWith = useCallback(async (c: Credentials) => {
    const result = await signIn(fetch, API_BASE, c);
    if (result.ok) {
      await writeToken(result.token);
      setToken(result.token);
      setAuth({ status: "signed-in", staff: result.staff, token: result.token });
    }
    return result;
  }, []);

  /** The way out of "can't reach the server". The bill being made stays on the phone. */
  const signInAgain = useCallback(() => {
    void writeToken(null).then(() => setAuth({ status: "signed-out", staff: null }));
  }, []);

  const staffId = auth.staff?.userId;
  const signOutNow = useCallback(async () => {
    if (token) await signOut(fetch, API_BASE, token);
    await writeToken(null);
    // The bill they were making goes with them; the next person starts with an empty one.
    if (staffId) await writePref(workingBillKey(staffId), null);
    setToken(null);
    setAuth({ status: "signed-out", staff: null, byChoice: true });
  }, [token, staffId]);

  const value = useMemo(
    () => ({ ...auth, signInWith, signOutNow, checkAgain, signInAgain }),
    [auth, signInWith, signOutNow, checkAgain, signInAgain],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Saved values move from their old kira_ names first (lib/prefNames), so no screen reads too early. */
let prefsMoved: Promise<unknown> | null = null;

export function AppProviders({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    prefsMoved ??= migratePrefs();
    // Then, on the old web address with no bill waiting, open the new address instead (19–20 Nov
    // 2026). Anything unexpected shows the app where it is: staying never loses a bill.
    void prefsMoved.finally(() =>
      moveFromOldAddress()
        .catch(() => false)
        .then((moving) => {
          if (!moving) setReady(true);
        }),
    );
  }, []);
  if (!ready) return null;
  return (
    <LangProvider>
      <ThemeProvider>
        <AuthProvider>{children}</AuthProvider>
      </ThemeProvider>
    </LangProvider>
  );
}
