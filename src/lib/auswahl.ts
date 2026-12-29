import type { PruefungsFormat, Typ } from "./typen.ts";

export function mische<T>(liste: readonly T[], zufall = Math.random): T[] {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type Kandidat = { id: number; thema: string; typ: Typ };

const ANTEILE: Record<PruefungsFormat, Partial<Record<Typ, number>>> = {
  gemischt: { single: 0.5, multiple: 0.2, text: 0.2, bild: 0.1 },
  // § 15 der NRW-Verordnung: höchstens die Hälfte Antwort-Auswahl, davon je nur eine richtig
  nrw: { single: 0.5, text: 0.4, bild: 0.1 },
};

/** Stellt eine Prüfung zusammen: feste Mischung der Fragetypen, Themen gleichmäßig verteilt. */
export function waehleFragen(pool: Kandidat[], anzahl: number, format: PruefungsFormat): number[] {
  const anteile = ANTEILE[format];
  const rest = mische(pool.filter((f) => anteile[f.typ]));
  const jeThema = new Map<string, number>();
  const gewaehlt: Kandidat[] = [];

  const nimm = (typen: Typ[], n: number) => {
    for (; n > 0; n--) {
      let bester = -1;
      rest.forEach((f, i) => {
        if (!typen.includes(f.typ)) return;
        if (bester < 0 || (jeThema.get(f.thema) ?? 0) < (jeThema.get(rest[bester].thema) ?? 0)) bester = i;
      });
      if (bester < 0) return;
      const [f] = rest.splice(bester, 1);
      jeThema.set(f.thema, (jeThema.get(f.thema) ?? 0) + 1);
      gewaehlt.push(f);
    }
  };

  if (format === "nrw") {
    // Offene Fragen zuerst, damit die Auswahlfragen nie die Mehrheit stellen
    const offen = Math.ceil(anzahl / 2);
    nimm(["bild"], Math.round(anzahl * anteile.bild!));
    nimm(["text"], offen - gewaehlt.length);
    nimm(["bild"], offen - gewaehlt.length);
    nimm(["single"], Math.min(anzahl - gewaehlt.length, gewaehlt.length));
  } else {
    for (const typ of ["bild", "text", "multiple", "single"] as Typ[]) nimm([typ], Math.round(anzahl * anteile[typ]!));
    nimm(["single", "multiple", "text", "bild"], anzahl - gewaehlt.length);
  }
  return mische(gewaehlt.slice(0, anzahl)).map((f) => f.id);
}

const TAG = 86_400_000;
export const INTERVALLE = [0, 1, 3, 7, 16, 35, 90];
export const SICHER_AB = 3;

/** Leitner-System: richtig rückt eine Stufe auf, falsch fällt auf null zurück. */
export function naechsterStand(stufe: number, richtig: boolean, zeit: number) {
  if (!richtig) return { stufe: 0, faellig: zeit };
  const neu = Math.min(stufe + 1, INTERVALLE.length - 1);
  return { stufe: neu, faellig: zeit + INTERVALLE[neu] * TAG };
}
