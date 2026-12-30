import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { and, eq, isNotNull, ne, or, sql } from "drizzle-orm";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { parseDatei, type SeedFrage, type SeedThema } from "./parser.ts";
import { pruefeFrage } from "./pruefen.ts";
import { fragen as fragenTabelle, themen as themenTabelle } from "./schema.ts";
import type { BildDaten } from "./typen.ts";

export type Db = BetterSQLite3Database & { $client: Database.Database };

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
export function seede(db: Db, ordner: string) {
  const { themen, fragen } = ladeSeed(ordner);
  const f = fragenTabelle;
  transaktion(db, () => {
    themen.forEach((t, sortierung) => {
      const { slug, titel, beschreibung, lehrplan } = t;
      const werte = { titel, beschreibung, lehrplan, sortierung };
      db.insert(themenTabelle).values({ slug, ...werte }).onConflictDoUpdate({ target: themenTabelle.slug, set: werte }).run();
    });
    const vorhanden = new Set<string>();
    for (const { thema, typ, frage, daten, erklaerung } of fragen) {
      const seedSchluessel = hash(`${typ}|${frage}`);
      if (vorhanden.has(seedSchluessel)) throw new Error(`Doppelte Frage: ${frage}`);
      vorhanden.add(seedSchluessel);
      const werte = { seedHash: hash(thema + JSON.stringify(daten) + erklaerung), thema, daten, erklaerung };
      db.insert(f).values({ seedSchluessel, typ, frage, ...werte, erstellt: Date.now() }).onConflictDoUpdate({
        target: f.seedSchluessel,
        set: { ...werte, aktiv: true },
        setWhere: and(eq(f.bearbeitet, false), or(ne(f.seedHash, werte.seedHash), eq(f.aktiv, false))),
      }).run();
    }
    const alte = db.select({ id: f.id, schluessel: f.seedSchluessel }).from(f)
      .where(and(isNotNull(f.seedSchluessel), eq(f.bearbeitet, false), eq(f.aktiv, true))).all();
    for (const a of alte) if (!vorhanden.has(a.schluessel!)) db.update(f).set({ aktiv: false }).where(eq(f.id, a.id)).run();
  });
}

/** Alles in fn läuft in einer Transaktion, weil es nur diese eine Verbindung gibt. */
export function transaktion<T>(db: Db, fn: () => T): T {
  return db.transaction(fn, { behavior: "immediate" });
}

/** Spielt offene Migrationen ein und legt vorher neben der Datenbank eine Sicherung ab. */
function migriere(db: Db, pfad: string, migrationsFolder: string) {
  const tabelle = (name: string) => db.get(sql`SELECT 1 FROM sqlite_master WHERE type='table' AND name=${name}`);
  const erledigt = tabelle("__drizzle_migrations")
    ? (db.get<{ n: number }>(sql`SELECT COALESCE(MAX(created_at), 0) n FROM __drizzle_migrations`)).n
    : 0;
  const offen = readMigrationFiles({ migrationsFolder }).filter((m) => m.folderMillis > erledigt);
  if (!offen.length) return;
  if (!tabelle("fragen")) return migrate(db, { migrationsFolder });
  const bestand = () => JSON.stringify(db.get(sql`SELECT (SELECT COUNT(*) FROM nutzer) nutzer, (SELECT COUNT(*) FROM antworten) antworten,
    (SELECT COUNT(*) FROM stand) stand, (SELECT COUNT(*) FROM pruefungen) pruefungen`));
  const sicherung = `${pfad}.vor-${offen.at(-1)!.folderMillis}`;
  if (!existsSync(sicherung)) db.run(sql`VACUUM INTO ${sicherung}`);
  const vorher = bestand();
  migrate(db, { migrationsFolder });
  console.log(`Migration: ${offen.length} eingespielt. Vorher ${vorher}, nachher ${bestand()}. Sicherung: ${sicherung}`);
}

export function oeffne(pfad: string, seedOrdner: string, migrationen = "drizzle"): Db {
  if (pfad !== ":memory:") mkdirSync(dirname(pfad), { recursive: true });
  const client = new Database(pfad, { timeout: 5000 });
  client.pragma("journal_mode = WAL");
  client.pragma("foreign_keys = ON");
  client.pragma("synchronous = NORMAL");
  const db = drizzle(client);
  migriere(db, pfad, migrationen);
  seede(db, seedOrdner);
  return db;
}

const global = globalThis as { __rsDb?: Db };

export function db(): Db {
  const wurzel = process.cwd();
  return (global.__rsDb ??= oeffne(
    process.env.DB_PFAD || join(/* turbopackIgnore: true */ wurzel, "var", "rs.db"),
    join(/* turbopackIgnore: true */ wurzel, "data"),
    join(/* turbopackIgnore: true */ wurzel, "drizzle"),
  ));
}
