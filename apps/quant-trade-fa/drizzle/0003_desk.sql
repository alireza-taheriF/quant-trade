CREATE TABLE store_config(id INTEGER PRIMARY KEY, prices TEXT NOT NULL, wallet TEXT NOT NULL, network TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE support_state(chat TEXT PRIMARY KEY, started INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE tg_seen(id TEXT PRIMARY KEY, received INTEGER NOT NULL);
--> statement-breakpoint
ALTER TABLE quotes ADD COLUMN destination TEXT;
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN payment_kind TEXT DEFAULT 'bank';
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN webhook INTEGER DEFAULT 0;
