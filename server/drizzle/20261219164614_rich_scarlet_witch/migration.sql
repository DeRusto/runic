CREATE TABLE `duel_stakes` (
	`account_id` integer PRIMARY KEY,
	`opponent_account_id` integer NOT NULL,
	`stake` text NOT NULL,
	CONSTRAINT `fk_duel_stakes_account_id_accounts_id_fk` FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`),
	CONSTRAINT `fk_duel_stakes_opponent_account_id_accounts_id_fk` FOREIGN KEY (`opponent_account_id`) REFERENCES `accounts`(`id`)
);
