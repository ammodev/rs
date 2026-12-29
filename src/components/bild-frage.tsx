"use client";
import { useState } from "react";
import type { Antwort, FrageOffen } from "@/lib/typen";
import { cn } from "@/lib/utils";

type Props = {
  frage: FrageOffen;
  antwort: (string | null)[];
  onAntwort?: (a: Antwort) => void;
  labels?: string[];
};

/** Nummer antippen, Begriff antippen. Danach springt die Auswahl zur nächsten freien Nummer. */
export function BildFrage({ frage, antwort, onAntwort, labels }: Props) {
  const bild = frage.bild!;
  const felder = bild.marker.map((_, i) => antwort[i] ?? null);
  const [aktiv, setAktiv] = useState(0);

  function setze(begriff: string) {
    const neu = felder.map((x) => (x === begriff ? null : x));
    neu[aktiv] = begriff;
    onAntwort?.(neu);
    const n = neu.length;
    for (let d = 1; d < n; d++)
      if (neu[(aktiv + d) % n] === null) return setAktiv((aktiv + d) % n);
  }

  const farbe = (i: number) =>
    labels ? (felder[i] === labels[i] ? "#137a45" : "#c22a20") : i === aktiv ? "#e4f222" : felder[i] ? "#16202c" : "#ffffff";

  return (
    <div className="grid gap-4 md:-mx-14 md:grid-cols-[3fr_2fr] lg:-mx-24">
      <div className={cn("self-start rounded-xl border bg-white p-2", !labels && "max-md:sticky max-md:top-2 max-md:z-10")}>
        <svg viewBox={`0 0 ${bild.breite} ${bild.hoehe}`} className="mx-auto max-h-[44vh] w-full md:max-h-[70vh]" role="group" aria-label="Abbildung mit nummerierten Markierungen">
          <image href={`/bilder/${bild.datei}`} width={bild.breite} height={bild.hoehe} />
          {bild.marker.map((m, i) => (
            <g key={i}>
              <line x1={m.x} y1={m.y} x2={m.zx} y2={m.zy} stroke="#ffffff" strokeWidth="5" strokeOpacity=".8" />
              <line x1={m.x} y1={m.y} x2={m.zx} y2={m.zy} stroke="#16202c" strokeWidth="2" />
              <circle cx={m.zx} cy={m.zy} r="4.5" fill="#16202c" stroke="#fff" strokeWidth="1.5" />
            </g>
          ))}
          {bild.marker.map((m, i) => {
            const f = farbe(i);
            return (
              <g key={i} onClick={() => !labels && setAktiv(i)} className={cn(!labels && "cursor-pointer")}>
                <circle cx={m.x} cy={m.y} r="17" fill={f} stroke={labels ? f : "#16202c"} strokeWidth="2.5" />
                <text x={m.x} y={m.y} dy=".36em" textAnchor="middle" fontSize="19" fontWeight="700" fill={f === "#e4f222" || f === "#ffffff" ? "#16202c" : "#ffffff"}>{i + 1}</text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-col gap-4">
        <ol className="grid gap-1.5 max-md:order-last">
          {felder.map((f, i) => {
            const richtig = labels && f === labels[i];
            return (
              <li key={i}>
                <button type="button" disabled={!!labels} aria-pressed={!labels && i === aktiv} onClick={() => setAktiv(i)}
                  className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg border-2 bg-card px-3 py-1.5 text-left",
                    !labels && i === aktiv && "border-foreground bg-accent",
                    labels && (richtig ? "border-richtig bg-richtig-flaeche" : "border-falsch bg-falsch-flaeche"))}>
                  <span className="w-5 shrink-0 text-right font-bold tabular-nums">{i + 1}</span>
                  <span className="flex-1 leading-tight">
                    {labels && !richtig ? (
                      <>
                        <span className="font-semibold">{labels[i]}</span>
                        <span className="block text-sm text-falsch">{f ? `Deine Antwort: ${f}` : "Nicht beantwortet"}</span>
                      </>
                    ) : f ?? <span className="text-muted-foreground">offen</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {!labels && (
          <div>
            <p className="text-sm text-muted-foreground">Begriff für Nummer {aktiv + 1} wählen</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {frage.begriffe!.map((b) => {
                const nummer = felder.indexOf(b) + 1;
                return (
                  <button key={b} type="button" onClick={() => setze(b)}
                    className={cn("min-h-10 rounded-lg border-2 bg-card px-3 py-1.5 text-left leading-tight font-medium hover:border-foreground/50", nummer > 0 && "border-dashed text-muted-foreground")}>
                    {nummer > 0 && <strong className="mr-1.5 text-foreground">{nummer}</strong>}
                    {b}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
