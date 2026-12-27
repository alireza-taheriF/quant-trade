CREATE TABLE members (
 uid TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, signature TEXT NOT NULL, terms_version TEXT NOT NULL, terms_text TEXT NOT NULL, signed INTEGER NOT NULL,
 role TEXT NOT NULL DEFAULT 'member', status TEXT NOT NULL DEFAULT 'pending', request_id TEXT NOT NULL UNIQUE,
 approved INTEGER, expires INTEGER, plan INTEGER NOT NULL DEFAULT 2, notified INTEGER DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE invoices (
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES members(uid), plan INTEGER NOT NULL, amount INTEGER NOT NULL, reference TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', resolved INTEGER, notified INTEGER DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_pending ON invoices(uid) WHERE status='pending';
--> statement-breakpoint
CREATE TABLE settings (id INTEGER PRIMARY KEY, cipher TEXT NOT NULL, payment TEXT NOT NULL, offset INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE trades (
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES members(uid), symbol TEXT NOT NULL, capital INTEGER NOT NULL, entry TEXT NOT NULL, started INTEGER NOT NULL, exit_price TEXT, ended INTEGER, profit INTEGER, note TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_open ON trades(uid,symbol) WHERE ended IS NULL;
--> statement-breakpoint
CREATE INDEX by_owner ON trades(uid, started);
--> statement-breakpoint
CREATE TABLE connections(uid TEXT PRIMARY KEY REFERENCES members(uid),cipher TEXT NOT NULL,mask TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE positions(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES members(uid),symbol TEXT NOT NULL,status TEXT NOT NULL,entry TEXT,exit_fill TEXT,order_key TEXT NOT NULL UNIQUE,created INTEGER NOT NULL,ended INTEGER);
--> statement-breakpoint
CREATE UNIQUE INDEX one_live ON positions(uid,symbol) WHERE status IN ('opening','open','closing');
