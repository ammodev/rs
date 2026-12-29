import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseDatei, type SeedFrage, type SeedThema } from "./parser.ts";
import { pruefeFrage } from "./pruefen.ts";
import type { BildDaten } from "./typen.ts";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS themen (
  slug TEXT PRIMARY KEY, titel TEXT NOT NULL, beschreibung TEXT NOT NULL,
  lehrplan TEXT NOT NULL, sortierung INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fragen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seed_schluessel TEXT UNIQUE,
  seed_hash TEXT,
  thema TEXT NOT NULL REFERENCES themen(slug),
  typ TEXT NOT NULL CHECK (typ IN ('single','multiple','text','bild')),
  frage TEXT NOT NULL, daten TEXT NOT NULL, erklaerung TEXT NOT NULL DEFAULT '',
  aktiv INTEGER NOT NULL DEFAULT 1,
  bearbeitet INTEGER NOT NULL DEFAULT 0,
  erstellt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fragen_thema ON fragen(thema, aktiv);
CREATE TABLE IF NOT EXISTS nutzer (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
  name_schluessel TEXT NOT NULL UNIQUE, erstellt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pruefungen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nutzer_id INTEGER NOT NULL REFERENCES nutzer(id),
  format TEXT NOT NULL, fragen TEXT NOT NULL, antworten TEXT NOT NULL DEFAULT '{}',
  begonnen INTEGER NOT NULL, endet INTEGER, abgegeben INTEGER
);
CREATE INDEX IF NOT EXISTS pruefungen_nutzer ON pruefungen(nutzer_id, abgegeben);
CREATE TABLE IF NOT EXISTS antworten (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nutzer_id INTEGER NOT NULL REFERENCES nutzer(id),
  frage_id INTEGER NOT NULL REFERENCES fragen(id),
  pruefung_id INTEGER REFERENCES pruefungen(id),
  antwort TEXT NOT NULL, punkte REAL NOT NULL,
  korrigiert INTEGER NOT NULL DEFAULT 0,
  zeit INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS antworten_nutzer ON antworten(nutzer_id, frage_id, zeit);
CREATE INDEX IF NOT EXISTS antworten_frage ON antworten(frage_id);
CREATE INDEX IF NOT EXISTS antworten_pruefung ON antworten(pruefung_id);
CREATE TABLE IF NOT EXISTS stand (
  nutzer_id INTEGER NOT NULL REFERENCES nutzer(id),
  frage_id INTEGER NOT NULL REFERENCES fragen(id),
  stufe INTEGER NOT NULL, faellig INTEGER NOT NULL,
  PRIMARY KEY (nutzer_id, frage_id)
);
CREATE TABLE IF NOT EXISTS meldungen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  frage_id INTEGER NOT NULL REFERENCES fragen(id),
  nutzer_id INTEGER NOT NULL REFERENCES nutzer(id),
  text TEXT NOT NULL, zeit INTEGER NOT NULL, erledigt INTEGER NOT NULL DEFAULT 0
);
`;

const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);

export function ladeSeed(ordner: string): { themen: SeedThema[]; fragen: SeedFrage[] } {
  const themen: SeedThema[] = [];
  const fragen: SeedFrage[] = [];
  const texte = join(ordner, "fragen");
  for (const datei of readdirSync(texte).filter((d) => d.endsWith(".txt")).sort()) {
    const e = parseDatei(readFileSync(join(texte, datei), "utf8"), datei);
    themen.push(e.thema);
    fragen.push(...e.fragen);
  }
  const bilder = join(ordner, "bilder.json");
  if (existsSync(bilder)) {
    type Eintrag = BildDaten & { thema: string; frage: string; erklaerung: string };
    for (const { thema, frage, erklaerung, ...daten } of JSON.parse(readFileSync(bilder, "utf8")) as Eintrag[]) {
      const fehler = pruefeFrage("bild", frage, daten);
      if (!themen.some((t) => t.slug === thema)) fehler.push(`Unbekanntes Thema ${thema}`);
      if (fehler.length) throw new Error(`${daten.datei}: ${fehler.join(", ")}`);
      fragen.push({ thema, typ: "bild", frage, daten, erklaerung });
    }
  }
  return { themen, fragen };
}

/**
 * Gleicht die mitgelieferten Fragen mit der Datenbank ab. Fragen, die über den
 * MCP bearbeitet oder angelegt wurden, bleiben unangetastet.
 */
export function seede(db: DatabaseSync, ordner: string) {
  const { themen, fragen } = ladeSeed(ordner);
  const thema = db.prepare(`INSERT INTO themen VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET
    titel=excluded.titel, beschreibung=excluded.beschreibung, lehrplan=excluded.lehrplan, sortierung=excluded.sortierung`);
  const einfuegen = db.prepare(`INSERT INTO fragen (seed_schluessel, seed_hash, thema, typ, frage, daten, erklaerung, erstellt)
    VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(seed_schluessel) DO UPDATE SET
    seed_hash=excluded.seed_hash, thema=excluded.thema, daten=excluded.daten, erklaerung=excluded.erklaerung, aktiv=1
    WHERE bearbeitet=0 AND (seed_hash<>excluded.seed_hash OR aktiv=0)`);
  transaktion(db, () => {
    themen.forEach((t, i) => thema.run(t.slug, t.titel, t.beschreibung, t.lehrplan, i));
    const vorhanden = new Set<string>();
    for (const f of fragen) {
      const schluessel = hash(`${f.typ}|${f.frage}`);
      if (vorhanden.has(schluessel)) throw new Error(`Doppelte Frage: ${f.frage}`);
      vorhanden.add(schluessel);
      const daten = JSON.stringify(f.daten);
      einfuegen.run(schluessel, hash(f.thema + daten + f.erklaerung), f.thema, f.typ, f.frage, daten, f.erklaerung, Date.now());
    }
    const alte = db.prepare("SELECT id, seed_schluessel s FROM fragen WHERE seed_schluessel IS NOT NULL AND bearbeitet=0 AND aktiv=1").all();
    for (const a of alte) if (!vorhanden.has(a.s as string)) db.prepare("UPDATE fragen SET aktiv=0 WHERE id=?").run(a.id as number);
  });
}

export function transaktion<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function oeffne(pfad: string, seedOrdner: string): DatabaseSync {
  if (pfad !== ":memory:") mkdirSync(dirname(pfad), { recursive: true });
  const db = new DatabaseSync(pfad);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=NORMAL;");
  db.exec(SCHEMA);
  seede(db, seedOrdner);
  return db;
}

const global = globalThis as { __rsDb?: DatabaseSync };

export function db(): DatabaseSync {
  return (global.__rsDb ??= oeffne(
    process.env.DB_PFAD || join(/* turbopackIgnore: true */ process.cwd(), "var", "rs.db"),
    join(/* turbopackIgnore: true */ process.cwd(), "data"),
  ));
}
