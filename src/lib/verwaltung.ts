import type { DatabaseSync } from "node:sqlite";
import { istRichtig } from "./bewertung.ts";
import { transaktion } from "./db.ts";
import { Hinweis, holeFrage } from "./dienst.ts";
import { pruefeFrage } from "./pruefen.ts";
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

function pruefeThema(db: DatabaseSync, slug: string) {
  if (!db.prepare("SELECT 1 FROM themen WHERE slug=?").get(slug)) throw new Hinweis(`Unbekanntes Thema „${slug}“`);
}

export function uebersicht(db: DatabaseSync) {
  return {
    themen: db.prepare(`SELECT t.slug, t.titel, COUNT(f.id) aktiv, COALESCE(SUM(f.typ='single'),0) single,
      COALESCE(SUM(f.typ='multiple'),0) multiple, COALESCE(SUM(f.typ='text'),0) text, COALESCE(SUM(f.typ='bild'),0) bild
      FROM themen t LEFT JOIN fragen f ON f.thema=t.slug AND f.aktiv=1 GROUP BY t.slug ORDER BY t.sortierung`).all(),
    ...db.prepare(`SELECT (SELECT COUNT(*) FROM fragen WHERE aktiv=1) aktive_fragen,
      (SELECT COUNT(*) FROM fragen WHERE aktiv=0) inaktive_fragen, (SELECT COUNT(*) FROM nutzer) lernende,
      (SELECT COUNT(*) FROM antworten) antworten, (SELECT COUNT(*) FROM meldungen WHERE erledigt=0) offene_meldungen`).get(),
  };
}

export function suche(db: DatabaseSync, o: { thema?: string; typ?: Typ; text?: string; aktiv?: boolean; limit: number; offset: number }) {
  const wo = ["aktiv=?"];
  const werte: (string | number)[] = [o.aktiv === false ? 0 : 1];
  if (o.thema) wo.push("thema=?") && werte.push(o.thema);
  if (o.typ) wo.push("typ=?") && werte.push(o.typ);
  if (o.text) {
    wo.push("(instr(lower(frage), lower(?)) OR instr(lower(daten), lower(?)))");
    werte.push(o.text, o.text);
  }
  const bedingung = wo.join(" AND ");
  return {
    treffer: db.prepare(`SELECT COUNT(*) n FROM fragen WHERE ${bedingung}`).get(...werte)!.n,
    fragen: db.prepare(`SELECT id, thema, typ, frage FROM fragen WHERE ${bedingung} ORDER BY id LIMIT ? OFFSET ?`).all(...werte, o.limit, o.offset),
  };
}

export function legeAn(db: DatabaseSync, fragen: NeueFrage[]) {
  return transaktion(db, () =>
    fragen.map((f, i) => {
      pruefeThema(db, f.thema);
      const daten = baueDaten(f, f.typ);
      const fehler = pruefeFrage(f.typ, f.frage, daten);
      if (db.prepare("SELECT 1 FROM fragen WHERE frage=? AND typ=? AND aktiv=1").get(f.frage.trim(), f.typ)) fehler.push("Die Frage existiert schon");
      if (fehler.length) throw new Hinweis(`Frage ${i + 1}: ${fehler.join(", ")}. Es wurde nichts gespeichert.`);
      const r = db.prepare("INSERT INTO fragen (thema, typ, frage, daten, erklaerung, bearbeitet, erstellt) VALUES (?,?,?,?,?,1,?)")
        .run(f.thema, f.typ, f.frage.trim(), JSON.stringify(daten), f.erklaerung ?? "", Date.now());
      return Number(r.lastInsertRowid);
    }),
  );
}

export function aendere(db: DatabaseSync, id: number, a: Partial<Omit<NeueFrage, "typ">> & { aktiv?: boolean }) {
  const alt = holeFrage(db, id);
  if (a.thema) pruefeThema(db, a.thema);
  const inhaltNeu = a.optionen || a.punkte || a.noetig !== undefined;
  if (inhaltNeu && alt.typ === "bild") throw new Hinweis("Bei Bildfragen lassen sich nur Text, Erklärung, Thema und Status ändern.");
  if (alt.typ === "text" ? a.optionen : a.punkte || a.noetig !== undefined) throw new Hinweis(`Diese Felder passen nicht zum Typ ${alt.typ}.`);
  const daten = !inhaltNeu ? alt.daten : baueDaten({ ...(alt.daten as object), ...a }, alt.typ);
  const frage = a.frage?.trim() ?? alt.frage;
  const fehler = pruefeFrage(alt.typ, frage, daten);
  if (fehler.length) throw new Hinweis(fehler.join(", "));
  // Alte Antworten beziehen sich auf Optionsnummern. Ändert sich der Inhalt, entsteht deshalb eine neue Frage.
  if (inhaltNeu && db.prepare("SELECT 1 FROM antworten WHERE frage_id=?").get(id)) {
    return transaktion(db, () => {
      db.prepare("UPDATE fragen SET aktiv=0, bearbeitet=1 WHERE id=?").run(id);
      const r = db.prepare("INSERT INTO fragen (thema, typ, frage, daten, erklaerung, aktiv, bearbeitet, erstellt) VALUES (?,?,?,?,?,?,1,?)")
        .run(a.thema ?? alt.thema, alt.typ, frage, JSON.stringify(daten), a.erklaerung ?? alt.erklaerung, a.aktiv === false ? 0 : 1, Date.now());
      const neu = Number(r.lastInsertRowid);
      return { id: neu, ersetzt: id };
    });
  }
  db.prepare("UPDATE fragen SET thema=?, frage=?, daten=?, erklaerung=?, aktiv=COALESCE(?,aktiv), bearbeitet=1 WHERE id=?")
    .run(a.thema ?? alt.thema, frage, JSON.stringify(daten), a.erklaerung ?? alt.erklaerung, a.aktiv === undefined ? null : a.aktiv ? 1 : 0, id);
  return { id };
}

