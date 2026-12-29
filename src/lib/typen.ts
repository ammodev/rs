export type Typ = "single" | "multiple" | "text" | "bild";

export type AuswahlDaten = { optionen: { text: string; richtig: boolean }[] };
export type TextDaten = {
  noetig: number;
  punkte: { anzeige: string; stichwoerter: string[] }[];
};
export type Marker = { label: string; x: number; y: number; zx: number; zy: number };
export type BildDaten = {
  datei: string;
  breite: number;
  hoehe: number;
  marker: Marker[];
  ablenker: string[];
};
export type FragenDaten = AuswahlDaten | TextDaten | BildDaten;

/** Auswahl: Optionsnummern · Text: Freitext · Bild: Begriff je Marker */
export type Antwort = number[] | string | (string | null)[] | null;

export type Frage = {
  id: number;
  thema: string;
  typ: Typ;
  frage: string;
  daten: FragenDaten;
  erklaerung: string;
};

/** Was der Browser vor dem Antworten sieht, also ohne Lösung. */
export type FrageOffen = {
  id: number;
  thema: string;
  themaTitel: string;
  typ: Typ;
  frage: string;
  optionen?: { id: number; text: string }[];
  noetig?: number;
  bild?: Omit<BildDaten, "marker" | "ablenker"> & { marker: Omit<Marker, "label">[] };
  begriffe?: string[];
};

export type Loesung = {
  antwortId: number;
  punkte: number;
  erklaerung: string;
  richtigeOptionen?: number[];
  textPunkte?: { anzeige: string; getroffen: boolean }[];
  labels?: string[];
};

export type PruefungsFormat = "gemischt" | "nrw";
