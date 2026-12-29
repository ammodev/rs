"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { meldung, sende } from "@/lib/abruf";
import type { Antwort, FrageOffen, Loesung } from "@/lib/typen";
import { cn } from "@/lib/utils";
import { FrageAnsicht, istLeer } from "./frage-ansicht";

type Modus = "standard" | "fehler" | "alle";
type Ergebnis = Loesung & { wiederInTagen: number };

export function Lernrunde({ themen, startModus, titel }: { themen: string[]; startModus: Modus; titel: string }) {
  const [fragen, setFragen] = useState<FrageOffen[] | null>(null);
  const [stelle, setStelle] = useState(0);
  const [antwort, setAntwort] = useState<Antwort>(null);
  const [loesung, setLoesung] = useState<Ergebnis | null>(null);
  const [gewusst, setGewusst] = useState(0);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(false);
  const ergebnisRef = useRef<HTMLDivElement>(null);
  const schluessel = themen.join(",");

  const lade = useCallback(async (modus: Modus) => {
    setFehler("");
    try {
      const r = await sende<{ fragen: FrageOffen[] }>("/api/lernen", { themen: schluessel ? schluessel.split(",") : [], modus });
      setFragen(r.fragen);
      setStelle(0);
      setGewusst(0);
      setAntwort(null);
      setLoesung(null);
    } catch (e) {
      setFehler(meldung(e));
    }
  }, [schluessel]);

  useEffect(() => void lade(startModus), [lade, startModus]);

  if (!fragen) return fehler
    ? <div role="alert"><p>{fehler}</p><Button className="mt-4" onClick={() => lade(startModus)}>Noch einmal laden</Button></div>
    : <p className="text-muted-foreground">Fragen werden geladen …</p>;

  const zurueck = <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>Zur Übersicht</Link>;

  if (!fragen.length) return (
    <div>
      <h1 className="text-3xl font-bold">{startModus === "fehler" ? "Keine Fehler offen" : "Hier ist gerade nichts fällig"}</h1>
      <p className="mt-2 mb-6 max-w-lg text-muted-foreground">
        {titel}: Alles, was du schon weißt, kommt in den nächsten Tagen von selbst zur Wiederholung.
      </p>
      <div className="flex flex-wrap gap-3"><Button size="lg" onClick={() => lade("alle")}>Trotzdem üben</Button>{zurueck}</div>
    </div>
  );

  if (stelle >= fragen.length) return (
    <div>
      <h1 className="text-3xl font-bold">Runde geschafft</h1>
      <p className="mt-2 mb-6 text-lg text-muted-foreground">Du hast {gewusst} von {fragen.length} Fragen gewusst. Die übrigen kommen als Erstes wieder dran.</p>
      <div className="flex flex-wrap gap-3"><Button size="lg" onClick={() => lade(startModus)}>Nächste Runde</Button>{zurueck}</div>
    </div>
  );

  const frage = fragen[stelle];
  const richtig = !!loesung && loesung.punkte >= 0.999;

  async function pruefe(a: Antwort) {
    setLaedt(true);
    setFehler("");
    try {
      const l = await sende<Ergebnis>("/api/antwort", { frageId: frage.id, antwort: a });
      setLoesung(l);
      if (l.punkte >= 0.999) setGewusst((g) => g + 1);
      requestAnimationFrame(() => ergebnisRef.current?.focus());
    } catch (e) {
      setFehler(meldung(e));
    }
    setLaedt(false);
  }

  function weiter() {
    setStelle(stelle + 1);
    setAntwort(null);
    setLoesung(null);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="pb-24">
      <div className="mb-6 flex items-center gap-4">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Fortschritt der Runde" aria-valuemin={0} aria-valuemax={fragen.length} aria-valuenow={stelle}>
          <div className="h-full rounded-full bg-foreground transition-[width]" style={{ width: `${((stelle + (loesung ? 1 : 0)) / fragen.length) * 100}%` }} />
        </div>
        <span className="text-sm text-muted-foreground tabular-nums">{stelle + 1} von {fragen.length}</span>
      </div>

      <FrageAnsicht key={`${frage.id}-${stelle}`} frage={frage} antwort={antwort} onAntwort={setAntwort} loesung={loesung}
        onKorrektur={(punkte) => {
          setGewusst((g) => g + (punkte ? 1 : -1));
          setLoesung({ ...loesung!, punkte, wiederInTagen: -1 });
        }} />

      <div className={cn("fixed inset-x-0 bottom-0 border-t bg-card", loesung && (richtig ? "bg-richtig-flaeche" : "bg-falsch-flaeche"))}>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div ref={ergebnisRef} tabIndex={-1} aria-live="polite" className="outline-none">
            {fehler && <p role="alert" className="text-falsch">{fehler}</p>}
            {loesung && (
              <>
                <p className={cn("text-lg leading-tight font-bold", richtig ? "text-richtig" : "text-falsch")}>
                  {richtig ? "Richtig" : loesung.punkte > 0 ? `Teilweise richtig (${Math.round(loesung.punkte * 100)} %)` : "Falsch"}
                </p>
                <p className="text-sm">
                  {!richtig ? "Kommt bald wieder dran" : loesung.wiederInTagen > 0 ? `Pausiert ${loesung.wiederInTagen} ${loesung.wiederInTagen === 1 ? "Tag" : "Tage"}` : "Pausiert, bis sie wieder fällig ist"}
                </p>
              </>
            )}
          </div>
          {loesung ? <Button size="lg" onClick={weiter}>Weiter</Button> : (
            <div className="flex gap-2">
              <Button size="lg" variant="ghost" disabled={laedt} onClick={() => pruefe(null)}>Weiß ich nicht</Button>
              <Button size="lg" disabled={laedt || istLeer(antwort)} onClick={() => pruefe(antwort)}>Prüfen</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
