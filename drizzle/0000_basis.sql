-- IF NOT EXISTS, weil es Datenbanken aus der Zeit vor Drizzle gibt, die dieses Schema schon haben.
CREATE TABLE IF NOT EXISTS `antworten` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nutzer_id` integer NOT NULL,
	`frage_id` integer NOT NULL,
	`pruefung_id` integer,
	`antwort` text NOT NULL,
	`punkte` real NOT NULL,
	`korrigiert` integer DEFAULT false NOT NULL,
	`zeit` integer NOT NULL,
	FOREIGN KEY (`nutzer_id`) REFERENCES `nutzer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`frage_id`) REFERENCES `fragen`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pruefung_id`) REFERENCES `pruefungen`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `antworten_nutzer` ON `antworten` (`nutzer_id`,`frage_id`,`zeit`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `antworten_frage` ON `antworten` (`frage_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `antworten_pruefung` ON `antworten` (`pruefung_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `fragen` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`seed_schluessel` text,
	`seed_hash` text,
	`thema` text NOT NULL,
	`typ` text NOT NULL,
	`frage` text NOT NULL,
	`daten` text NOT NULL,
	`erklaerung` text DEFAULT '' NOT NULL,
	`aktiv` integer DEFAULT true NOT NULL,
	`bearbeitet` integer DEFAULT false NOT NULL,
	`erstellt` integer NOT NULL,
	FOREIGN KEY (`thema`) REFERENCES `themen`(`slug`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "fragen_typ" CHECK("fragen"."typ" IN ('single','multiple','text','bild'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `fragen_seed_schluessel_unique` ON `fragen` (`seed_schluessel`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `fragen_thema` ON `fragen` (`thema`,`aktiv`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `meldungen` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`frage_id` integer NOT NULL,
	`nutzer_id` integer NOT NULL,
	`text` text NOT NULL,
	`zeit` integer NOT NULL,
	`erledigt` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`frage_id`) REFERENCES `fragen`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`nutzer_id`) REFERENCES `nutzer`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `nutzer` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`name_schluessel` text NOT NULL,
	`erstellt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `nutzer_name_schluessel_unique` ON `nutzer` (`name_schluessel`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `pruefungen` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nutzer_id` integer NOT NULL,
	`format` text NOT NULL,
	`fragen` text NOT NULL,
	`antworten` text DEFAULT '{}' NOT NULL,
	`begonnen` integer NOT NULL,
	`endet` integer,
	`abgegeben` integer,
	FOREIGN KEY (`nutzer_id`) REFERENCES `nutzer`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `pruefungen_nutzer` ON `pruefungen` (`nutzer_id`,`abgegeben`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `stand` (
	`nutzer_id` integer NOT NULL,
	`frage_id` integer NOT NULL,
	`stufe` integer NOT NULL,
	`faellig` integer NOT NULL,
	PRIMARY KEY(`nutzer_id`, `frage_id`),
	FOREIGN KEY (`nutzer_id`) REFERENCES `nutzer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`frage_id`) REFERENCES `fragen`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `themen` (
	`slug` text PRIMARY KEY NOT NULL,
	`titel` text NOT NULL,
	`beschreibung` text NOT NULL,
	`lehrplan` text NOT NULL,
	`sortierung` integer NOT NULL
);
