CREATE INDEX `trades_account_id_idx` ON `trades` (`account_id`,`traded_at`,`id`);--> statement-breakpoint
CREATE INDEX `trades_other_account_id_idx` ON `trades` (`other_account_id`,`traded_at`,`id`);