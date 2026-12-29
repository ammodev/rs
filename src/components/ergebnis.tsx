"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { prozent } from "@/lib/abruf";
import type { Antwort, FrageOffen, Loesung } from "@/lib/typen";
import { cn } from "@/lib/utils";
import { FrageAnsicht } from "./frage-ansicht";

type Eintrag = { frage: FrageOffen; antwort: Antwort; loesung: Loesung };
const voll = (e: Eintrag) => e.loesung.punkte >= 0.999;

export function Ergebnis({ fragen: start, minuten, grenze }: { fragen: Eintrag[]; minuten: number; grenze: number }) {
  const [fragen, setFragen] = useState(start);
  const [nurFehler, setNurFehler] = useState(false);
  const anteil = fragen.reduce((n, e) => n + e.loesung.punkte, 0) / fragen.length;
  const bestanden = anteil >= grenze - 1e-9;

  const jeThema = new Map<string, { titel: string; punkte: number; n: number }>();
  for (const { frage, loesung } of fragen) {
    const t = jeThema.get(frage.thema) ?? { titel: frage.themaTitel, punkte: 0, n: 0 };
    t.punkte += loesung.punkte;
    t.n++;
    jeThema.set(frage.thema, t);
  }
  const themen = [...jeThema.values()].sort((a, b) => a.punkte / a.n - b.punkte / b.n);

  return (
    <div>
      <section className={cn("rounded-2xl p-6 sm:p-8", bestanden ? "bg-richtig-flaeche" : "bg-falsch-flaeche")}>
        <h1 className={cn("text-xl font-bold", bestanden ? "text-richtig" : "text-falsch")}>{bestanden ? "Bestanden" : "Nicht bestanden"}</h1>
        <p className="mt-1 text-6xl font-bold tabular-nums">{prozent(anteil)}</p>
        <p className="mt-3">{fragen.filter(voll).length} von {fragen.length} Fragen ganz richtig, {minuten} {minuten === 1 ? "Minute" : "Minuten"} gebraucht.</p>
        <p className="mt-1 text-sm text-muted-foreground">Hier gilt eine Grenze von {prozent(grenze)}, teilweise richtige Antworten zählen anteilig. In der echten Prüfung brauchst du mindestens die Note „ausreichend“.</p>
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/pruefung" className={buttonVariants({ size: "lg" })}>Neue Prüfung</Link>
        <Link href="/lernen?modus=fehler" className={buttonVariants({ variant: "outline", size: "lg" })}>Fehler üben</Link>
      </div>

      <h2 className="mt-10 mb-3 text-xl font-bold">Nach Thema</h2>
      <ul className="grid gap-3">
        {themen.map((t) => (
          <li key={t.titel}>
            <span className="flex justify-between gap-4"><span>{t.titel}</span><span className="tabular-nums">{prozent(t.punkte / t.n)}</span></span>
            <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full bg-muted">
              <span className={cn("block h-full", t.punkte / t.n >= grenze ? "bg-richtig" : "bg-falsch")} style={{ width: `${(t.punkte / t.n) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-10 mb-3 flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold">Auflösung</h2>
        <Button variant="outline" aria-pressed={nurFehler} onClick={() => setNurFehler(!nurFehler)}>{nurFehler ? "Alle zeigen" : "Nur Fehler zeigen"}</Button>
      </div>
      <ol className="grid gap-3">
        {fragen.map((e, i) => (!nurFehler || !voll(e)) && (
          <li key={e.frage.id}>
            <details className="group rounded-xl border bg-card">
              <summary className="flex cursor-pointer items-baseline gap-3 px-4 py-3">
                <span className="w-6 shrink-0 text-right font-semibold tabular-nums">{i + 1}</span>
                <span className="flex-1">{e.frage.frage}</span>
                <span className={cn("shrink-0 font-semibold", voll(e) ? "text-richtig" : "text-falsch")}>{voll(e) ? "Richtig" : e.loesung.punkte ? prozent(e.loesung.punkte) : "Falsch"}</span>
              </summary>
              <div className="border-t bg-background p-4 md:px-20 lg:px-28">
                <FrageAnsicht ebene="h2" frage={e.frage} antwort={e.antwort} loesung={e.loesung}
                  onKorrektur={(punkte) => setFragen(fragen.map((x) => (x === e ? { ...e, loesung: { ...e.loesung, punkte } } : x)))} />
              </div>
            </details>
          </li>
        ))}
      </ol>
    </div>
  );
}
