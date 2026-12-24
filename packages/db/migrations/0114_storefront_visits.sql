-- AirPlus full visitor journey (owner, 12 Dec 2026: "track everything we can on every visitor",
-- with a cookie consent banner from the first visit).
--
-- Unlike storefront_events (0087, anonymous, day-scoped, kept for everyone), this table holds a
-- persistent visitor id and is written ONLY for browsers whose ap_consent cookie says yes to
-- analytics. /api/collect checks that cookie server-side before inserting. A visitor who changes
-- their mind to "no" gets the id cookie deleted, so nothing new joins their old rows.
CREATE TABLE `storefront_visits` (
  `id` text PRIMARY KEY NOT NULL,
  `occurred_at` integer NOT NULL,              -- epoch ms, server clock
  `kind` text NOT NULL,                        -- page_view | product_view | click | add_to_cart | checkout_start | search | tap | scroll | page_time | consent
  `visitor_id` text NOT NULL,                  -- ap_vid cookie, 1 year
  `session_id` text NOT NULL,                  -- one browser tab session
  `customer_id` text,                          -- signed-in member, when there is one
  `path` text,
  `query` text,                                -- full query string (search words, UTM, filters)
  `title` text,
  `product_id` text,
  `detail` text,                               -- search words, tapped label, scroll %, seconds
  `referrer` text,                             -- full referrer URL on arrival
  `utm_source` text,
  `utm_medium` text,
  `utm_campaign` text,
  `utm_term` text,
  `utm_content` text,
  `click_id` text,                             -- gclid / fbclid / ttclid / ldtag_cl as name:value
  `device` text,                               -- phone | tablet | computer
  `os` text,
  `browser` text,
  `screen` text,
  `lang` text,
  `country` text,                              -- from Cloudflare, not GPS
  `region` text,
  `city` text
);
CREATE INDEX `storefront_visits_time` ON `storefront_visits` (`occurred_at`);
CREATE INDEX `storefront_visits_visitor` ON `storefront_visits` (`visitor_id`, `occurred_at`);
CREATE INDEX `storefront_visits_customer` ON `storefront_visits` (`customer_id`, `occurred_at`);
