import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { Antwort, FragenDaten, PruefungsFormat } from "./typen.ts";

// Zeiten sind Millisekunden seit 1970 als integer.

export const themen = sqliteTable("themen", {
  slug: text().primaryKey(),
  titel: text().notNull(),
  beschreibung: text().notNull(),
  lehrplan: text().notNull(),
  sortierung: integer().notNull(),
});

export const fragen = sqliteTable("fragen", {
  id: integer().primaryKey({ autoIncrement: true }),
  seedSchluessel: text("seed_schluessel").unique(),
  seedHash: text("seed_hash"),
  thema: text().notNull().references(() => themen.slug),
  typ: text({ enum: ["single", "multiple", "text", "bild"] }).notNull(),
  frage: text().notNull(),
  daten: text({ mode: "json" }).$type<FragenDaten>().notNull(),
  erklaerung: text().notNull().default(""),
  aktiv: integer({ mode: "boolean" }).notNull().default(true),
  bearbeitet: integer({ mode: "boolean" }).notNull().default(false),
  erstellt: integer().notNull(),
}, (t) => [
  index("fragen_thema").on(t.thema, t.aktiv),
  check("fragen_typ", sql`${t.typ} IN ('single','multiple','text','bild')`),
]);

export const nutzer = sqliteTable("nutzer", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull(),
  nameSchluessel: text("name_schluessel").notNull().unique(),
  erstellt: integer().notNull(),
});

export const pruefungen = sqliteTable("pruefungen", {
  id: integer().primaryKey({ autoIncrement: true }),
  nutzerId: integer("nutzer_id").notNull().references(() => nutzer.id),
  format: text().$type<PruefungsFormat>().notNull(),
  fragen: text({ mode: "json" }).$type<number[]>().notNull(),
  antworten: text({ mode: "json" }).$type<Record<string, Antwort>>().notNull().default({}),
  begonnen: integer().notNull(),
  endet: integer(),
  abgegeben: integer(),
}, (t) => [index("pruefungen_nutzer").on(t.nutzerId, t.abgegeben)]);

export const antworten = sqliteTable("antworten", {
  id: integer().primaryKey({ autoIncrement: true }),
  nutzerId: integer("nutzer_id").notNull().references(() => nutzer.id),
  frageId: integer("frage_id").notNull().references(() => fragen.id),
  pruefungId: integer("pruefung_id").references(() => pruefungen.id),
  // Eine leere Antwort steht als JSON "null" in der Spalte, siehe alsJson in dienst.ts
  antwort: text({ mode: "json" }).$type<Antwort>().notNull(),
  punkte: real().notNull(),
  korrigiert: integer({ mode: "boolean" }).notNull().default(false),
  zeit: integer().notNull(),
}, (t) => [
  index("antworten_nutzer").on(t.nutzerId, t.frageId, t.zeit),
  index("antworten_frage").on(t.frageId),
  index("antworten_pruefung").on(t.pruefungId),
]);

export const stand = sqliteTable("stand", {
  nutzerId: integer("nutzer_id").notNull().references(() => nutzer.id),
  frageId: integer("frage_id").notNull().references(() => fragen.id),
  stufe: integer().notNull(),
  faellig: integer().notNull(),
}, (t) => [primaryKey({ columns: [t.nutzerId, t.frageId] })]);

export const meldungen = sqliteTable("meldungen", {
  id: integer().primaryKey({ autoIncrement: true }),
  frageId: integer("frage_id").notNull().references(() => fragen.id),
  nutzerId: integer("nutzer_id").notNull().references(() => nutzer.id),
  text: text().notNull(),
  zeit: integer().notNull(),
  erledigt: integer({ mode: "boolean" }).notNull().default(false),
});