export type Sortierung = "schwierigste" | "leichteste" | "meiste_antworten" | "meiste_meldungen" | "meiste_korrekturen";

const ORDNUNG: Record<Sortierung, string> = {
  schwierigste: "schnitt ASC, antworten DESC",
  leichteste: "schnitt DESC, antworten DESC",
  meiste_antworten: "antworten DESC",
  meiste_meldungen: "offene_meldungen DESC, antworten DESC",
  meiste_korrekturen: "selbst_korrigiert DESC, antworten DESC",
};

export function auswertung(db: DatabaseSync, o: { thema?: string; typ?: Typ; sortierung: Sortierung; min_antworten: number; limit: number }) {
  return db
    .prepare(`SELECT f.id, f.thema, f.typ, f.frage, COUNT(a.id) antworten, COUNT(DISTINCT a.nutzer_id) lernende,
      ROUND(AVG(a.punkte),2) schnitt, ROUND(AVG(a.punkte>=0.999),2) ganz_richtig,
      COALESCE(SUM(a.korrigiert),0) selbst_korrigiert,
      (SELECT COUNT(*) FROM meldungen m WHERE m.frage_id=f.id AND m.erledigt=0) offene_meldungen
      FROM fragen f LEFT JOIN antworten a ON a.frage_id=f.id
      WHERE f.aktiv=1 AND (?1 IS NULL OR f.thema=?1) AND (?2 IS NULL OR f.typ=?2)
      GROUP BY f.id HAVING COUNT(a.id)>=?3 ORDER BY ${ORDNUNG[o.sortierung]} LIMIT ?4`)
    .all(o.thema ?? null, o.typ ?? null, o.min_antworten, o.limit);
}

export function frageDetail(db: DatabaseSync, id: number) {
  const f = holeFrage(db, id);
  const status = db.prepare("SELECT aktiv, bearbeitet FROM fragen WHERE id=?").get(id)!;
  const zeilen = db.prepare("SELECT antwort, punkte, korrigiert FROM antworten WHERE frage_id=? ORDER BY id DESC LIMIT 1000").all(id);
  const antworten = zeilen.map((z) => ({ punkte: z.punkte as number, korrigiert: !!z.korrigiert, antwort: JSON.parse(z.antwort as string) }));
  let verteilung: unknown;
  if (f.typ === "single" || f.typ === "multiple") {
    verteilung = (f.daten as AuswahlDaten).optionen.map((o, i) => ({
      ...o, gewaehlt: antworten.filter((a) => Array.isArray(a.antwort) && a.antwort.includes(i)).length,
    }));
  } else if (f.typ === "text") {
    verteilung = { nicht_voll_gewertete_oder_korrigierte_antworten: antworten
      .filter((a) => a.antwort && (a.korrigiert || !istRichtig(a.punkte))).slice(0, 20) };
  }
  return {
    ...f, aktiv: !!status.aktiv, bearbeitet: !!status.bearbeitet, antworten_ausgewertet: antworten.length, verteilung,
    meldungen: db.prepare("SELECT id, text, erledigt FROM meldungen WHERE frage_id=?").all(id),
  };
}

export function meldungen(db: DatabaseSync, limit: number) {
  return db.prepare(`SELECT m.id, m.frage_id, f.frage, m.text FROM meldungen m JOIN fragen f ON f.id=m.frage_id
    WHERE m.erledigt=0 ORDER BY m.id LIMIT ?`).all(limit);
}

export function erledige(db: DatabaseSync, ids: number[]) {
  const s = db.prepare("UPDATE meldungen SET erledigt=1 WHERE id=? AND erledigt=0");
  return { erledigt: ids.reduce((n, id) => n + Number(s.run(id).changes), 0) };
}
