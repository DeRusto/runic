CREATE INDEX `duels_account_id_idx` ON `duels` (`account_id`,`ended_at`,`id`);--> statement-breakpoint
CREATE INDEX `duels_opponent_account_id_idx` ON `duels` (`opponent_account_id`,`ended_at`,`id`);