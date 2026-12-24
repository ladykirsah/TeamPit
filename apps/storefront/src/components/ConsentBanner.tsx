"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { CONSENT_OPEN_EVENT, getConsent, openConsentSettings, saveConsent } from "@/lib/consent";

/**
 * Cookie consent, first visit (owner-approved design, 12 Dec 2026): a card above the bottom tab
 * bar on phones and bottom-left on computers, ตั้งค่า | ยอมรับทั้งหมด. ตั้งค่า opens the sheet with
 * the three kinds; analytics and marketing start OFF (PDPA: no pre-ticked boxes). The owner removed
 * "ใช้เฉพาะที่จำเป็น" knowing the PDPA risk; the sheet's บันทึกที่เลือก with both off is the way to say no.
 * "ตั้งค่าคุกกี้" links (footer, /privacy) reopen the sheet any time.
 */
export function ConsentBanner() {
  const [banner, setBanner] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const c = getConsent();
    if (!c) setBanner(true);
    const open = () => {
      const now = getConsent();
      setAnalytics(now?.analytics ?? false);
      setMarketing(now?.marketing ?? false);
      setSheet(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, open);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, open);
  }, []);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [sheet]);

  const save = (a: boolean, m: boolean) => {
    saveConsent(a, m);
    setBanner(false);
    setSheet(false);
  };

  return (
    <>
      {banner && !sheet ? (
        <div className="apc-wrap" role="region" aria-label="คุกกี้">
          <div className="apc-card">
            <h3>
              <Icon name="cookie" size={22} style={{ color: "var(--brand)" }} />
              AirPlus ใช้คุกกี้
            </h3>
            <p>
              เราใช้คุกกี้เพื่อให้เว็บทำงานได้ดี วิเคราะห์การใช้งาน และแสดงโปรโมชันที่ตรงใจคุณ
              อ่านเพิ่มใน <Link href="/privacy">นโยบายความเป็นส่วนตัว</Link>
            </p>
            <div className="apc-row">
              <button
                type="button"
                className="btn btn-outline btn-default"
                onClick={() => setSheet(true)}
              >
                ตั้งค่า
              </button>
              <button type="button" className="btn btn-primary" onClick={() => save(true, true)}>
                ยอมรับทั้งหมด
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {sheet ? (
        <>
          <div className="apc-dim" onClick={() => setSheet(false)} />
          <div className="apc-sheet" role="dialog" aria-modal="true" aria-labelledby="apc-title">
            <div className="apc-grab" />
            <h3 id="apc-title">ตั้งค่าคุกกี้</h3>
            <p className="sub">
              เลือกได้ว่าจะให้เราใช้คุกกี้แบบไหน เปลี่ยนได้ทุกเมื่อที่ &quot;ตั้งค่าคุกกี้&quot;
              ท้ายเว็บ
            </p>
            <div className="apc-item">
              <div className="txt">
                <b>คุกกี้ที่จำเป็น</b>
                <span className="d">ให้เว็บทำงานได้ เช่น ตะกร้า การเข้าสู่ระบบ ความปลอดภัย</span>
              </div>
              <span className="apc-always">เปิดตลอด</span>
            </div>
            <Row
              title="คุกกี้วิเคราะห์"
              desc="ดูว่าคนเข้าหน้าไหน สนใจสินค้าอะไร เพื่อปรับร้านให้ดีขึ้น"
              on={analytics}
              set={setAnalytics}
            />
            <Row
              title="คุกกี้การตลาด"
              desc="แสดงโฆษณาและโปรโมชันที่ตรงใจคุณ บน Facebook, Google, LINE, TikTok"
              on={marketing}
              set={setMarketing}
            />
            <div className="apc-row">
              <button
                type="button"
                className="btn btn-outline btn-default"
                onClick={() => save(analytics, marketing)}
              >
                บันทึกที่เลือก
              </button>
              <button type="button" className="btn btn-primary" onClick={() => save(true, true)}>
                ยอมรับทั้งหมด
              </button>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}

function Row({
  title,
  desc,
  on,
  set,
}: {
  title: string;
  desc: string;
  on: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <div className="apc-item">
      <div className="txt">
        <b>{title}</b>
        <span className="d">{desc}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        className={on ? "apc-sw on" : "apc-sw"}
        onClick={() => set(!on)}
      >
        <i />
      </button>
    </div>
  );
}

/** "ตั้งค่าคุกกี้" — reopens the settings sheet. */
export function ConsentSettingsLink({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      className={className}
      style={{
        background: "none",
        border: 0,
        padding: 0,
        color: "inherit",
        font: "inherit",
        cursor: "pointer",
        ...style,
      }}
      onClick={openConsentSettings}
    >
      ตั้งค่าคุกกี้
    </button>
  );
}
