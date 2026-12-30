import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";
import { waehleFragen } from "../src/lib/auswahl.ts";
import { bewerte, enthaelt, textTreffer } from "../src/lib/bewertung.ts";
import { ladeSeed, oeffne, seede } from "../src/lib/db.ts";
import * as d from "../src/lib/dienst.ts";
import type { AuswahlDaten, BildDaten, TextDaten, Typ } from "../src/lib/typen.ts";
import * as v from "../src/lib/verwaltung.ts";

const TAG = 86_400_000;
const seed = ladeSeed("data");
const neueDb = () => oeffne(":memory:", "data");

test("Katalog: mindestens 500 Fragen, alle Typen, Musterantworten werden erkannt", () => {
  assert.ok(seed.fragen.length >= 500, `${seed.fragen.length}`);
  assert.equal(new Set(seed.fragen.map((f) => f.typ)).size, 4);
  for (const f of seed.fragen.filter((f) => f.typ === "text")) {
    const t = f.daten as TextDaten;
    assert.equal(bewerte("text", t, t.punkte.map((p) => p.anzeige).join("\n")), 1, f.frage);
    assert.ok(!textTreffer(t, f.frage).some(Boolean), `Frage verrät ein Stichwort: ${f.frage}`);
    for (const p of t.punkte)
      for (const s of p.stichwoerter) assert.ok(enthaelt(s, s), `Stichwort unbrauchbar: ${s}`);
  }
});

test("Bewertung der Fragetypen", () => {
  const o: AuswahlDaten = { optionen: [true, true, false, false].map((richtig, i) => ({ text: `${i}`, richtig })) };
  assert.equal(bewerte("multiple", o, [0, 1]), 1);
  assert.equal(bewerte("multiple", o, [0]), 0.5);
  assert.equal(bewerte("multiple", o, [0, 1, 2, 3]), 0);
  assert.equal(bewerte("multiple", o, [0, 0]), 0.5);
  assert.equal(bewerte("single", { optionen: [{ text: "a", richtig: true }, { text: "b", richtig: false }] }, [0, 1]), 0);
  assert.equal(bewerte("text", { noetig: 2, punkte: [{ anzeige: "Puls", stichwoerter: [] }, { anzeige: "Blutdruck", stichwoerter: ["rr"] }] }, "puls und RR"), 1);
  assert.equal(bewerte("single", o, null), 0);
});

test("Stichwortsuche: Umlaute, Tippfehler, Zahlen und Kürzel", () => {
  assert.ok(enthaelt("Bewusstsein prüfen", "prüf"));
  assert.ok(enthaelt("Blutdurck", "blutdruck"));
  assert.ok(enthaelt("Atemfrequenz", "atemfreq"));
  assert.ok(enthaelt("ca. 40 Minuten", "40"));
  assert.ok(enthaelt("etwa 21% und 35mmHg", "21") && enthaelt("35mmHg", "35 mmHg"));
  assert.ok(enthaelt("SpO2", "spo2"));
  assert.ok(!enthaelt("140", "40") && !enthaelt("121 %", "21 %"));
  assert.ok(!enthaelt("warm", "arm"));
  assert.ok(enthaelt("1.200", "1200"));
});

test("Wiederholung: Gewusstes pausiert, Falsches kommt zuerst", () => {
  const db = neueDb();
  const n = d.anmelden(db, "Testperson").id;
  const einzel = v.suche(db, { thema: "recht", typ: "single", limit: 2, offset: 0 }).fragen.map((f) => f.id);
  const alle = () => d.lernrunde(db, n, ["recht"], "standard", 999, jetzt).map((f) => f.id);
  let jetzt = 1_000 * TAG;
  assert.equal(d.beantworte(db, n, einzel[0], [0], jetzt).wiederInTagen, 1);
  d.beantworte(db, n, einzel[1], [1], jetzt);
  assert.ok(!alle().includes(einzel[0]));
  assert.equal(alle()[0], einzel[1]);
  // Am selben Tag noch einmal richtig zählt nicht als weitere Wiederholung
  assert.equal(d.beantworte(db, n, einzel[0], [0], jetzt + 1000).wiederInTagen, 1);
  jetzt += 1.1 * TAG;
  assert.ok(alle().includes(einzel[0]));
  assert.equal(d.beantworte(db, n, einzel[0], [0], jetzt).wiederInTagen, 3);
  assert.equal(d.themenStand(db, n).find((t) => t.slug === "recht")!.falsch, 1);
});

