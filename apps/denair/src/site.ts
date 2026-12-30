/**
 * Den Air's page (owner, 27 Dec 2026: "something like https://airplusauto.com/ … click to call, map,
 * LINE, facebook, portfolio", then "go for denair.formulal.cc > make sure to add animation / motion /
 * transition"). Plain files: one address per page and language, so Google can show each job by itself.
 */
import { readFileSync } from "node:fs";
import { JOBS, type Job } from "./jobs.ts";
import { QUESTIONS, SERVICES, SHOP, type Question } from "./shop.ts";
import { esc, pick, type Lang, type Text } from "./text.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const art = (name: string) => {
  const svg = read(`../art/${name}.svg`).trim();
  return svg.includes("aria-hidden") ? svg : svg.replace("<svg", '<svg aria-hidden="true"');
};

/** the styles without their notes: every page carries them, so it draws without waiting for a file */
const styles = read("./styles.css")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\n\s*/g, "\n")
  .trim();

const home = (lang: Lang) => (lang === "th" ? "/" : "/en/");
const jobPath = (lang: Lang, job: Job) => `${home(lang)}works/${job.slug}/`;
const photo = (job: Job) => `/works/${job.slug}.webp`;
const newPage: Text = ["เปิดหน้าใหม่", "opens a new page"];

interface Page {
  lang: Lang;
  /** the address of this page in each language */
  paths: Record<Lang, string>;
  title: Text;
  about: Text;
  image: string;
  body: string;
  graph: object[];
}

const words = (text: Text, lang: Lang) => esc(pick(text, lang));

const shopData = (lang: Lang) => ({
  "@type": "AutoRepair",
  "@id": `${SHOP.origin}/#shop`,
  name: SHOP.name[0],
  alternateName: SHOP.name[1],
  url: `${SHOP.origin}${home(lang)}`,
  telephone: SHOP.tel,
  image: `${SHOP.origin}${photo(JOBS[0]!)}`,
  logo: `${SHOP.origin}/logo.webp`,
  foundingDate: SHOP.founded,
  address: {
    "@type": "PostalAddress",
    streetAddress: pick(SHOP.street, lang),
    addressLocality: pick(SHOP.district, lang),
    addressRegion: pick(SHOP.province, lang),
    postalCode: SHOP.postalCode,
    addressCountry: "TH",
  },
  openingHoursSpecification: {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    opens: SHOP.opens,
    closes: SHOP.closes,
  },
  hasMap: SHOP.map,
  sameAs: [SHOP.facebook, SHOP.line],
  makesOffer: SERVICES.map((s) => ({
    "@type": "Offer",
    itemOffered: { "@type": "Service", name: pick(s, lang) },
  })),
});

const plain = (question: Question, lang: Lang) =>
  question.a
    .map((part) =>
      "list" in part ? part.list.map((t) => pick(t, lang)).join(", ") : pick(part, lang),
    )
    .join(" ");

const languages = (page: Page) =>
  `<nav class="lang" aria-label="${pick(["ภาษา / Language", "Language"], page.lang)}">${(
    ["th", "en"] as const
  )
    .map(
      (l) =>
        `<a href="${page.paths[l]}" hreflang="${l}" lang="${l}"${l === page.lang ? ' aria-current="page"' : ""}><span>${l === "th" ? "ไทย" : "EN"}</span></a>`,
    )
    .join("")}</nav>`;

