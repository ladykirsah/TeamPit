-- รายละเอียดสินค้า linked to its type (owner, 7 Dec 2026: "add more function on รายละเอียดสินค้า on
-- each product detail page: auto link, manual edit").
--
-- description_linked: 1 = ลิงก์อัตโนมัติ, the product's AirPlus คำอธิบาย also carries its type's text
-- (ตั้งค่าอะไหล่ › เกี่ยวกับสินค้าประเภทนี้ › คำอธิบาย) under its own, and follows every change to it;
-- 0 = only the product's own text (แก้เอง, products.description). Default 1 keeps every product as
-- it shows today.
ALTER TABLE `products` ADD COLUMN `description_linked` integer NOT NULL DEFAULT 1;
