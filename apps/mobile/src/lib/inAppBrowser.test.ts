import { describe, expect, it } from "vitest";
import { inAppBrowser, openOutsideHref } from "./inAppBrowser";

const CHROME =
  "Mozilla/5.0 (Linux; Android 13; RMX3710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const MESSENGER =
  "Mozilla/5.0 (Linux; Android 13; RMX3710; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/489.0.0.38.109;]";
const LINE =
  "Mozilla/5.0 (Linux; Android 13; RMX3710; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.21.1";
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const OTHER_WV =
  "Mozilla/5.0 (Linux; Android 12; SM-A125F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36";

describe("inAppBrowser", () => {
  it("knows the chat apps' browsers", () => {
    expect(inAppBrowser(MESSENGER)).toBe("facebook");
    expect(inAppBrowser(LINE)).toBe("line");
    expect(inAppBrowser(OTHER_WV)).toBe("webview");
  });
  it("leaves Chrome and Safari alone", () => {
    expect(inAppBrowser(CHROME)).toBeNull();
    expect(inAppBrowser(SAFARI)).toBeNull();
  });
});

describe("openOutsideHref", () => {
  const page = "https://teampit.formulal.cc/scan";
  it("asks LINE to open the page in the phone's browser", () => {
    expect(openOutsideHref("line", page, LINE)).toBe(
      "https://teampit.formulal.cc/scan?openExternalBrowser=1",
    );
  });
  it("hands the page to Chrome on Android", () => {
    expect(openOutsideHref("facebook", page, MESSENGER)).toBe(
      "intent://teampit.formulal.cc/scan#Intent;scheme=https;package=com.android.chrome;end",
    );
  });
  it("has no link on an iPhone outside LINE", () => {
    expect(openOutsideHref("facebook", page, SAFARI)).toBeNull();
  });
});
