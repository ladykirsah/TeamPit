/*
 * Den Air's motion: calm and short, the values the owner approved for AirPlus and TeamPit
 * (apps/storefront/src/lib/motion.ts). The page works fully without this file.
 */
(() => {
  const OUT = "cubic-bezier(.2,.8,.2,1)";
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  const keep = {
    get: (k) => {
      try {
        return sessionStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        sessionStorage.setItem(k, v);
      } catch {
        /* private window */
      }
    },
  };
  const first = !root.classList.contains("seen") && !still.matches;

  /* the job picture that was tapped grows into the job page, and shrinks back on return */
  const cards = [...document.querySelectorAll("[data-job]")];
  const mark = (slug) =>
    cards.forEach((c) => {
      c.firstElementChild.style.viewTransitionName = c.dataset.job === slug ? "job-photo" : "";
    });
  const rail = document.getElementById("rail");
  const last = keep.get("job");
  const returning =
    location.hash === "#works" ||
    performance.getEntriesByType("navigation")[0]?.type === "back_forward";
  if (rail && last) {
    const card = cards.find((c) => c.dataset.job === last);
    if (card && returning)
      rail.scrollTo({
        left: Number(keep.get("rail") || card.offsetLeft - cards[0].offsetLeft),
        behavior: "instant",
      });
    mark(last);
  }
  cards.forEach((c) =>
    c.addEventListener("click", () => {
      keep.set("job", c.dataset.job);
      keep.set("rail", String(rail.scrollLeft));
      mark(c.dataset.job);
    }),
  );
  if (document.querySelector(".job-photo")) {
    const slug = location.pathname.split("/").filter(Boolean).pop();
    if (keep.get("job") !== slug) keep.set("rail", ""); // came here from outside, not from the row
    keep.set("job", slug);
  }

  /* back goes to the very spot the visitor left, when they came from there */
  document.querySelector(".back[href*='#']")?.addEventListener("click", (e) => {
    const home = new URL(e.currentTarget.href);
    const from = document.referrer && new URL(document.referrer);
    if (
      from &&
      from.origin === location.origin &&
      from.pathname === home.pathname &&
      history.length > 1
    ) {
      e.preventDefault();
      history.back();
    }
  });

  /* arrows beside ผลงาน on a computer */
  if (rail) {
    const prev = document.getElementById("prev"),
      next = document.getElementById("next");
    const ends = () => {
      prev.disabled = rail.scrollLeft < 8;
      next.disabled = rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 8;
    };
    const go = (n) =>
      rail.scrollBy({
        left: n * (rail.clientWidth - 80),
        behavior: still.matches ? "auto" : "smooth",
      });
    prev.addEventListener("click", () => go(-1));
    next.addEventListener("click", () => go(1));
    rail.addEventListener("scroll", ends, { passive: true });
    addEventListener("resize", ends);
    ends();
  }

  /* 0 → 40 years, once per visit */
  const count = document.querySelector("[data-count]");
  if (count && first) {
    const end = Number(count.dataset.count),
      t0 = performance.now() + 250;
    const tick = (t) => {
      const p = Math.min(1, Math.max(0, (t - t0) / 1000));
      count.textContent = String(Math.round(end * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* parts below the screen rise as they come in, once per visit */
  if (first && "IntersectionObserver" in window) {
    const seen = new IntersectionObserver(
      (list) => {
        list
          .filter((x) => x.isIntersecting)
          .forEach((x, i) => {
            seen.unobserve(x.target);
            x.target.animate(
              [
                { opacity: 0, transform: "translateY(16px)" },
                { opacity: 1, transform: "none" },
              ],
              { duration: 450, delay: i * 45, easing: OUT, fill: "backwards" },
            );
            x.target.classList.remove("wait");
          });
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    document.querySelectorAll(".works, .asks > h2, .reveal").forEach((el) => {
      if (el.getBoundingClientRect().top > innerHeight) {
        el.classList.add("wait");
        seen.observe(el);
      }
    });
  }

  /* a question opens and closes smoothly */
  document.querySelectorAll("details.ask").forEach((d) => {
    let run = null;
    d.firstElementChild.addEventListener("click", (e) => {
      if (still.matches) return;
      e.preventDefault();
      const opening = !d.open || d.classList.contains("closing");
      const from = d.offsetHeight;
      run?.cancel();
      d.classList.toggle("closing", !opening);
      if (opening) d.open = true;
      const shut = d.firstElementChild.offsetHeight;
      const to = opening ? shut + d.lastElementChild.offsetHeight : shut;
      const now = d.animate([{ height: `${from}px` }, { height: `${to}px` }], {
        duration: opening ? 280 : 200,
        easing: OUT,
      });
      run = now;
      now.onfinish = () => {
        if (!opening) {
          d.open = false;
          d.classList.remove("closing");
        }
        run = null;
      };
    });
  });

  keep.set("seen", "1");
})();
