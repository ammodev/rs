import type { Antwort, AuswahlDaten, BildDaten, FragenDaten, TextDaten, Typ } from "./typen.ts";

export function normalisiere(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/₂/g, "2")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d)[.](?=\d{3}\b)/g, "$1")
    // „21%“ und „35mmHg“ wie „21 %“ und „35 mmHg“ behandeln
    .replace(/(\d)(?=%|(?:mmhg|cm|mm|min|sek|stunden|h|ml|dl|l|kg|mg|g|grad|bar|punkte|jahre|joule|j)(?![a-z]))/g, "$1 ")
    .replace(/[^a-z0-9,%+]+/g, " ")
    .replace(/,(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Höchstens ein Tippfehler (Einfügen, Löschen, Ersetzen, Vertauschen). */
function fastGleich(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let ea = a.length;
  let eb = b.length;
  while (ea > i && eb > i && a[ea - 1] === b[eb - 1]) {
    ea--;
    eb--;
  }
  if (ea - i <= 1 && eb - i <= 1) return true;
  return ea - i === 2 && eb - i === 2 && a[i] === b[i + 1] && a[i + 1] === b[i];
}

export function enthaelt(antwort: string, stichwort: string): boolean {
  const text = normalisiere(antwort);
  const wort = normalisiere(stichwort);
  if (!text || !wort) return false;
  if (wort.length <= 3 || /^\d/.test(wort)) return ` ${text} `.includes(` ${wort} `);
  if (text.includes(wort)) return true;
  if (wort.length < 6 || wort.includes(" ")) return false;
  // Tippfehler tolerieren: Wortanfänge mit dem Stichwort vergleichen
  return text
    .split(" ")
    .some((t) => [-1, 0, 1].some((d) => fastGleich(t.slice(0, wort.length + d), wort)));
}

export function textTreffer(daten: TextDaten, antwort: string): boolean[] {
  return daten.punkte.map((p) =>
    [p.anzeige, ...p.stichwoerter].some((s) => enthaelt(antwort, s)),
  );
}

/** Liefert 0 bis 1. Teilpunkte gibt es bei Multiple Choice, Text und Bild. */
export function bewerte(typ: Typ, daten: FragenDaten, antwort: Antwort): number {
  if (antwort === null || antwort === undefined) return 0;
  if (typ === "text") {
    if (typeof antwort !== "string") return 0;
    const d = daten as TextDaten;
    return Math.min(1, textTreffer(d, antwort).filter(Boolean).length / d.noetig);
  }
  if (!Array.isArray(antwort)) return 0;
  if (typ === "bild") {
    const { marker } = daten as BildDaten;
    return marker.filter((m, i) => antwort[i] === m.label).length / marker.length;
  }
  const { optionen } = daten as AuswahlDaten;
  const gewaehlt = [...new Set(antwort as number[])].filter((i) => optionen[i]);
  const treffer = gewaehlt.filter((i) => optionen[i].richtig).length;
  const fehler = gewaehlt.length - treffer;
  if (typ === "single") return treffer === 1 && fehler === 0 ? 1 : 0;
  const gesamt = optionen.filter((o) => o.richtig).length;
  return Math.max(0, treffer - fehler) / gesamt;
}

export const istRichtig = (punkte: number) => punkte >= 0.999;
