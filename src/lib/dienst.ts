import type { DatabaseSync } from "node:sqlite";
import { INTERVALLE, SICHER_AB, mische, naechsterStand, waehleFragen } from "./auswahl.ts";
import { bewerte, istRichtig, textTreffer } from "./bewertung.ts";
import { transaktion } from "./db.ts";
import type { Antwort, AuswahlDaten, BildDaten, Frage, FrageOffen, Loesung, PruefungsFormat, TextDaten, Typ } from "./typen.ts";

/** Fehler, dessen Text der Nutzer sehen darf. */
export class Hinweis extends Error {
  status: number;
  constructor(text: string, status = 400) {
    super(text);
    this.status = status;
  }
}

type Zeile = Record<string, unknown>;

// ---------- Nutzer ----------

export type Nutzer = { id: number; name: string };

export function anmelden(db: DatabaseSync, eingabe: unknown): Nutzer & { neu: boolean } {
  const name = typeof eingabe === "string" ? eingabe.normalize("NFC").replace(/\s+/g, " ").trim() : "";
  if (name.length < 2 || name.length > 40) throw new Hinweis("Der Name muss 2 bis 40 Zeichen lang sein.");
  const schluessel = name.toLocaleLowerCase("de");
  const r = db
    .prepare("INSERT INTO nutzer (name, name_schluessel, erstellt) VALUES (?,?,?) ON CONFLICT DO NOTHING")
    .run(name, schluessel, Date.now());
  const n = db.prepare("SELECT id, name FROM nutzer WHERE name_schluessel=?").get(schluessel) as Nutzer;
  return { ...n, neu: r.changes > 0 };
}

export function holeNutzer(db: DatabaseSync, id: number): Nutzer | null {
  return (db.prepare("SELECT id, name FROM nutzer WHERE id=?").get(id) as Nutzer | undefined) ?? null;
}

// ---------- Fragen ----------

const alsFrage = (z: Zeile): Frage => ({ ...(z as unknown as Frage), daten: JSON.parse(z.daten as string) });

export function holeFrage(db: DatabaseSync, id: number): Frage {
  const z = db.prepare("SELECT id, thema, typ, frage, daten, erklaerung FROM fragen WHERE id=?").get(id);
  if (!z) throw new Hinweis("Diese Frage gibt es nicht.", 404);
  return alsFrage(z);
}

