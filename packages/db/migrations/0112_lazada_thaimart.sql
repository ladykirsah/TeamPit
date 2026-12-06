-- Lazada and ThaiMart sit next to Shopee (owner, 6 Dec 2026: "add Lazada and ThaiMart there"):
-- ข้อมูลร้าน gets a ค่าคอม row for each (kept in KV like Shopee's, no column here), and the product
-- page gets an on/off switch and a price for each. One shared stock across every channel, so
-- nothing about stock changes.
--
-- Like shopee_listed, the switches are bookkeeping only: there is no Lazada or ThaiMart connection,
-- the listing on their own sites is still done by hand. 1 = sold there.
ALTER TABLE products ADD COLUMN lazada_listed integer DEFAULT 0 NOT NULL;
ALTER TABLE products ADD COLUMN thaimart_listed integer DEFAULT 0 NOT NULL;
-- The price on each shop, kept by hand like shopee_price_satang. The shop's own fees (ค่าคอม Lazada,
-- ค่าคอม ThaiMart) come off it for the product page's profit.
ALTER TABLE pricing_profiles ADD COLUMN lazada_price_satang integer DEFAULT 0 NOT NULL;
ALTER TABLE pricing_profiles ADD COLUMN thaimart_price_satang integer DEFAULT 0 NOT NULL;
