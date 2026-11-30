ALTER TABLE `message` ADD `to_address` text;--> statement-breakpoint
ALTER TABLE `message` ADD `type` text DEFAULT 'received' NOT NULL;