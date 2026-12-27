CREATE TABLE owner_access (uid TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL, session_hash TEXT, expires INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0, last_try INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE quotes (id TEXT PRIMARY KEY, uid TEXT NOT NULL, plan INTEGER NOT NULL, days INTEGER NOT NULL, usd INTEGER NOT NULL, rate REAL NOT NULL, published INTEGER NOT NULL, amount INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN quote TEXT;
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN days INTEGER NOT NULL DEFAULT 30;
--> statement-breakpoint
CREATE UNIQUE INDEX invoice_quote ON invoices(quote);
