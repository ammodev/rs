"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { meldung, sende } from "@/lib/abruf";
import type { PruefungsFormat } from "@/lib/typen";
import { cn } from "@/lib/utils";

type Props = { themen: { slug: string; titel: string }[]; offen: { id: number; anzahl: number } | null };

const FORMATE: { wert: PruefungsFormat; titel: string; text: string }[] = [
  { wert: "gemischt", titel: "Gemischt", text: "Single Choice, Multiple Choice, Freitext und Bilder" },
  { wert: "nrw", titel: "Wie in NRW", text: "Mindestens die Hälfte Freitext und Bilder, sonst nur Single Choice" },
];

function Wahl({ name, an, onWahl, children }: { name: string; an: boolean; onWahl: () => void; children: React.ReactNode }) {
  return (
    <label className={cn("block rounded-xl border-2 bg-card px-4 py-3 has-focus-visible:ring-3 has-focus-visible:ring-ring/50", an ? "border-foreground bg-accent" : "hover:border-foreground/35")}>
      <input type="radio" name={name} checked={an} onChange={onWahl} className="sr-only" />
      {children}
    </label>
  );
}

export function PruefungStart({ themen, offen }: Props) {
  const router = useRouter();
  const [gewaehlt, setGewaehlt] = useState<string[]>(themen.map((t) => t.slug));
  const [anzahl, setAnzahl] = useState(30);
  const [format, setFormat] = useState<PruefungsFormat>("gemischt");
  const [mitZeit, setMitZeit] = useState(true);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(false);
  const minuten = Math.ceil(anzahl * (format === "nrw" ? 3 : 1.5));
  const alle = gewaehlt.length === themen.length;

  async function starte() {
    setLaedt(true);
    setFehler("");
    try {
      const { id } = await sende<{ id: number }>("/api/pruefung", { themen: gewaehlt, anzahl, format, mitZeit });
      router.push(`/pruefung/${id}`);
    } catch (e) {
      setFehler(meldung(e));
      setLaedt(false);
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-bold">Prüfung simulieren</h1>
      <p className="mt-2 text-muted-foreground">Die Auflösung siehst du erst nach dem Abgeben.</p>
      {offen && (
        <p className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
          <span className="flex-1">Du hast noch eine angefangene Prüfung. Eine neue ersetzt sie.</span>
          <Link href={`/pruefung/${offen.id}`} className={buttonVariants({ variant: "outline" })}>Fortsetzen</Link>
        </p>
      )}

      <fieldset className="mt-8">
        <legend className="mb-2 text-lg font-semibold">Umfang</legend>
        <div className="grid grid-cols-2 gap-3">
          {[30, 40].map((n) => <Wahl key={n} name="anzahl" an={anzahl === n} onWahl={() => setAnzahl(n)}><span className="font-semibold">{n} Fragen</span></Wahl>)}
        </div>
      </fieldset>

      <fieldset className="mt-8">
        <legend className="mb-2 text-lg font-semibold">Fragetypen</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {FORMATE.map((f) => (
            <Wahl key={f.wert} name="format" an={format === f.wert} onWahl={() => setFormat(f.wert)}>
              <span className="font-semibold">{f.titel}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{f.text}</span>
            </Wahl>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-8">
        <legend className="mb-2 text-lg font-semibold">Themen</legend>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setGewaehlt(alle ? [] : themen.map((t) => t.slug))}>{alle ? "Alle abwählen" : "Alle auswählen"}</Button>
          {themen.map((t) => {
            const an = gewaehlt.includes(t.slug);
            return (
              <label key={t.slug} className={cn("flex min-h-10 items-center gap-1.5 rounded-lg border-2 bg-card px-3 py-1 leading-tight font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/50", an ? "border-foreground bg-accent" : "text-muted-foreground hover:border-foreground/35")}>
                <input type="checkbox" checked={an} className="sr-only" onChange={() => setGewaehlt(an ? gewaehlt.filter((s) => s !== t.slug) : [...gewaehlt, t.slug])} />
                {an && <Check className="size-4 shrink-0" strokeWidth={3} aria-hidden />}
                {t.titel}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="mt-8 flex items-center gap-3">
        <Switch checked={mitZeit} onCheckedChange={setMitZeit} />
        <span className="font-medium">Zeitlimit von etwa {minuten} Minuten</span>
      </label>

      {fehler && <p role="alert" className="mt-4 text-falsch">{fehler}</p>}
      <Button size="lg" className="mt-8 w-full sm:w-auto" disabled={!gewaehlt.length || laedt} onClick={starte}>Prüfung starten</Button>
      {!gewaehlt.length && <p className="mt-2 text-sm text-muted-foreground">Wähle mindestens ein Thema.</p>}
    </div>
  );
}
