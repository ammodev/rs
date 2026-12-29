import { pruefeFrage } from "./pruefen.ts";
import type { FragenDaten, Typ } from "./typen.ts";

export type SeedThema = { slug: string; titel: string; beschreibung: string; lehrplan: string };
export type SeedFrage = { thema: string; typ: Typ; frage: string; daten: FragenDaten; erklaerung: string };

/** Liest eine Datei im Format aus data/FORMAT.md. */
export function parseDatei(inhalt: string, name = "Datei"): { thema: SeedThema; fragen: SeedFrage[] } {
  const bloecke = inhalt.replace(/\r/g, "").trim().split(/\n\s*\n/);
  const kopf = bloecke.shift() ?? "";
  if (!kopf.startsWith("# ")) throw new Error(`${name}: Kopfzeile fehlt`);
  const [slug, titel, beschreibung = "", lehrplan = ""] = kopf.slice(2).split("\n")[0].split("|").map((s) => s.trim());
  if (!slug || !titel) throw new Error(`${name}: Kopfzeile unvollständig`);

  const fragen = bloecke.map((block): SeedFrage => {
    const zeilen = block.split("\n").map((z) => z.trim()).filter(Boolean);
    const erste = zeilen.shift()!;
    const m = erste.match(/^(\?\?|\?|T)\s+(.*)$/);
    if (!m) throw new Error(`${name}: unbekannter Block „${erste}“`);
    const erklaerung: string[] = [];
    let frage = m[2];
    let daten: FragenDaten;
    const typ: Typ = m[1] === "T" ? "text" : m[1] === "??" ? "multiple" : "single";

    if (typ === "text") {
      const i = frage.lastIndexOf("|");
      const noetig = Number(frage.slice(i + 1));
      if (i < 0) throw new Error(`${name}: Punktzahl fehlt bei „${frage}“`);
      frage = frage.slice(0, i).trim();
      const punkte: { anzeige: string; stichwoerter: string[] }[] = [];
      for (const z of zeilen) {
        if (z.startsWith("= ")) {
          const [anzeige, ...stichwoerter] = z.slice(2).split("|").map((s) => s.trim()).filter(Boolean);
          punkte.push({ anzeige, stichwoerter });
        } else if (z.startsWith(">")) erklaerung.push(z.slice(1).trim());
        else throw new Error(`${name}: unerwartete Zeile „${z}“ bei „${frage}“`);
      }
      daten = { noetig, punkte };
    } else {
      const optionen: { text: string; richtig: boolean }[] = [];
      for (const z of zeilen) {
        if (z.startsWith("+ ")) optionen.push({ text: z.slice(2).trim(), richtig: true });
        else if (z.startsWith("- ")) optionen.push({ text: z.slice(2).trim(), richtig: false });
        else if (z.startsWith(">")) erklaerung.push(z.slice(1).trim());
        else throw new Error(`${name}: unerwartete Zeile „${z}“ bei „${frage}“`);
      }
      daten = { optionen };
    }
    const fehler = pruefeFrage(typ, frage, daten);
    if (fehler.length) throw new Error(`${name}: „${frage}“: ${fehler.join(", ")}`);
    return { thema: slug, typ, frage, daten, erklaerung: erklaerung.join(" ") };
  });
  return { thema: { slug, titel, beschreibung, lehrplan }, fragen };
}
