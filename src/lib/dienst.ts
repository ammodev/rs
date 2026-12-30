import { and, asc, avg, count, desc, eq, getTableColumns, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { INTERVALLE, SICHER_AB, mische, naechsterStand, waehleFragen } from "./auswahl.ts";
import { bewerte, istRichtig, textTreffer } from "./bewertung.ts";
import { transaktion, type Db } from "./db.ts";
import { antworten, fragen, meldungen, nutzer as nutzerTabelle, pruefungen, stand, themen } from "./schema.ts";
import type { Antwort, AuswahlDaten, BildDaten, Frage, FrageOffen, Loesung, PruefungsFormat, TextDaten } from "./typen.ts";

/** Fehler, dessen Text der Nutzer sehen darf. */
export class Hinweis extends Error {
  status: number;
  constructor(text: string, status = 400) {
    super(text);
    this.status = status;
  }
}

const { id, thema, typ, frage, daten, erklaerung } = getTableColumns(fragen);
const frageSpalten = { id, thema, typ, frage, daten, erklaerung };

/** Drizzle macht aus null ein SQL-NULL, eine leere Antwort soll aber als JSON "null" gespeichert werden. */
const alsJson = (a: Antwort) => sql`${JSON.stringify(a)}`;

// ---------- Nutzer ----------

export type Nutzer = { id: number; name: string };

export function anmelden(db: Db, eingabe: unknown): Nutzer & { neu: boolean } {
  const name = typeof eingabe === "string" ? eingabe.normalize("NFC").replace(/\s+/g, " ").trim() : "";
  if (name.length < 2 || name.length > 40) throw new Hinweis("Der Name muss 2 bis 40 Zeichen lang sein.");
  const schluessel = name.toLocaleLowerCase("de");
  const r = db.insert(nutzerTabelle).values({ name, nameSchluessel: schluessel, erstellt: Date.now() }).onConflictDoNothing().run();
  const n = db.select({ id: nutzerTabelle.id, name: nutzerTabelle.name }).from(nutzerTabelle).where(eq(nutzerTabelle.nameSchluessel, schluessel)).get()!;
  return { ...n, neu: r.changes > 0 };
}

export function holeNutzer(db: Db, id: number): Nutzer | null {
  return db.select({ id: nutzerTabelle.id, name: nutzerTabelle.name }).from(nutzerTabelle).where(eq(nutzerTabelle.id, id)).get() ?? null;
}

// ---------- Fragen ----------

export function holeFrage(db: Db, id: number): Frage {
  const f = db.select(frageSpalten).from(fragen).where(eq(fragen.id, id)).get();
  if (!f) throw new Hinweis("Diese Frage gibt es nicht.", 404);
  return f;
}

export function ohneLoesung(db: Db, f: Frage): FrageOffen {
  const themaTitel = db.select({ titel: themen.titel }).from(themen).where(eq(themen.slug, f.thema)).get()!.titel;
  const basis = { id: f.id, thema: f.thema, themaTitel, typ: f.typ, frage: f.frage };
  if (f.typ === "text") return { ...basis, noetig: (f.daten as TextDaten).noetig };
  if (f.typ === "bild") {
    const { marker, ablenker, ...bild } = f.daten as BildDaten;
    return {
      ...basis,
      bild: { ...bild, marker: marker.map(({ x, y, zx, zy }) => ({ x, y, zx, zy })) },
      begriffe: mische([...marker.map((m) => m.label), ...ablenker]),
    };
  }
  return { ...basis, optionen: mische((f.daten as AuswahlDaten).optionen.map((o, id) => ({ id, text: o.text }))) };
}

function loesung(f: Frage, antwortId: number, punkte: number, antwort: Antwort): Loesung {
  const l: Loesung = { antwortId, punkte, erklaerung: f.erklaerung };
  if (f.typ === "text") {
    const d = f.daten as TextDaten;
    const treffer = textTreffer(d, typeof antwort === "string" ? antwort : "");
    l.textPunkte = d.punkte.map((p, i) => ({ anzeige: p.anzeige, getroffen: treffer[i] }));
  } else if (f.typ === "bild") l.labels = (f.daten as BildDaten).marker.map((m) => m.label);
  else l.richtigeOptionen = (f.daten as AuswahlDaten).optionen.flatMap((o, i) => (o.richtig ? [i] : []));
  return l;
}

/** Fremde Eingaben auf die erlaubten Formen und Längen begrenzen. */
export function saeubere(eingabe: unknown): Antwort {
  if (typeof eingabe === "string") return eingabe.slice(0, 3000);
  if (!Array.isArray(eingabe)) return null;
  const a = eingabe.slice(0, 30);
  if (a.length && a.every((x) => Number.isInteger(x))) return a as number[];
  return a.map((x) => (typeof x === "string" ? x.slice(0, 200) : null));
}

// ---------- Lernstand ----------

function berechneStand(db: Db, nutzer: number, frage: number) {
  const verlauf = db.select({ punkte: antworten.punkte, zeit: antworten.zeit }).from(antworten)
    .where(and(eq(antworten.nutzerId, nutzer), eq(antworten.frageId, frage))).orderBy(asc(antworten.zeit), asc(antworten.id)).all();
  let s = { stufe: 0, faellig: 0 };
  for (const { punkte, zeit } of verlauf) {
    const richtig = istRichtig(punkte);
    // Eine noch nicht fällige Frage rückt nicht weiter auf, sonst wäre Pauken am selben Tag „sicher“
    if (richtig && s.stufe > 0 && zeit < s.faellig) continue;
    s = naechsterStand(s.stufe, richtig, zeit);
  }
  db.insert(stand).values({ nutzerId: nutzer, frageId: frage, ...s })
    .onConflictDoUpdate({ target: [stand.nutzerId, stand.frageId], set: s }).run();
  return s;
}

function speichereAntwort(db: Db, nutzer: number, f: Frage, antwort: Antwort, pruefung: number | null, zeit: number) {
  const punkte = bewerte(f.typ, f.daten, antwort);
  const r = db.insert(antworten)
    .values({ nutzerId: nutzer, frageId: f.id, pruefungId: pruefung, antwort: alsJson(antwort), punkte, zeit }).run();
  return { id: Number(r.lastInsertRowid), punkte, stand: berechneStand(db, nutzer, f.id) };
}

export function beantworte(db: Db, nutzer: number, frageId: number, eingabe: unknown, zeit = Date.now()) {
  const f = holeFrage(db, frageId);
  const antwort = saeubere(eingabe);
  return transaktion(db, () => {
    const a = speichereAntwort(db, nutzer, f, antwort, null, zeit);
    const tage = a.stand.stufe ? INTERVALLE[a.stand.stufe] : 0;
    return { ...loesung(f, a.id, a.punkte, antwort), wiederInTagen: tage };
  });
}

/** Selbstkorrektur für Textantworten, weil die Stichwortsuche irren kann. */
export function korrigiere(db: Db, nutzer: number, antwortId: number, richtig: boolean) {
  const a = db.select({ frageId: fragen.id, typ: fragen.typ }).from(antworten).innerJoin(fragen, eq(fragen.id, antworten.frageId))
    .where(and(eq(antworten.id, antwortId), eq(antworten.nutzerId, nutzer))).get();
  if (!a) throw new Hinweis("Antwort nicht gefunden.", 404);
  if (a.typ !== "text") throw new Hinweis("Nur Textantworten lassen sich selbst werten.");
  return transaktion(db, () => {
    db.update(antworten).set({ punkte: richtig ? 1 : 0, korrigiert: true }).where(eq(antworten.id, antwortId)).run();
    berechneStand(db, nutzer, a.frageId);
    return { punkte: richtig ? 1 : 0 };
  });
}

export function melde(db: Db, nutzer: number, frageId: number, text: unknown) {
  const t = typeof text === "string" ? text.trim().slice(0, 500) : "";
  if (t.length < 3) throw new Hinweis("Bitte beschreibe kurz, was nicht stimmt.");
  holeFrage(db, frageId);
  db.insert(meldungen).values({ frageId, nutzerId: nutzer, text: t, zeit: Date.now() }).run();
}

export type LernModus = "standard" | "fehler" | "alle";

const inThemen = (slugs: string[]) => (slugs.length ? inArray(fragen.thema, slugs) : undefined);

/** Eine Lernrunde: erst Fälliges, dann Neues. Sicheres bleibt draußen, bis es wieder fällig ist. */
export function lernrunde(db: Db, nutzer: number, slugs: string[], modus: LernModus, anzahl = 15, jetzt = Date.now()): FrageOffen[] {
  const zeilen = db.select({ f: frageSpalten, stufe: stand.stufe, faellig: stand.faellig }).from(fragen)
    .leftJoin(stand, and(eq(stand.frageId, fragen.id), eq(stand.nutzerId, nutzer)))
    .where(and(eq(fragen.aktiv, true), inThemen(slugs))).all();
  const falsch = zeilen.filter((z) => z.stufe === 0);
  const faellig = zeilen.filter((z) => z.stufe && z.faellig! <= jetzt);
  const neu = zeilen.filter((z) => z.stufe === null);
  const reihen = modus === "alle" ? [zeilen] : modus === "fehler" ? [falsch] : [falsch, faellig, neu];
  return reihen.flatMap((r) => mische(r)).slice(0, anzahl).map((z) => ohneLoesung(db, z.f));
}

export type ThemaStand = {
  slug: string; titel: string; beschreibung: string; lehrplan: string;
  gesamt: number; sicher: number; richtig: number; falsch: number; faellig: number; neu: number;
};

const summe = (bedingung: ReturnType<typeof sql>) => sql<number>`COALESCE(SUM(${bedingung}), 0)`;

export function themenStand(db: Db, nutzer: number, jetzt = Date.now()): ThemaStand[] {
  return db.select({
    slug: themen.slug, titel: themen.titel, beschreibung: themen.beschreibung, lehrplan: themen.lehrplan,
    gesamt: count(fragen.id),
    sicher: summe(sql`${stand.stufe} >= ${SICHER_AB}`),
    richtig: summe(sql`${stand.stufe} > 0`),
    falsch: summe(sql`${stand.stufe} = 0`),
    faellig: summe(sql`${stand.stufe} > 0 AND ${stand.faellig} <= ${jetzt}`),
    neu: summe(sql`${stand.stufe} IS NULL`),
  }).from(themen)
    .innerJoin(fragen, and(eq(fragen.thema, themen.slug), eq(fragen.aktiv, true)))
    .leftJoin(stand, and(eq(stand.frageId, fragen.id), eq(stand.nutzerId, nutzer)))
    .groupBy(themen.slug).orderBy(themen.sortierung).all();
}

// ---------- Prüfung ----------

export const BESTANDEN_AB = 0.6;
const NACHLAUF = 60_000;
const offen = (nutzer: number) => and(eq(pruefungen.nutzerId, nutzer), isNull(pruefungen.abgegeben));

export function startePruefung(
  db: Db, nutzer: number,
  o: { themen: string[]; anzahl: number; format: PruefungsFormat; mitZeit: boolean }, jetzt = Date.now(),
): number {
  const pool = db.select({ id, thema, typ }).from(fragen).where(and(eq(fragen.aktiv, true), inThemen(o.themen))).all();
  const auswahl = waehleFragen(pool, o.anzahl, o.format);
  if (!auswahl.length) throw new Hinweis("Für diese Auswahl gibt es keine Fragen.");
  const minuten = Math.ceil(auswahl.length * (o.format === "nrw" ? 3 : 1.5));
  return transaktion(db, () => {
    // Je Nutzer läuft höchstens eine Prüfung; eine verworfene hinterlässt keine Wertung
    db.delete(pruefungen).where(offen(nutzer)).run();
    const r = db.insert(pruefungen)
      .values({ nutzerId: nutzer, format: o.format, fragen: auswahl, begonnen: jetzt, endet: o.mitZeit ? jetzt + minuten * 60_000 : null }).run();
    return Number(r.lastInsertRowid);
  });
}

function holePruefung(db: Db, nutzer: number, id: number) {
  const p = db.select().from(pruefungen).where(and(eq(pruefungen.id, id), eq(pruefungen.nutzerId, nutzer))).get();
  if (!p) throw new Hinweis("Diese Prüfung gibt es nicht.", 404);
  return p;
}

export function offenePruefung(db: Db, nutzer: number): { id: number; anzahl: number } | null {
  const p = db.select({ id: pruefungen.id, fragen: pruefungen.fragen }).from(pruefungen).where(offen(nutzer)).get();
  return p ? { id: p.id, anzahl: p.fragen.length } : null;
}

export function pruefungsbogen(db: Db, nutzer: number, id: number) {
  const p = holePruefung(db, nutzer, id);
  return {
    id: p.id, format: p.format, endet: p.endet, abgegeben: p.abgegeben, antworten: p.antworten,
    fragen: p.abgegeben ? [] : p.fragen.map((f) => ohneLoesung(db, holeFrage(db, f))),
  };
}

export function sichereAntworten(db: Db, nutzer: number, id: number, eingabe: unknown, jetzt = Date.now()) {
  const p = holePruefung(db, nutzer, id);
  if (p.abgegeben) throw new Hinweis("Diese Prüfung ist schon abgegeben.", 409);
  if (p.endet && jetzt > p.endet + NACHLAUF) return p;
  if (eingabe && typeof eingabe === "object") {
    for (const f of p.fragen) if (f in eingabe) p.antworten[f] = saeubere((eingabe as Record<string, unknown>)[f]);
    db.update(pruefungen).set({ antworten: p.antworten }).where(eq(pruefungen.id, id)).run();
  }
  return p;
}

export function gibAb(db: Db, nutzer: number, id: number, eingabe: unknown, jetzt = Date.now()) {
  return transaktion(db, () => {
    const p = sichereAntworten(db, nutzer, id, eingabe, jetzt);
    for (const f of p.fragen) speichereAntwort(db, nutzer, holeFrage(db, f), p.antworten[f] ?? null, id, jetzt);
    db.update(pruefungen).set({ abgegeben: jetzt }).where(eq(pruefungen.id, id)).run();
  });
}

export function pruefungsErgebnis(db: Db, nutzer: number, id: number) {
  const p = holePruefung(db, nutzer, id);
  const zeilen = db.select({ f: frageSpalten, id: antworten.id, antwort: antworten.antwort, punkte: antworten.punkte })
    .from(antworten).innerJoin(fragen, eq(fragen.id, antworten.frageId)).where(eq(antworten.pruefungId, id)).orderBy(antworten.id).all();
  const ergebnis = zeilen.map(({ f, id, antwort, punkte }) => {
    const frage = ohneLoesung(db, f);
    frage.optionen?.sort((x, y) => x.id - y.id);
    return { frage, antwort, loesung: loesung(f, id, punkte, antwort) };
  });
  return { id: p.id, format: p.format, begonnen: p.begonnen, abgegeben: p.abgegeben, fragen: ergebnis };
}

export type PruefungKurz = { id: number; abgegeben: number; format: PruefungsFormat; anzahl: number; anteil: number };

export function pruefungsListe(db: Db, nutzer: number, limit = 20): PruefungKurz[] {
  return db.select({
    id: pruefungen.id, abgegeben: sql<number>`${pruefungen.abgegeben}`, format: pruefungen.format,
    anzahl: count(antworten.id), anteil: avg(antworten.punkte).mapWith(Number),
  }).from(pruefungen).innerJoin(antworten, eq(antworten.pruefungId, pruefungen.id))
    .where(and(eq(pruefungen.nutzerId, nutzer), isNotNull(pruefungen.abgegeben)))
    .groupBy(pruefungen.id).orderBy(desc(pruefungen.abgegeben)).limit(limit).all();
}
