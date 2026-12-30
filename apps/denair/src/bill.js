/**
 * The customer's side of the shop's bill QR (denair.formulal.cc/bill). The first page to ask gets
 * the bill, so this one asks only while someone is looking at it, and only soon after the scan: a
 * tab the phone opens again tomorrow must never take the next customer's bill.
 *
 * The address keeps the page's state: "#w.<scan time>.<key>" while it waits, "#b.<code>.<language>"
 * once it has its bill, so a refresh carries on.
 */
(() => {
  const API =
    location.hostname === "localhost" ? "http://localhost:8788" : "https://api.airplusauto.com";
  const ASK_EVERY = 3000;
  const SCAN_LASTS = 10 * 60 * 1000;
  const WORDS = {
    th: { save: "บันทึกรูปภาพ", hold: "หรือกดค้างที่รูปบิลเพื่อบันทึก", bill: "บิลจากเด่นแอร์" },
    en: {
      save: "Save picture",
      hold: "Or press and hold the bill to save it",
      bill: "Bill from Den Air",
    },
  };

  const part = (id) => document.getElementById(id);
  const show = (name) => {
    for (const id of ["wait", "bill", "closed"]) part(id).hidden = id !== name;
  };
  const remember = (hash) => history.replaceState(null, "", location.pathname + hash);
  const picture = (code) => `${API}/bill-qr/picture/${code}`;

  /** iPhone and iPad save a picture from the share sheet; a download would land in Files. */
  const apple = () =>
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

  async function showBill(code, lang) {
    const words = WORDS[lang] || WORDS.th;
    const save = part("save");
    document.documentElement.lang = lang;
    document.title = words.save;
    save.textContent = words.save;
    save.href = `${picture(code)}?download`;
    part("hold").textContent = words.hold;
    part("paper").alt = words.bill;
    let res;
    try {
      res = await fetch(picture(code));
    } catch {
      // No internet for a moment.
      setTimeout(() => showBill(code, lang), ASK_EVERY);
      return;
    }
    if (!res.ok) return show("closed");
    part("paper").src = picture(code);
    show("bill");
    // Read before the tap: the share sheet opens only straight from the tap.
    const file = new File([await res.blob()], "bill.png", { type: "image/png" });
    if (!apple() || !navigator.canShare || !navigator.canShare({ files: [file] })) return;
    save.addEventListener("click", (e) => {
      e.preventDefault();
      navigator.share({ files: [file] }).catch((err) => {
        if (err.name !== "AbortError") location.href = save.href;
      });
    });
  }

  function waitForBill(scannedAt, key) {
    let asking = false;
    let timer = 0;
    const stop = () => {
      clearInterval(timer);
      timer = 0;
    };
    const ask = async () => {
      if (asking) return;
      if (Date.now() - scannedAt > SCAN_LASTS) {
        stop();
        return show("closed");
      }
      if (document.visibilityState !== "visible" || document.prerendering) return stop();
      asking = true;
      try {
        const res = await fetch(`${API}/bill-qr/open`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key }),
        });
        const { bill } = await res.json();
        if (bill) {
          stop();
          remember(`#b.${bill.code}.${bill.lang}`);
          showBill(bill.code, bill.lang);
          return; // stays "asking": this page has its bill and never asks again
        }
      } catch {
        // Asked again in a moment, with the same key: a bill whose reply was lost comes back.
      }
      asking = false;
    };
    const start = () => {
      if (timer || asking || document.visibilityState !== "visible" || document.prerendering) return;
      timer = setInterval(ask, ASK_EVERY);
      ask();
    };
    document.addEventListener("visibilitychange", start);
    document.addEventListener("prerenderingchange", start);
    show("wait");
    start();
  }

  const [kind, first, second] = location.hash.slice(1).split(".");
  if (kind === "b" && first) {
    showBill(first, second === "en" ? "en" : "th");
  } else if (kind === "w" && Number(first) && second) {
    waitForBill(Number(first), second);
  } else {
    const key = crypto.randomUUID();
    const now = Date.now();
    remember(`#w.${now}.${key}`);
    waitForBill(now, key);
  }
})();
