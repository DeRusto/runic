CREATE TABLE `duels` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`ended_at` integer NOT NULL,
	`account_id` integer NOT NULL,
	`opponent_account_id` integer NOT NULL,
	`stake` text NOT NULL,
	`opponent_stake` text NOT NULL,
	`options` text NOT NULL,
	`result` text NOT NULL,
	`winner_account_id` integer,
	CONSTRAINT `fk_duels_account_id_accounts_id_fk` FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`),
	CONSTRAINT `fk_duels_opponent_account_id_accounts_id_fk` FOREIGN KEY (`opponent_account_id`) REFERENCES `accounts`(`id`),
	CONSTRAINT `fk_duels_winner_account_id_accounts_id_fk` FOREIGN KEY (`winner_account_id`) REFERENCES `accounts`(`id`)
);
