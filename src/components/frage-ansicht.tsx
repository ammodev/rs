"use client";
import { Check, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { meldung, sende } from "@/lib/abruf";
import type { Antwort, FrageOffen, Loesung } from "@/lib/typen";
import { cn } from "@/lib/utils";
import { BildFrage } from "./bild-frage";

const ART = { single: "Eine Antwort ist richtig", multiple: "Mehrere Antworten sind richtig", text: "Freitext", bild: "Bild beschriften" };

export const istLeer = (a: Antwort | undefined) =>
  a == null || (typeof a === "string" ? !a.trim() : !a.length || a.every((x) => x === null));

type Props = {
  frage: FrageOffen;
  antwort: Antwort;
  onAntwort?: (a: Antwort) => void;
  loesung?: Loesung | null;
  onKorrektur?: (punkte: number) => void;
  ebene?: "h1" | "h2";
};

export function FrageAnsicht({ frage, antwort, onAntwort, loesung, onKorrektur, ebene: Titel = "h1" }: Props) {
  const id = useId();
  const fertig = !!loesung;
  const gewaehlt = Array.isArray(antwort) ? antwort : [];

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        {frage.themaTitel} · {ART[frage.typ]}
      </p>
      <Titel id={id} className="mt-1 mb-5 text-xl leading-snug font-semibold text-pretty sm:text-2xl">{frage.frage}</Titel>

      {frage.optionen && (
        <div role={frage.typ === "single" ? "radiogroup" : "group"} aria-labelledby={id} className="grid gap-2.5">
          {frage.optionen.map((o) => {
            const an = (gewaehlt as number[]).includes(o.id);
            const richtig = loesung?.richtigeOptionen?.includes(o.id);
            return (
              <label key={o.id}
                className={cn("flex min-h-13 items-center gap-3 rounded-xl border-2 bg-card px-4 py-3 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  !fertig && (an ? "border-foreground bg-accent" : "hover:border-foreground/35"),
                  fertig && "cursor-default",
                  fertig && richtig && "border-richtig bg-richtig-flaeche",
                  fertig && an && !richtig && "border-falsch bg-falsch-flaeche")}>
                <input type={frage.typ === "single" ? "radio" : "checkbox"} name={id} checked={an} disabled={fertig} className="sr-only"
                  onChange={() => onAntwort?.(frage.typ === "single" ? [o.id] : an ? (gewaehlt as number[]).filter((x) => x !== o.id) : [...(gewaehlt as number[]), o.id])} />
                <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center border-2 border-input", frage.typ === "single" ? "rounded-full" : "rounded-[5px]",
                  an && "border-foreground bg-foreground text-background")}>
                  {an && <Check className="size-3.5" strokeWidth={3.5} />}
                </span>
                <span className="flex-1">{o.text}</span>
                {fertig && richtig && <span className="text-sm font-semibold text-richtig">{an ? "Richtig" : "Wäre richtig"}</span>}
                {fertig && an && !richtig && <span className="text-sm font-semibold text-falsch">Falsch</span>}
              </label>
            );
          })}
        </div>
      )}

      {frage.typ === "text" && (
        <>
          <Textarea aria-labelledby={id} value={typeof antwort === "string" ? antwort : ""} readOnly={fertig} maxLength={3000}
            rows={(frage.noetig ?? 1) > 2 ? 6 : 3} placeholder="Stichpunkte genügen" onChange={(e) => onAntwort?.(e.target.value)}
            className="min-h-24 border-2 border-border bg-card px-4 py-3 text-base md:text-base" />
          {loesung?.textPunkte && (
            <div className="mt-4 rounded-xl border bg-card p-4">
              <p className="font-semibold">Musterantwort{frage.noetig! < loesung.textPunkte.length && ` (${frage.noetig} davon genügen)`}</p>
              <ul className="mt-2 grid gap-1.5">
                {loesung.textPunkte.map((p) => (
                  <li key={p.anzeige} className="flex gap-2">
                    {p.getroffen ? <Check className="mt-0.5 size-5 shrink-0 text-richtig" aria-label="erkannt" /> : <X className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-label="nicht erkannt" />}
                    <span className={cn(!p.getroffen && "text-muted-foreground")}>{p.anzeige}</span>
                  </li>
                ))}
              </ul>
              {onKorrektur && <Selbstwertung loesung={loesung} onKorrektur={onKorrektur} />}
            </div>
          )}
        </>
      )}

      {frage.bild && <BildFrage frage={frage} antwort={gewaehlt as (string | null)[]} onAntwort={onAntwort} labels={loesung?.labels} />}

      {loesung?.erklaerung && <p className="mt-4 border-l-4 border-signal pl-4 text-pretty">{loesung.erklaerung}</p>}
      {fertig && <Melden frageId={frage.id} />}
    </div>
  );
}

function Selbstwertung({ loesung, onKorrektur }: { loesung: Loesung; onKorrektur: (p: number) => void }) {
  const [fehler, setFehler] = useState("");
  const richtig = loesung.punkte >= 0.999;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3 text-sm">
      <span className="text-muted-foreground">Die App sucht nur nach Stichwörtern. Stimmt die Wertung nicht?</span>
      <Button variant="outline" size="sm" onClick={async () => {
        try {
          onKorrektur((await sende<{ punkte: number }>("/api/korrektur", { antwortId: loesung.antwortId, richtig: !richtig })).punkte);
        } catch (e) {
          setFehler(meldung(e));
        }
      }}>{richtig ? "Als falsch werten" : "Als richtig werten"}</Button>
      {fehler && <span role="alert" className="text-falsch">{fehler}</span>}
    </div>
  );
}

function Melden({ frageId }: { frageId: number }) {
  const [stand, setStand] = useState<"zu" | "offen" | "fertig">("zu");
  const [text, setText] = useState("");
  const [fehler, setFehler] = useState("");
  if (stand === "fertig") return <p role="status" className="mt-4 text-sm text-muted-foreground">Danke, die Meldung ist gespeichert.</p>;
  if (stand === "zu") return <Button variant="ghost" size="sm" className="mt-4 -ml-2.5 text-muted-foreground" onClick={() => setStand("offen")}>Frage melden</Button>;
  return (
    <form className="mt-4" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await sende("/api/meldung", { frageId, text });
        setStand("fertig");
      } catch (e) {
        setFehler(meldung(e));
      }
    }}>
      <label className="text-sm font-medium" htmlFor={`m${frageId}`}>Was stimmt an der Frage nicht?</label>
      <div className="mt-1 flex gap-2">
        <Input id={`m${frageId}`} autoFocus required minLength={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="h-10 bg-card" />
        <Button type="submit" variant="outline">Melden</Button>
      </div>
      {fehler && <p role="alert" className="mt-1 text-sm text-falsch">{fehler}</p>}
    </form>
  );
}
