import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { BrandMark } from "@/components/links/BrandMark";
import { localBusinessJsonLd } from "@/lib/business";
import {
  LINK_PAGE_BIO,
  LINK_SECTIONS,
  STORE_PROMISES,
  WEB_GO_LABEL,
  linkPageMetadata,
  tileFor,
  type LinkTile,
  type LinkTileKey,
} from "@/lib/linkPage";
import { serializeJsonLd } from "@/lib/seo";
import { STORE_HOME, STORE_SEARCH } from "@/lib/storeHome";

/**
 * airplusauto.com/ — every place to buy from AirPlus and the repair shop, in one bento page (owner's plan A,
 * 1 Dec 2026; canvas board 13 v3, approved 1 Dec). The store home moved to /home; the parcel-label QR keeps
 * opening this page. Words and links live in lib/linkPage.ts, the look in components/links/links.css. No store
 * data is read here, so it stays a fast, static page for people arriving from TikTok, Facebook and LINE.
 */
export const metadata: Metadata = linkPageMetadata();

type CardKey = Exclude<LinkTileKey, "web" | "map">;

/** Design C (owner's pick): a square or a bar, the name big, the logo huge and running off the corner. */
const CARD: Record<CardKey, { shape: string; giant: string; mark: ReactNode }> = {
  thaimart: {
    shape: "lk-sq",
    giant: "lk-giant",
    // Thaimart's elephant in red lines with no background (owner, 1 Dec 2026)
    mark: <img src="/links/thaimart-elephant.png" alt="" width={279} height={279} />,
  },
  shopee: { shape: "lk-sq", giant: "lk-giant lk-giant--shopee", mark: <BrandMark name="shopee" /> },
  line: {
    shape: "lk-bar lk-span",
    giant: "lk-giant lk-giant--line",
    mark: <BrandMark name="line" />,
  },
  facebook: {
    shape: "lk-bar lk-span",
    giant: "lk-giant lk-giant--fb",
    mark: <BrandMark name="facebook" />,
  },
};

const NEW_TAB = { target: "_blank", rel: "noopener" } as const;

export default function LinkPage() {
  let index = 0;
  return (
    <>
      {/* LocalBusiness structured data — the site's half of the site↔Google-listing link (matching NAP). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(localBusinessJsonLd()) }}
      />
      <div className="lk">
        <div className="lk-in">
          <header className="lk-head">
            <Link className="lk-logo" href={STORE_HOME} aria-label="AirPlus ร้านค้าออนไลน์">
              <img src="/logo/airplus-wordmark.png" alt="AirPlus" width={1872} height={368} />
            </Link>
            <h1 className="lk-h1">
              <span>อะไหล่แอร์รถยนต์</span> <span>ของแท้ ส่งไว</span>
            </h1>
            <p className="lk-bio">{LINK_PAGE_BIO}</p>
          </header>

          <nav className="lk-grid" aria-label="ซื้ออะไหล่และบริการซ่อม">
            {LINK_SECTIONS.map((section) => (
              <section key={section.label} className="lk-sec" aria-label={section.label}>
                <div className="lk-pic lk-span">
                  <img src={section.banner.src} alt={section.banner.alt} width={851} height={315} />
                </div>
                {/* every part has a heading Google can read: her picture heading, or its name unseen */}
                {section.header ? (
                  <h2 className="lk-pic lk-span">
                    <img
                      src={section.header.src}
                      alt={section.header.alt}
                      width={851}
                      height={315}
                    />
                  </h2>
                ) : (
                  <h2 className="lk-hidden">{section.label}</h2>
                )}
                {section.tiles.map((key) => (
                  <Tile key={key} tile={tileFor(key)} index={++index} />
                ))}
              </section>
            ))}
          </nav>

          <footer className="lk-foot">
            <span>© {new Date().getFullYear()} AirPlus · ดำเนินการโดย Den Air Service</span>
            <Link href="/privacy">นโยบายความเป็นส่วนตัว</Link>
          </footer>
        </div>
      </div>
    </>
  );
}

function Tile({ tile, index }: { tile: LinkTile; index: number }) {
  const style = { "--i": index } as CSSProperties;
  if (tile.key === "web") return <WebTile tile={tile} style={style} />;
  if (tile.key === "map") return <MapTile tile={tile} style={style} />;

  const card = CARD[tile.key];
  return (
    <a
      className={`lk-t ${card.shape} lk-${tile.key}`}
      style={style}
      href={tile.href}
      {...NEW_TAB}
      aria-label={`${tile.name} · ${tile.sub} (เปิดหน้าใหม่)`}
    >
      <span className="lk-txt">
        <span className="lk-big">{tile.name}</span>
        <span className="lk-sub">{tile.sub}</span>
      </span>
      <span className={card.giant} aria-hidden="true">
        {card.mark}
      </span>
    </a>
  );
}

/** The store's big dark tile: the whole tile opens the store; the search sits above it. */
function WebTile({ tile, style }: { tile: LinkTile; style: CSSProperties }) {
  return (
    <div className="lk-t lk-web lk-span" style={style}>
      <Link className="lk-web-link" href={tile.href}>
        <span className="lk-over">{tile.sub}</span>
        <span className="lk-web-t">{tile.name}</span>
      </Link>
      <span className="lk-go" aria-hidden="true">
        {WEB_GO_LABEL} <Icon name="chevron" size={18} strokeWidth={2.2} />
      </span>
      <ul className="lk-facts">
        {STORE_PROMISES.map((p) => (
          <li key={p}>
            <Icon name="check" size={18} strokeWidth={2} />
            {p}
          </li>
        ))}
      </ul>
      <Link className="lk-search" href={STORE_SEARCH} aria-label="ค้นหาสินค้า">
        <Icon name="search" size={20} />
        <span>ค้นหาด้วยรุ่นรถ หรือชื่ออะไหล่</span>
      </Link>
    </div>
  );
}

/** The repair shop on a real map picture (OpenFreeMap · © OpenStreetMap), opening Google Maps. */
function MapTile({ tile, style }: { tile: LinkTile; style: CSSProperties }) {
  return (
    <a
      className="lk-t lk-span lk-map"
      style={style}
      href={tile.href}
      {...NEW_TAB}
      aria-label={`แผนที่ร้าน ${tile.name} ${tile.sub} (เปิดใน Google Maps)`}
    >
      <img src="/links/map-den-air.jpg" alt="" width={1200} height={600} />
      <span className="lk-pin" aria-hidden="true" />
      <span className="lk-osm">© OpenStreetMap</span>
      <span className="lk-plate">
        <img src="/links/den-air-logo.jpg" alt="" width={144} height={144} />
        <span className="lk-txt">
          <span className="lk-name">{tile.name}</span>
          <span className="lk-sub">{tile.sub}</span>
        </span>
        <span className="lk-out" aria-hidden="true">
          <Icon name="external" size={18} />
        </span>
      </span>
    </a>
  );
}