export function ohneLoesung(db: DatabaseSync, f: Frage): FrageOffen {
  const themaTitel = db.prepare("SELECT titel FROM themen WHERE slug=?").get(f.thema)!.titel as string;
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

function berechneStand(db: DatabaseSync, nutzer: number, frage: number) {
  const verlauf = db.prepare("SELECT punkte, zeit FROM antworten WHERE nutzer_id=? AND frage_id=? ORDER BY zeit, id").all(nutzer, frage);
  let s = { stufe: 0, faellig: 0 };
  for (const a of verlauf) {
    const zeit = a.zeit as number;
    const richtig = istRichtig(a.punkte as number);
    // Eine noch nicht fällige Frage rückt nicht weiter auf, sonst wäre Pauken am selben Tag „sicher“
    if (richtig && s.stufe > 0 && zeit < s.faellig) continue;
    s = naechsterStand(s.stufe, richtig, zeit);
  }
  db.prepare(`INSERT INTO stand VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET stufe=excluded.stufe, faellig=excluded.faellig`)
    .run(nutzer, frage, s.stufe, s.faellig);
  return s;
}

function speichereAntwort(db: DatabaseSync, nutzer: number, f: Frage, antwort: Antwort, pruefung: number | null, zeit: number) {
  const punkte = bewerte(f.typ, f.daten, antwort);
  const r = db
    .prepare("INSERT INTO antworten (nutzer_id, frage_id, pruefung_id, antwort, punkte, zeit) VALUES (?,?,?,?,?,?)")
    .run(nutzer, f.id, pruefung, JSON.stringify(antwort), punkte, zeit);
  const stand = berechneStand(db, nutzer, f.id);
  return { id: Number(r.lastInsertRowid), punkte, stand };
}

export function beantworte(db: DatabaseSync, nutzer: number, frageId: number, eingabe: unknown, zeit = Date.now()) {
  const f = holeFrage(db, frageId);
  const antwort = saeubere(eingabe);
  return transaktion(db, () => {
    const a = speichereAntwort(db, nutzer, f, antwort, null, zeit);
    const tage = a.stand.stufe ? INTERVALLE[a.stand.stufe] : 0;
    return { ...loesung(f, a.id, a.punkte, antwort), wiederInTagen: tage };
  });
}

/** Selbstkorrektur für Textantworten, weil die Stichwortsuche irren kann. */
export function korrigiere(db: DatabaseSync, nutzer: number, antwortId: number, richtig: boolean) {
  const a = db
    .prepare("SELECT a.frage_id, f.typ FROM antworten a JOIN fragen f ON f.id=a.frage_id WHERE a.id=? AND a.nutzer_id=?")
    .get(antwortId, nutzer);
  if (!a) throw new Hinweis("Antwort nicht gefunden.", 404);
  if (a.typ !== "text") throw new Hinweis("Nur Textantworten lassen sich selbst werten.");
  return transaktion(db, () => {
    db.prepare("UPDATE antworten SET punkte=?, korrigiert=1 WHERE id=?").run(richtig ? 1 : 0, antwortId);
    berechneStand(db, nutzer, a.frage_id as number);
    return { punkte: richtig ? 1 : 0 };
  });
}

export function melde(db: DatabaseSync, nutzer: number, frageId: number, text: unknown) {
  const t = typeof text === "string" ? text.trim().slice(0, 500) : "";
  if (t.length < 3) throw new Hinweis("Bitte beschreibe kurz, was nicht stimmt.");
  holeFrage(db, frageId);
  db.prepare("INSERT INTO meldungen (frage_id, nutzer_id, text, zeit) VALUES (?,?,?,?)").run(frageId, nutzer, t, Date.now());
}

export type LernModus = "standard" | "fehler" | "alle";

/** Eine Lernrunde: erst Fälliges, dann Neues. Sicheres bleibt draußen, bis es wieder fällig ist. */
export function lernrunde(db: DatabaseSync, nutzer: number, themen: string[], modus: LernModus, anzahl = 15, jetzt = Date.now()): FrageOffen[] {
  const filter = themen.length ? `AND f.thema IN (${themen.map(() => "?").join(",")})` : "";
  const zeilen = db
    .prepare(`SELECT f.id, f.thema, f.typ, f.frage, f.daten, f.erklaerung, s.stufe, s.faellig FROM fragen f
      LEFT JOIN stand s ON s.frage_id=f.id AND s.nutzer_id=? WHERE f.aktiv=1 ${filter}`)
    .all(nutzer, ...themen);
  const falsch = zeilen.filter((z) => z.stufe === 0);
  const faellig = zeilen.filter((z) => (z.stufe as number) > 0 && (z.faellig as number) <= jetzt);
  const neu = zeilen.filter((z) => z.stufe === null);
  const reihen = modus === "alle" ? [zeilen] : modus === "fehler" ? [falsch] : [falsch, faellig, neu];
  return reihen.flatMap((r) => mische(r)).slice(0, anzahl).map((z) => ohneLoesung(db, alsFrage(z)));
}

export type ThemaStand = {
  slug: string; titel: string; beschreibung: string; lehrplan: string;
  gesamt: number; sicher: number; richtig: number; falsch: number; faellig: number; neu: number;
};

export function themenStand(db: DatabaseSync, nutzer: number, jetzt = Date.now()): ThemaStand[] {
  return db
    .prepare(`SELECT t.slug, t.titel, t.beschreibung, t.lehrplan, COUNT(f.id) gesamt,
      COALESCE(SUM(s.stufe>=?),0) sicher, COALESCE(SUM(s.stufe>0),0) richtig,
      COALESCE(SUM(s.stufe=0),0) falsch, COALESCE(SUM(s.stufe>0 AND s.faellig<=?),0) faellig,
      COALESCE(SUM(s.stufe IS NULL AND f.id IS NOT NULL),0) neu
      FROM themen t LEFT JOIN fragen f ON f.thema=t.slug AND f.aktiv=1
      LEFT JOIN stand s ON s.frage_id=f.id AND s.nutzer_id=? GROUP BY t.slug HAVING gesamt>0 ORDER BY t.sortierung`)
    .all(SICHER_AB, jetzt, nutzer) as unknown as ThemaStand[];
}

// ---------- Prüfung ----------

export const BESTANDEN_AB = 0.6;
const NACHLAUF = 60_000;

export function startePruefung(
  db: DatabaseSync, nutzer: number,
  o: { themen: string[]; anzahl: number; format: PruefungsFormat; mitZeit: boolean }, jetzt = Date.now(),
): number {
  const filter = o.themen.length ? `AND thema IN (${o.themen.map(() => "?").join(",")})` : "";
  const pool = db.prepare(`SELECT id, thema, typ FROM fragen WHERE aktiv=1 ${filter}`).all(...o.themen);
  const fragen = waehleFragen(pool as { id: number; thema: string; typ: Typ }[], o.anzahl, o.format);
  if (!fragen.length) throw new Hinweis("Für diese Auswahl gibt es keine Fragen.");
  const minuten = Math.ceil(fragen.length * (o.format === "nrw" ? 3 : 1.5));
  return transaktion(db, () => {
    // Je Nutzer läuft höchstens eine Prüfung; eine verworfene hinterlässt keine Wertung
    db.prepare("DELETE FROM pruefungen WHERE nutzer_id=? AND abgegeben IS NULL").run(nutzer);
    const r = db.prepare("INSERT INTO pruefungen (nutzer_id, format, fragen, begonnen, endet) VALUES (?,?,?,?,?)")
      .run(nutzer, o.format, JSON.stringify(fragen), jetzt, o.mitZeit ? jetzt + minuten * 60_000 : null);
    return Number(r.lastInsertRowid);
  });
}

type PruefungZeile = {
  id: number; format: PruefungsFormat; fragen: number[]; antworten: Record<string, Antwort>;
  begonnen: number; endet: number | null; abgegeben: number | null;
};

function holePruefung(db: DatabaseSync, nutzer: number, id: number): PruefungZeile {
  const z = db.prepare("SELECT * FROM pruefungen WHERE id=? AND nutzer_id=?").get(id, nutzer);
  if (!z) throw new Hinweis("Diese Prüfung gibt es nicht.", 404);
  return { ...(z as unknown as PruefungZeile), fragen: JSON.parse(z.fragen as string), antworten: JSON.parse(z.antworten as string) };
}

export function offenePruefung(db: DatabaseSync, nutzer: number): { id: number; anzahl: number } | null {
  const z = db.prepare("SELECT id, json_array_length(fragen) anzahl FROM pruefungen WHERE nutzer_id=? AND abgegeben IS NULL").get(nutzer);
  return (z as { id: number; anzahl: number } | undefined) ?? null;
}

export function pruefungsbogen(db: DatabaseSync, nutzer: number, id: number) {
  const p = holePruefung(db, nutzer, id);
  return {
    id: p.id, format: p.format, endet: p.endet, abgegeben: p.abgegeben, antworten: p.antworten,
    fragen: p.abgegeben ? [] : p.fragen.map((f) => ohneLoesung(db, holeFrage(db, f))),
  };
}

export function sichereAntworten(db: DatabaseSync, nutzer: number, id: number, eingabe: unknown, jetzt = Date.now()) {
  const p = holePruefung(db, nutzer, id);
  if (p.abgegeben) throw new Hinweis("Diese Prüfung ist schon abgegeben.", 409);
  if (p.endet && jetzt > p.endet + NACHLAUF) return p;
  if (eingabe && typeof eingabe === "object") {
    for (const f of p.fragen) if (f in eingabe) p.antworten[f] = saeubere((eingabe as Record<string, unknown>)[f]);
    db.prepare("UPDATE pruefungen SET antworten=? WHERE id=?").run(JSON.stringify(p.antworten), id);
  }
  return p;
}

export function gibAb(db: DatabaseSync, nutzer: number, id: number, eingabe: unknown, jetzt = Date.now()) {
  return transaktion(db, () => {
    const p = sichereAntworten(db, nutzer, id, eingabe, jetzt);
    for (const f of p.fragen) speichereAntwort(db, nutzer, holeFrage(db, f), p.antworten[f] ?? null, id, jetzt);
    db.prepare("UPDATE pruefungen SET abgegeben=? WHERE id=?").run(jetzt, id);
  });
}

export function pruefungsErgebnis(db: DatabaseSync, nutzer: number, id: number) {
  const p = holePruefung(db, nutzer, id);
  const antworten = db.prepare("SELECT id, frage_id, antwort, punkte FROM antworten WHERE pruefung_id=? ORDER BY id").all(id);
  const fragen = antworten.map((a) => {
    const f = holeFrage(db, a.frage_id as number);
    const antwort = JSON.parse(a.antwort as string) as Antwort;
    const offen = ohneLoesung(db, f);
    offen.optionen?.sort((x, y) => x.id - y.id);
    return { frage: offen, antwort, loesung: loesung(f, a.id as number, a.punkte as number, antwort) };
  });
  return { id: p.id, format: p.format, begonnen: p.begonnen, abgegeben: p.abgegeben, fragen };
}

export type PruefungKurz = { id: number; abgegeben: number; format: PruefungsFormat; anzahl: number; anteil: number };

export function pruefungsListe(db: DatabaseSync, nutzer: number, limit = 20): PruefungKurz[] {
  return db
    .prepare(`SELECT p.id, p.abgegeben, p.format, COUNT(a.id) anzahl, AVG(a.punkte) anteil FROM pruefungen p
      JOIN antworten a ON a.pruefung_id=p.id WHERE p.nutzer_id=? AND p.abgegeben IS NOT NULL
      GROUP BY p.id ORDER BY p.abgegeben DESC LIMIT ?`)
    .all(nutzer, limit) as unknown as PruefungKurz[];
}
