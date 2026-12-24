-- Bug hunt, 24 Dec 2026: the lists that slowed down as the shop grew.
--
-- Indexes only: no table, column or row changes, so the Worker already live keeps working before
-- and after. The bills list looked through EVERY bill line for EVERY bill (2,000 bills read 24
-- million rows); with the first index it reads each bill's own lines.
CREATE INDEX IF NOT EXISTS onsite_sale_lines_sale_idx ON onsite_sale_lines (onsite_sale_id);
CREATE INDEX IF NOT EXISTS onsite_sales_stage_created_idx ON onsite_sales (stage, created_at);
CREATE INDEX IF NOT EXISTS ledger_source_idx ON stock_ledger_entries (source_type, source_id);
CREATE INDEX IF NOT EXISTS ledger_created_idx ON stock_ledger_entries (created_at);
