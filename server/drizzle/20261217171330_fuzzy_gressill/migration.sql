CREATE TABLE `trades` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`traded_at` integer NOT NULL,
	`account_id` integer NOT NULL,
	`other_account_id` integer NOT NULL,
	`offer` text NOT NULL,
	`other_offer` text NOT NULL,
	CONSTRAINT `fk_trades_account_id_accounts_id_fk` FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`),
	CONSTRAINT `fk_trades_other_account_id_accounts_id_fk` FOREIGN KEY (`other_account_id`) REFERENCES `accounts`(`id`)
);
