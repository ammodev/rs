import type { AuswahlDaten, BildDaten, FragenDaten, TextDaten, Typ } from "./typen.ts";

/** Prüft, ob eine Frage formal in Ordnung ist. Gibt Fehlermeldungen zurück. */
export function pruefeFrage(typ: Typ, frage: string, daten: FragenDaten): string[] {
  const fehler: string[] = [];
  if (frage.trim().length < 8) fehler.push("Fragetext fehlt oder ist zu kurz");
  if (typ === "single" || typ === "multiple") {
    const { optionen } = daten as AuswahlDaten;
    const richtig = optionen.filter((o) => o.richtig).length;
    if (typ === "single" && richtig !== 1) fehler.push("Single Choice braucht genau eine richtige Antwort");
    if (typ === "multiple" && richtig < 2) fehler.push("Multiple Choice braucht mindestens zwei richtige Antworten");
    if (optionen.length - richtig < 2) fehler.push("Es fehlen falsche Antworten (mindestens zwei)");
    if (new Set(optionen.map((o) => o.text.trim())).size !== optionen.length) fehler.push("Doppelte Antwortoption");
    if (optionen.some((o) => !o.text.trim())) fehler.push("Leere Antwortoption");
  } else if (typ === "text") {
    const { punkte, noetig } = daten as TextDaten;
    if (!punkte.length) fehler.push("Musterantwort fehlt");
    if (!Number.isInteger(noetig) || noetig < 1 || noetig > punkte.length)
      fehler.push("Die nötige Punktzahl passt nicht zur Anzahl der Musterantworten");
  } else {
    const { marker, ablenker } = daten as BildDaten;
    const alle = [...marker.map((m) => m.label), ...ablenker];
    if (marker.length < 2) fehler.push("Zu wenige Marker");
    if (new Set(alle).size !== alle.length) fehler.push("Doppelter Begriff");
  }
  return fehler;
}
