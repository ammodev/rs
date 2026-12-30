import { and, asc, count, countDistinct, desc, eq, getTableColumns, gte, inArray, sql, type SQL } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { istRichtig } from "./bewertung.ts";
import { transaktion, type Db } from "./db.ts";
import { Hinweis, holeFrage } from "./dienst.ts";
import { pruefeFrage } from "./pruefen.ts";
import { antworten, fragen, meldungen as meldungenTabelle, nutzer, themen } from "./schema.ts";
import type { AuswahlDaten, FragenDaten, TextDaten, Typ } from "./typen.ts";

// Diese Funktionen bedienen den MCP. Namen der Lernenden gibt keine davon heraus.

export type NeueFrage = {
  thema: string;
  typ: "single" | "multiple" | "text";
  frage: string;
  erklaerung?: string;
  optionen?: AuswahlDaten["optionen"];
  punkte?: TextDaten["punkte"];
  noetig?: number;
};

function baueDaten(f: Pick<NeueFrage, "optionen" | "punkte" | "noetig">, typ: Typ): FragenDaten {
  if (typ === "text") return { noetig: f.noetig ?? f.punkte?.length ?? 0, punkte: f.punkte ?? [] };
  return { optionen: f.optionen ?? [] };
}

function pruefeThema(db: Db, slug: string) {
  if (!db.select({ slug: themen.slug }).from(themen).where(eq(themen.slug, slug)).get()) throw new Hinweis(`Unbekanntes Thema „${slug}“`);
}

const zaehle = (db: Db, tabelle: SQLiteTable, wo?: SQL) => db.select({ n: count() }).from(tabelle).where(wo).get()!.n;

export function uebersicht(db: Db) {
  const vomTyp = (typ: Typ) => sql<number>`COALESCE(SUM(${fragen.typ} = ${typ}), 0)`;
  return {
    themen: db.select({
      slug: themen.slug, titel: themen.titel, aktiv: count(fragen.id),
      single: vomTyp("single"), multiple: vomTyp("multiple"), text: vomTyp("text"), bild: vomTyp("bild"),
    }).from(themen).leftJoin(fragen, and(eq(fragen.thema, themen.slug), eq(fragen.aktiv, true)))
      .groupBy(themen.slug).orderBy(themen.sortierung).all(),
    aktive_fragen: zaehle(db, fragen, eq(fragen.aktiv, true)),
    inaktive_fragen: zaehle(db, fragen, eq(fragen.aktiv, false)),
    lernende: zaehle(db, nutzer),
    antworten: zaehle(db, antworten),
    offene_meldungen: zaehle(db, meldungenTabelle, eq(meldungenTabelle.erledigt, false)),
  };
}

export function suche(db: Db, o: { thema?: string; typ?: Typ; text?: string; aktiv?: boolean; limit: number; offset: number }) {
  const enthaelt = (spalte: typeof fragen.frage | typeof fragen.daten) => sql`instr(lower(${spalte}), lower(${o.text}))`;
  const bedingung = and(
    eq(fragen.aktiv, o.aktiv !== false),
    o.thema ? eq(fragen.thema, o.thema) : undefined,
    o.typ ? eq(fragen.typ, o.typ) : undefined,
    o.text ? sql`(${enthaelt(fragen.frage)} OR ${enthaelt(fragen.daten)})` : undefined,
  );
  return {
    treffer: db.select({ n: count() }).from(fragen).where(bedingung).get()!.n,
    fragen: db.select({ id: fragen.id, thema: fragen.thema, typ: fragen.typ, frage: fragen.frage }).from(fragen)
      .where(bedingung).orderBy(fragen.id).limit(o.limit).offset(o.offset).all(),
  };
}

export function legeAn(db: Db, neue: NeueFrage[]) {
  return transaktion(db, () =>
    neue.map((f, i) => {
      pruefeThema(db, f.thema);
      const daten = baueDaten(f, f.typ);
      const fehler = pruefeFrage(f.typ, f.frage, daten);
      const gleiche = and(eq(fragen.frage, f.frage.trim()), eq(fragen.typ, f.typ), eq(fragen.aktiv, true));
      if (zaehle(db, fragen, gleiche)) fehler.push("Die Frage existiert schon");
      if (fehler.length) throw new Hinweis(`Frage ${i + 1}: ${fehler.join(", ")}. Es wurde nichts gespeichert.`);
      const r = db.insert(fragen)
        .values({ thema: f.thema, typ: f.typ, frage: f.frage.trim(), daten, erklaerung: f.erklaerung, bearbeitet: true, erstellt: Date.now() }).run();
      return Number(r.lastInsertRowid);
    }),
  );
}