test("Lösungen erreichen den Browser nicht vor der Antwort", () => {
  const db = neueDb();
  const n = d.anmelden(db, "Testperson").id;
  for (const f of d.lernrunde(db, n, [], "alle", 9999)) {
    const s = JSON.stringify(f);
    assert.ok(!s.includes("richtig\":") && !s.includes("stichwoerter") && !s.includes("label"), s);
    if (f.typ !== "text") assert.ok((f.optionen ?? f.begriffe)!.length >= 4 || f.typ === "bild");
  }
});

test("Prüfungsauswahl: Anzahl, keine Dopplung, Themen verteilt, NRW-Regel", () => {
  const pool = seed.fragen.map((f, id) => ({ id, thema: f.thema, typ: f.typ as Typ }));
  for (const format of ["gemischt", "nrw"] as const)
    for (const anzahl of [30, 40]) {
      const ids = waehleFragen(pool, anzahl, format);
      assert.equal(new Set(ids).size, anzahl);
      const themen = new Set(ids.map((i) => pool[i].thema));
      assert.equal(themen.size, 17);
      if (format === "nrw") {
        assert.ok(ids.filter((i) => pool[i].typ === "single").length <= anzahl / 2);
        assert.ok(ids.every((i) => pool[i].typ !== "multiple"));
      }
    }
  const klein = pool.filter((f) => f.thema === "recht");
  const ids = waehleFragen(klein, 40, "nrw");
  assert.ok(ids.filter((i) => pool[i].typ === "single").length * 2 <= ids.length);
});

test("Prüfung: volle Punktzahl, fremde Prüfung gesperrt, nach Zeitablauf keine neuen Antworten", () => {
  const db = neueDb();
  const a = d.anmelden(db, "Person A").id;
  const b = d.anmelden(db, "Person B").id;
  const start = Date.now();
  const id = d.startePruefung(db, a, { themen: [], anzahl: 30, format: "gemischt", mitZeit: true }, start);
  const loesungen = Object.fromEntries(d.pruefungsbogen(db, a, id).fragen.map((f) => {
    const q = d.holeFrage(db, f.id);
    if (q.typ === "text") return [f.id, (q.daten as TextDaten).punkte.map((p) => p.anzeige).join(", ")];
    if (q.typ === "bild") return [f.id, (q.daten as BildDaten).marker.map((m) => m.label)];
    return [f.id, (q.daten as AuswahlDaten).optionen.flatMap((o, i) => (o.richtig ? [i] : []))];
  }));
  assert.throws(() => d.pruefungsbogen(db, b, id), d.Hinweis);
  d.gibAb(db, a, id, loesungen, start + 1000);
  assert.equal(d.pruefungsListe(db, a)[0].anteil, 1);
  assert.throws(() => d.gibAb(db, a, id, loesungen), d.Hinweis);

  const spaet = d.startePruefung(db, a, { themen: [], anzahl: 30, format: "gemischt", mitZeit: true }, start);
  d.gibAb(db, a, spaet, Object.fromEntries(d.pruefungsbogen(db, a, spaet).fragen.map((f) => [f.id, [0]])), start + 3 * 3600_000);
  assert.ok(d.pruefungsErgebnis(db, a, spaet).fragen.every((f) => f.loesung.punkte === 0));
});

