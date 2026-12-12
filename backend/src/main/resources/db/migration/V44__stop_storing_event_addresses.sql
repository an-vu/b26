-- Visitor IP addresses were stored with every view and click and never read. Erase them and stop
-- requiring them. The columns stay for now so the previous backend keeps working during a deploy.
ALTER TABLE view_events ALTER COLUMN source_ip DROP NOT NULL;
ALTER TABLE click_events ALTER COLUMN source_ip DROP NOT NULL;
UPDATE view_events SET source_ip = NULL WHERE source_ip IS NOT NULL;
UPDATE click_events SET source_ip = NULL WHERE source_ip IS NOT NULL;
