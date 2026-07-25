CREATE TABLE `word_progress` (
	`user_email` text NOT NULL,
	`day` integer NOT NULL,
	`word_id` text NOT NULL,
	`status` text NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	PRIMARY KEY(`user_email`, `word_id`)
);
--> statement-breakpoint
CREATE INDEX `word_progress_user_day_idx` ON `word_progress` (`user_email`,`day`);