test("Name: Groß- und Kleinschreibung führt zum selben Profil", () => {
  const db = neueDb();
  const a = d.anmelden(db, "  Jörg  Test ");
  const b = d.anmelden(db, "jörg test");
  assert.deepEqual([a.id, a.neu, b.neu], [b.id, true, false]);
  assert.throws(() => d.anmelden(db, " "), d.Hinweis);
});

test("Verwaltung: Änderungen überstehen den nächsten Abgleich, alte Statistik bleibt", () => {
  const db = neueDb();
  const n = d.anmelden(db, "Testperson").id;
  const [neu] = v.legeAn(db, [{ thema: "recht", typ: "single", frage: "Ist das eine Testfrage?", optionen: [{ text: "Ja", richtig: true }, { text: "Nein", richtig: false }, { text: "Doch", richtig: false }] }]);
  d.beantworte(db, n, neu, [1]);
  const r = v.aendere(db, neu, { optionen: [{ text: "Nein", richtig: true }, { text: "Ja", richtig: false }, { text: "Doch", richtig: false }] });
  assert.notEqual(r.id, neu);
  const alt = v.suche(db, { limit: 1, offset: 0 }).fragen[0].id;
  v.aendere(db, alt, { aktiv: false });
  seede(db, "data");
  assert.equal(v.frageDetail(db, alt).aktiv, false);
  assert.equal(v.frageDetail(db, r.id).aktiv, true);
  assert.equal(v.frageDetail(db, neu).aktiv, false);
  assert.throws(() => v.legeAn(db, [{ thema: "gibtsnicht", typ: "single", frage: "Ist das eine Frage?" }]), d.Hinweis);
  assert.throws(() => v.legeAn(db, [{ thema: "recht", typ: "single", frage: "Ohne Antworten?" }]), d.Hinweis);
});

test("Migration: Datenbank aus der Zeit vor Drizzle behält Antworten, Fragen wandern in die neuen Themen", () => {
  const ordner = mkdtempSync(join(tmpdir(), "rs-"));
  const pfad = join(ordner, "rs.db");
  try {
    const alt = new Database(pfad);
    alt.exec(readFileSync("drizzle/0000_basis.sql", "utf8"));
    alt.exec(`INSERT INTO themen VALUES ('lebensalter','Kinder & ältere Menschen','','C5, C6',13);
      INSERT INTO nutzer VALUES (1,'Test','test',0);
      INSERT INTO fragen (id,thema,typ,frage,daten,erstellt) VALUES
        (7,'lebensalter','single','Bis zu welchem Alter spricht man von einem Säugling?','{"optionen":[]}',0),
        (9,'lebensalter','text','Nennen Sie drei Ursachen für Stürze im Alter.','{"noetig":1,"punkte":[]}',0);
      INSERT INTO antworten (nutzer_id,frage_id,antwort,punkte,zeit) VALUES (1,7,'[0]',1,5),(1,9,'null',0,6);
      INSERT INTO stand VALUES (1,7,1,99),(1,9,0,6);`);
    alt.close();
    for (let i = 0; i < 2; i++) {
      const db = oeffne(pfad, "data");
      assert.deepEqual([7, 9].map((id) => d.holeFrage(db, id).thema), ["paediatrie", "geriatrie"]);
      assert.deepEqual(db.$client.prepare("SELECT frage_id, antwort, punkte FROM antworten ORDER BY id").raw().all(), [[7, "[0]", 1], [9, "null", 0]]);
      assert.deepEqual(db.$client.prepare("SELECT * FROM stand ORDER BY frage_id").raw().all(), [[1, 7, 1, 99], [1, 9, 0, 6]]);
      assert.ok(!v.uebersicht(db).themen.some((t) => t.slug === "lebensalter"));
      db.$client.close();
    }
    assert.equal(readdirSync(ordner).filter((n) => n.includes(".vor-")).length, 1);
  } finally {
    rmSync(ordner, { recursive: true });
  }
});
