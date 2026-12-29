"use client";
import { Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { meldung, sende } from "@/lib/abruf";
import type { Antwort, FrageOffen } from "@/lib/typen";
import { cn } from "@/lib/utils";
import { FrageAnsicht, istLeer } from "./frage-ansicht";

type Props = { id: number; fragen: FrageOffen[]; start: Record<string, Antwort>; endet: number | null };

export function Pruefungslauf({ id, fragen, start, endet }: Props) {
  const router = useRouter();
  const [antworten, setAntworten] = useState(start);
  const [stelle, setStelle] = useState(0);
  const [markiert, setMarkiert] = useState<number[]>([]);
  const [rest, setRest] = useState<number | null>(null);
  const [fragt, setFragt] = useState(false);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(false);
  const stand = useRef(antworten);
  const gesendet = useRef(antworten);
  const abgegeben = useRef(false);

  const gibAb = useCallback(async () => {
    if (abgegeben.current) return;
    abgegeben.current = true;
    setLaedt(true);
    setFehler("");
    try {
      await sende(`/api/pruefung/${id}`, { antworten: stand.current });
      router.replace(`/pruefung/${id}/ergebnis`);
    } catch (e) {
      abgegeben.current = false;
      setFehler(meldung(e));
      setLaedt(false);
    }
  }, [id, router]);

  // Zeit herunterzählen; bei null wird automatisch abgegeben (bei Netzfehlern alle 10 s erneut)
  useEffect(() => {
    if (!endet) return;
    let naechster = 0;
    const tick = () => {
      const r = Math.max(0, endet - Date.now());
      setRest(r);
      if (r === 0 && Date.now() > naechster) {
        naechster = Date.now() + 10_000;
        void gibAb();
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [endet, gibAb]);

  // Zwischenstand sichern, damit ein Neuladen nichts verliert
  useEffect(() => {
    stand.current = antworten;
    if (gesendet.current === antworten) return;
    const t = setTimeout(async () => {
      if (abgegeben.current) return;
      try {
        await sende(`/api/pruefung/${id}`, { antworten }, "PUT");
        gesendet.current = antworten;
        setFehler("");
      } catch (e) {
        if (!abgegeben.current) setFehler(meldung(e));
      }
    }, 700);
    return () => clearTimeout(t);
  }, [antworten, id]);

  const frage = fragen[stelle];
  const offen = fragen.filter((f) => istLeer(antworten[f.id])).length;
  const letzte = stelle === fragen.length - 1;
  const gehe = (i: number) => {
    setStelle(i);
    setFragt(false);
    window.scrollTo({ top: 0 });
  };
  const merkt = markiert.includes(frage.id);
  const uhr = rest === null ? null : `${Math.floor(rest / 60000)}:${String(Math.floor((rest % 60000) / 1000)).padStart(2, "0")}`;

  return (
    <div className="pb-24">
      <div className="mb-3 flex items-center justify-between gap-4">
        <span className="font-semibold tabular-nums">Frage {stelle + 1} von {fragen.length}</span>
        {uhr && <span role="timer" aria-label="Restzeit" className={cn("rounded-md px-2 py-0.5 text-lg font-semibold tabular-nums", rest! < 300_000 && "bg-signal text-signal-foreground")}>{uhr}</span>}
      </div>
      <nav aria-label="Fragen" className="mb-7 grid grid-cols-10 gap-1 sm:grid-cols-[repeat(20,1fr)]">
        {fragen.map((f, i) => {
          const da = !istLeer(antworten[f.id]);
          const m = markiert.includes(f.id);
          return (
            <button key={f.id} type="button" onClick={() => gehe(i)} aria-current={i === stelle ? "step" : undefined}
              aria-label={`Frage ${i + 1}, ${da ? "beantwortet" : "offen"}${m ? ", markiert" : ""}`}
              className={cn("h-8 rounded-md border text-sm tabular-nums", da ? "border-transparent bg-foreground/75 text-background" : "bg-card",
                m && "border-transparent bg-signal text-signal-foreground", i === stelle && "outline-2 outline-offset-1 outline-foreground")}>
              {i + 1}
            </button>
          );
        })}
      </nav>

      <FrageAnsicht key={frage.id} frage={frage} antwort={antworten[frage.id] ?? null} onAntwort={(a) => setAntworten({ ...antworten, [frage.id]: a })} />

      <Button variant="ghost" className="mt-4 -ml-3" aria-pressed={merkt} onClick={() => setMarkiert(merkt ? markiert.filter((x) => x !== frage.id) : [...markiert, frage.id])}>
        <Flag className={cn("size-4", merkt && "fill-current")} aria-hidden /> {merkt ? "Markierung entfernen" : "Für später markieren"}
      </Button>

      <div className="fixed inset-x-0 bottom-0 border-t bg-card">
        <div className="mx-auto max-w-3xl px-4 py-3 sm:px-6">
          {fehler && <p role="alert" className="mb-2 text-sm text-falsch">{fehler}</p>}
          {fragt ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-medium">{offen ? `${offen} ${offen === 1 ? "Frage ist" : "Fragen sind"} noch offen. Trotzdem abgeben?` : "Alle Fragen beantwortet. Jetzt abgeben?"}</p>
              <div className="ml-auto flex gap-2">
                <Button variant="ghost" size="lg" onClick={() => setFragt(false)}>Weiter bearbeiten</Button>
                <Button size="lg" disabled={laedt} onClick={gibAb}>Abgeben</Button>
              </div>
            </div>
          ) : (
            <div className="flex justify-between gap-2">
              <Button variant="outline" size="lg" disabled={!stelle} onClick={() => gehe(stelle - 1)}>Zurück</Button>
              <div className="flex gap-2">
                {!letzte && <Button variant="ghost" size="lg" onClick={() => setFragt(true)}>Abgeben</Button>}
                <Button size="lg" onClick={() => (letzte ? setFragt(true) : gehe(stelle + 1))}>{letzte ? "Abgeben" : "Weiter"}</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