function document(page: Page): string {
  const { lang } = page;
  const url = (l: Lang) => SHOP.origin + page.paths[l];
  const title = words(page.title, lang);
  const about = words(page.about, lang);
  const graph = JSON.stringify({ "@context": "https://schema.org", "@graph": page.graph });
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${about}">
<link rel="canonical" href="${url(lang)}">
<link rel="alternate" hreflang="th" href="${url("th")}">
<link rel="alternate" hreflang="en" href="${url("en")}">
<link rel="alternate" hreflang="x-default" href="${url("th")}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${words(SHOP.name, lang)}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:url" content="${url(lang)}">
<meta property="og:image" content="${SHOP.origin}${page.image}">
<meta name="theme-color" content="#ebebeb">
<link rel="icon" href="/mark.webp" type="image/webp">
<style>${styles}</style>
<script>try{if(sessionStorage.seen)document.documentElement.classList.add("seen")}catch{}</script>
<script type="application/ld+json">${graph.replace(/</g, "\\u003c")}</script>
</head>
<body>
<main>
<div class="lang-w">${languages(page)}</div>
${page.body}
</main>
<script src="/motion.js"></script>
</body>
</html>
`;
}

function dealerPlate(lang: Lang): string {
  const dealer = (l: Lang) =>
    `<span lang="${l}">${l === "th" ? "ตัวแทนจำหน่าย" : "Authorized Dealer"}</span>`;
  const brands: [name: string, file: string, sells: Text][] = [
    ["DENSO", "denso", ["อะไหล่แอร์", "Air-con parts"]],
    ["COOL GEAR", "cool-gear", ["อะไหล่แอร์", "Air-con parts"]],
    ["Hi-Kool", "hi-kool", ["ฟิล์มกรองแสง", "Window film"]],
  ];
  return `<section class="plate"><span class="pins" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
<div><p class="plate-over">${dealer(lang === "th" ? "en" : "th")}</p><h2>${dealer(lang)}</h2></div>
<div class="brands">${brands
    .map(
      ([name, file, sells]) =>
        `<span><i>${art(file)}<span class="lk-hidden">${name}</span></i>${words(sells, lang)}</span>`,
    )
    .join("")}</div>
<p class="plate-shop"><b>${words(SHOP.name, lang)}</b> ${words(["ปราสาท สุรินทร์", "Prasat, Surin"], lang)}</p></section>`;
}

const callWords = (lang: Lang) => words(["โทรเลย", "Call now"], lang);
/** said by a screen reader, not drawn; added to the words on screen so that voice control finds them */
const hidden = (text: Text, lang: Lang) => `<span class="lk-hidden">${words(text, lang)} </span>`;
const callButton = (lang: Lang) =>
  `<span class="lk-go" aria-hidden="true">${callWords(lang)} ${art("chevron")}</span>`;

const logoTile = (kind: "line" | "fb", name: string, sub: Text, href: string, lang: Lang, i = 3) =>
  `<a class="lk-t lk-sq" style="--i:${i}" href="${href}" target="_blank" rel="noopener"><span class="lk-txt"><span class="lk-big">${name}</span><span class="lk-sub">${words(sub, lang)}</span></span><span class="lk-giant lk-giant--${kind}" aria-hidden="true">${art(kind)}</span>${hidden(newPage, lang)}</a>`;

const facts = (items: Text[], lang: Lang) =>
  `<ul class="lk-facts">${items
    .map((t, i) => `<li style="--n:${i}">${art("check")}<span>${words(t, lang)}</span></li>`)
    .join("")}</ul>`;

function card(job: Job, i: number, lang: Lang): string {
  // the first two are on screen at once on a phone; the rest load as they come near
  const load = i < 2 ? "" : ' loading="lazy"';
  return `<a class="lk-t work" href="${jobPath(lang, job)}" data-job="${job.slug}"><img src="${photo(job)}" alt="" width="800" height="800"${load} decoding="async"><span class="work-t"><b>${words(job.title, lang)}</b><span>${esc(job.car)}</span></span></a>`;
}

const question = (item: Question, lang: Lang) =>
  `<details class="lk-t ask reveal"><summary><h3><span>${words(item.q, lang)}</span></h3>${art("chevron")}</summary><div class="ask-a">${item.a
    .map((part) =>
      "list" in part
        ? `<ul>${part.list.map((t) => `<li>${words(t, lang)}</li>`).join("")}</ul>`
        : `<p>${words(part, lang)}</p>`,
    )
    .join("")}</div></details>`;

function homePage(lang: Lang): string {
  const arrow = (id: string, label: Text) =>
    `<button type="button" class="arrow" id="${id}" aria-label="${words(label, lang)}">${art("chevron")}</button>`;
  const years = '<span class="count" data-count="40">40</span>';
  const body = `<div class="lk"><div class="lk-in">
<header class="lk-head"><span class="lk-logo"><img src="/logo.webp" alt="${words(SHOP.name, lang)}" width="597" height="192"></span>
<h1 class="lk-h1">${
    lang === "th"
      ? "<span>ซ่อมแอร์รถยนต์</span> <span>ปราสาท สุรินทร์</span>"
      : "<span>Car air-con repair in</span> <span>Prasat, Surin</span>"
  }</h1>
<p class="years">${lang === "th" ? `ประสบการณ์กว่า ${years} ปี` : `Over ${years} years of experience`}</p>
<p class="lk-bio">${words(
    [
      "ทีมช่างเด่นแอร์ เซอร์วิส ได้รับการเทรนจาก DENSO โดยตรงทุกปี ซ่อมได้ทุกคันที่มีแอร์ ทั้งรถบ้าน รถสิบล้อ และแม็คโคร (ยกเว้นรถบัสและรถทัวร์)",
      "Den Air Service technicians are trained directly by DENSO every year. We repair air-con in cars, ten-wheel trucks and excavators (not buses or coaches).",
    ],
    lang,
  )}</p>
${dealerPlate(lang)}</header>
<div class="lk-grid">
<h2 class="lk-hidden">${words(["ติดต่อร้าน", "Contact us"], lang)}</h2>
<div class="lk-t lk-web lk-span" style="--i:1"><a class="lk-web-link" href="tel:${SHOP.tel}">${hidden(["โทร", "Call"], lang)}<span class="lk-over">${words(["เปิดทุกวัน 8:30–17:00 น.", "Open daily 8:30–17:00"], lang)}</span><span class="lk-web-t">${SHOP.phone}</span></a>${callButton(lang)}<p class="free"><b>${words(["ตรวจเช็คฟรีก่อนซ่อม", "Free check before repair"], lang)}</b><span>${words(["ราคาขึ้นอยู่กับรุ่นรถ", "Price depends on your car model"], lang)}</span></p>${facts(SERVICES, lang)}</div>
<a class="lk-t lk-span lk-map" style="--i:2" href="${SHOP.map}" target="_blank" rel="noopener">${hidden(["แผนที่ร้าน เปิดใน Google Maps", "Map, opens Google Maps"], lang)}<img src="/map.webp" alt="" width="1200" height="600"><span class="lk-pin" aria-hidden="true"></span><span class="lk-osm">© OpenStreetMap</span><span class="lk-plate"><img src="/mark.webp" alt="" width="144" height="144"><span class="lk-txt"><span class="lk-name">${words(SHOP.name, lang)}</span><span class="lk-sub">${words(["88 กังแอน อ.ปราสาท · นำทาง", "88 Kang Aen, Prasat · Directions"], lang)}</span></span><span class="lk-out" aria-hidden="true">${art("out")}</span></span></a>
${logoTile("line", "LINE", ["ถามอาการ", "Ask us"], SHOP.line, lang)}
${logoTile("fb", "Facebook", ["Den Air Services", "Den Air Services"], SHOP.facebook, lang, 4)}
<section class="works" id="works"><div class="works-h"><h2 class="lk-big">${words(["ผลงาน", "Our work"], lang)}</h2><span class="arrows">${arrow("prev", ["ก่อนหน้า", "Previous"])}${arrow("next", ["ถัดไป", "Next"])}</span></div>
<div class="rail" id="rail" tabindex="0" role="group" aria-label="${words(["เลื่อนดูผลงาน", "Swipe to see our work"], lang)}">${JOBS.map((job, i) => card(job, i, lang)).join("\n")}</div></section>
<section class="asks"><h2 class="lk-big">${words(["คำถามที่พบบ่อย", "Common questions"], lang)}</h2>
<div class="asks-g">${QUESTIONS.map((item) => question(item, lang)).join("\n")}</div></section>
</div>
<footer class="lk-foot"><span>© 2026 ${words(SHOP.name, lang)}</span></footer>
</div></div>`;
  return document({
    lang,
    paths: { th: home("th"), en: home("en") },
    title: [
      "ซ่อมแอร์รถยนต์ ปราสาท สุรินทร์ | เด่นแอร์ เซอร์วิส",
      "Car air-con repair in Prasat, Surin | Den Air Service",
    ],
    about: [
      "ร้านแอร์รถยนต์ ซ่อมแอร์ เติมน้ำยาแอร์ ล้างตู้แอร์ ติดฟิล์มรถยนต์ ที่ปราสาท สุรินทร์ ประสบการณ์กว่า 40 ปี ตรวจเช็คฟรีก่อนซ่อม ตัวแทนจำหน่าย DENSO, COOL GEAR และ Hi-Kool เปิดทุกวัน 8:30–17:00 น. โทร 061 939 6144",
      "Car air-con repair, gas refill, evaporator cleaning and window film in Prasat, Surin. Over 40 years of experience and a free check before repair. Authorized dealer of DENSO, COOL GEAR and Hi-Kool. Open daily 8:30–17:00. Call 061 939 6144.",
    ],
    image: photo(JOBS[0]!),
    body,
    graph: [
      shopData(lang),
      {
        "@type": "FAQPage",
        mainEntity: QUESTIONS.map((item) => ({
          "@type": "Question",
          name: pick(item.q, lang),
          acceptedAnswer: { "@type": "Answer", text: plain(item, lang) },
        })),
      },
    ],
  });
}

function jobPage(job: Job, lang: Lang): string {
  const works = words(["ผลงาน", "Our work"], lang);
  const name = `${pick(job.title, lang)} ${job.car}`;
  const about = (l: Lang) => {
    const story = pick(job.story, l);
    return `${job.car}: ${story.length > 150 ? `${story.slice(0, story.lastIndexOf(" ", 150))}…` : story}`;
  };
  const body = `<article class="lk job"><div class="lk-in"><a class="back" href="${home(lang)}#works">${art("chevron")}<span>${works}</span></a><div class="job-g"><img class="job-photo" src="${photo(job)}" alt="${esc(name)}" width="800" height="800" fetchpriority="high"><div class="job-side"><h1>${words(job.title, lang)}</h1><p class="job-car">${esc(job.car)}</p><p>${words(job.story, lang)}</p>
<div class="lk-t did" style="--i:1"><h2>${words(["งานที่ทำ", "What we did"], lang)}</h2>${facts(job.done, lang)}</div>
<div class="duo"><div class="lk-t lk-web" style="--i:2"><a class="lk-web-link" href="tel:${SHOP.tel}">${hidden(["โทร", "Call"], lang)}<span class="lk-over">${words(["รถมีอาการแบบนี้", "Same problem?"], lang)}</span><span class="lk-web-t">${SHOP.phone}</span></a>${callButton(lang)}</div>
${logoTile("line", "LINE", ["ถามอาการ", "Ask us"], SHOP.line, lang)}</div>
</div></div></div></article>`;
  return document({
    lang,
    paths: { th: jobPath("th", job), en: jobPath("en", job) },
    title: [
      `${job.title[0]} ${job.car} | เด่นแอร์ เซอร์วิส สุรินทร์`,
      `${job.title[1]}, ${job.car} | Den Air Service, Surin`,
    ],
    about: [about("th"), about("en")],
    image: photo(job),
    body,
    graph: [
      shopData(lang),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { name: pick(SHOP.name, lang), item: `${SHOP.origin}${home(lang)}` },
          { name, item: `${SHOP.origin}${jobPath(lang, job)}` },
        ].map((item, i) => ({ "@type": "ListItem", position: i + 1, ...item })),
      },
    ],
  });
}

const lost = () => `<!DOCTYPE html>
<html lang="th">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ไม่พบหน้านี้ | เด่นแอร์ เซอร์วิส</title>
<style>${styles}</style></head>
<body><main class="lost"><img src="/logo.webp" alt="เด่นแอร์ เซอร์วิส" width="149" height="48"><h1 class="lk-h1">ไม่พบหน้านี้</h1><p class="lk-bio" lang="en">Page not found</p><a class="back" href="/"><span>หน้าแรก / Home</span></a></main></body>
</html>
`;

/**
 * /bill: what the shop's bill QR opens (owner, 30 Dec 2026: "customer scan QR code i get bill save").
 * Kept out of Google and the sitemap; bill.js fills it.
 */
const billPage = () => `<!DOCTYPE html>
<html lang="th">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#ebebeb"><title>รับบิล | เด่นแอร์ เซอร์วิส</title>
<style>${read("./bill.css").trim()}</style></head>
<body><main>
<section id="wait"><img class="logo" src="/logo.webp" alt="เด่นแอร์ เซอร์วิส" width="149" height="48"><h1>กำลังรอบิลจากร้าน</h1><p>บิลจะขึ้นที่หน้านี้เอง</p></section>
<section id="bill" hidden><img id="paper" alt=""><a id="save" class="save" href="/">บันทึกรูปภาพ</a><p id="hold" class="hold"></p></section>
<section id="closed" hidden><img class="logo" src="/logo.webp" alt="เด่นแอร์ เซอร์วิส" width="149" height="48"><h1>หน้านี้ปิดแล้ว</h1><p>สแกน QR ที่ร้านอีกครั้ง</p></section>
</main><script src="/bill.js"></script></body>
</html>
`;

/** Every file of the site made from words (pictures are copied from ./public as they are). */
export function buildSite(): Map<string, string> {
  const files = new Map<string, string>();
  const urls: string[] = [];
  for (const lang of ["th", "en"] as const) {
    const add = (path: string, html: string) => {
      files.set(`${path.slice(1)}index.html`, html);
      urls.push(`${SHOP.origin}${path}`);
    };
    add(home(lang), homePage(lang));
    for (const job of JOBS) add(jobPath(lang, job), jobPage(job, lang));
  }
  files.set("404.html", lost());
  files.set("bill.html", billPage());
  files.set("bill.js", read("./bill.js"));
  files.set("motion.js", read("./motion.js"));
  files.set("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SHOP.origin}/sitemap.xml\n`);
  files.set(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`,
  );
  return files;
}