export function aendere(db: Db, id: number, a: Partial<Omit<NeueFrage, "typ">> & { aktiv?: boolean }) {
  const alt = holeFrage(db, id);
  if (a.thema) pruefeThema(db, a.thema);
  const inhaltNeu = a.optionen || a.punkte || a.noetig !== undefined;
  if (inhaltNeu && alt.typ === "bild") throw new Hinweis("Bei Bildfragen lassen sich nur Text, Erklärung, Thema und Status ändern.");
  if (alt.typ === "text" ? a.optionen : a.punkte || a.noetig !== undefined) throw new Hinweis(`Diese Felder passen nicht zum Typ ${alt.typ}.`);
  const daten = !inhaltNeu ? alt.daten : baueDaten({ ...(alt.daten as object), ...a }, alt.typ);
  const frage = a.frage?.trim() ?? alt.frage;
  const fehler = pruefeFrage(alt.typ, frage, daten);
  if (fehler.length) throw new Hinweis(fehler.join(", "));
  const werte = { thema: a.thema, frage, daten, erklaerung: a.erklaerung, aktiv: a.aktiv, bearbeitet: true };
  // Alte Antworten beziehen sich auf Optionsnummern. Ändert sich der Inhalt, entsteht deshalb eine neue Frage.
  if (inhaltNeu && zaehle(db, antworten, eq(antworten.frageId, id))) {
    return transaktion(db, () => {
      db.update(fragen).set({ aktiv: false, bearbeitet: true }).where(eq(fragen.id, id)).run();
      const r = db.insert(fragen).values({
        ...werte, thema: a.thema ?? alt.thema, typ: alt.typ, erklaerung: a.erklaerung ?? alt.erklaerung, erstellt: Date.now(),
      }).run();
      return { id: Number(r.lastInsertRowid), ersetzt: id };
    });
  }
  // Felder mit undefined lässt Drizzle unverändert
  db.update(fragen).set(werte).where(eq(fragen.id, id)).run();
  return { id };
}

export type Sortierung = "schwierigste" | "leichteste" | "meiste_antworten" | "meiste_meldungen" | "meiste_korrekturen";

export function auswertung(db: Db, o: { thema?: string; typ?: Typ; sortierung: Sortierung; min_antworten: number; limit: number }) {
  const anzahl = count(antworten.id);
  const schnitt = sql<number | null>`ROUND(AVG(${antworten.punkte}), 2)`;
  const korrigiert = sql<number>`COALESCE(SUM(${antworten.korrigiert}), 0)`;
  // Tabellennamen ausgeschrieben, weil sich die Unterabfrage auf die äußere Frage bezieht
  const offen = sql<number>`(SELECT COUNT(*) FROM meldungen WHERE meldungen.frage_id = fragen.id AND meldungen.erledigt = 0)`;
  const ordnung: Record<Sortierung, SQL[]> = {
    schwierigste: [asc(schnitt), desc(anzahl)],
    leichteste: [desc(schnitt), desc(anzahl)],
    meiste_antworten: [desc(anzahl)],
    meiste_meldungen: [desc(offen), desc(anzahl)],
    meiste_korrekturen: [desc(korrigiert), desc(anzahl)],
  };
  return db.select({
    id: fragen.id, thema: fragen.thema, typ: fragen.typ, frage: fragen.frage, antworten: anzahl,
    lernende: countDistinct(antworten.nutzerId), schnitt, ganz_richtig: sql<number | null>`ROUND(AVG(${antworten.punkte} >= 0.999), 2)`,
    selbst_korrigiert: korrigiert, offene_meldungen: offen,
  }).from(fragen).leftJoin(antworten, eq(antworten.frageId, fragen.id))
    .where(and(eq(fragen.aktiv, true), o.thema ? eq(fragen.thema, o.thema) : undefined, o.typ ? eq(fragen.typ, o.typ) : undefined))
    .groupBy(fragen.id).having(gte(anzahl, o.min_antworten)).orderBy(...ordnung[o.sortierung]).limit(o.limit).all();
}

export function frageDetail(db: Db, id: number) {
  const f = holeFrage(db, id);
  const status = db.select({ aktiv: fragen.aktiv, bearbeitet: fragen.bearbeitet }).from(fragen).where(eq(fragen.id, id)).get()!;
  const gegeben = db.select({ punkte: antworten.punkte, korrigiert: antworten.korrigiert, antwort: antworten.antwort }).from(antworten)
    .where(eq(antworten.frageId, id)).orderBy(desc(antworten.id)).limit(1000).all();
  let verteilung: unknown;
  if (f.typ === "single" || f.typ === "multiple") {
    verteilung = (f.daten as AuswahlDaten).optionen.map((o, i) => ({
      ...o, gewaehlt: gegeben.filter((a) => Array.isArray(a.antwort) && (a.antwort as unknown[]).includes(i)).length,
    }));
  } else if (f.typ === "text") {
    verteilung = { nicht_voll_gewertete_oder_korrigierte_antworten: gegeben
      .filter((a) => a.antwort && (a.korrigiert || !istRichtig(a.punkte))).slice(0, 20) };
  }
  const { id: mId, text, erledigt } = getTableColumns(meldungenTabelle);
  return {
    ...f, ...status, antworten_ausgewertet: gegeben.length, verteilung,
    meldungen: db.select({ id: mId, text, erledigt }).from(meldungenTabelle).where(eq(meldungenTabelle.frageId, id)).all(),
  };
}

export function meldungen(db: Db, limit: number) {
  const m = meldungenTabelle;
  return db.select({ id: m.id, frage_id: m.frageId, frage: fragen.frage, text: m.text }).from(m)
    .innerJoin(fragen, eq(fragen.id, m.frageId)).where(eq(m.erledigt, false)).orderBy(m.id).limit(limit).all();
}

export function erledige(db: Db, ids: number[]) {
  const m = meldungenTabelle;
  return { erledigt: db.update(m).set({ erledigt: true }).where(and(inArray(m.id, ids), eq(m.erledigt, false))).run().changes };
}
