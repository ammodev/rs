import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { NameForm } from "@/components/name-form";
import { Legende, ThemenBalken } from "@/components/themen-balken";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/lib/db";
import { offenePruefung, themenStand } from "@/lib/dienst";
import { aktuellerNutzer } from "@/lib/sitzung";

export const dynamic = "force-dynamic";

export default async function Start() {
  const nutzer = await aktuellerNutzer();
  const themen = themenStand(db(), nutzer?.id ?? 0);
  const summe = (k: "gesamt" | "sicher" | "falsch" | "faellig" | "neu") => themen.reduce((n, t) => n + t[k], 0);

  if (!nutzer)
    return (
      <div className="pt-6 sm:pt-14">
        <h1 className="max-w-xl text-4xl leading-[1.1] font-bold text-balance sm:text-5xl">
          Prüfungsfragen für Rettungssanitäter in NRW
        </h1>
        <p className="mt-4 mb-10 max-w-xl text-lg text-muted-foreground">
          {summe("gesamt")} Fragen aus {themen.length} Themen. Lerne nach Thema oder simuliere eine Prüfung mit 30 oder 40 Fragen.
        </p>
        <NameForm />
      </div>
    );

  const wiederholen = summe("faellig") + summe("falsch");
  const offen = offenePruefung(db(), nutzer.id);
  return (
    <>
      {offen && (
        <Link href={`/pruefung/${offen.id}`} className="mb-4 flex items-center justify-between gap-4 rounded-xl border bg-card p-4 font-medium hover:border-foreground/40">
          Du hast eine angefangene Prüfung mit {offen.anzahl} Fragen.
          <span className="flex shrink-0 items-center gap-1 font-semibold">Fortsetzen <ArrowRight className="size-4" aria-hidden /></span>
        </Link>
      )}
      <section className="rounded-2xl bg-[#16202c] p-6 text-[#f2f5f8] sm:p-8 dark:border">
        <h1 className="text-3xl font-bold text-balance">
          {wiederholen ? `${wiederholen} ${wiederholen === 1 ? "Frage" : "Fragen"} zum Wiederholen` : summe("neu") ? "Bereit für neue Fragen" : "Für heute ist alles wiederholt"}
        </h1>
        <p className="mt-2 max-w-lg text-[#b9c5d1]">
          {wiederholen
            ? `Davon hast du ${summe("falsch")} zuletzt falsch beantwortet. Danach kommen neue Fragen dran.`
            : "Was du weißt, macht Pause und kommt erst nach einigen Tagen wieder."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/lernen" className={buttonVariants({ variant: "signal", size: "lg" })}>Gemischt lernen</Link>
          {summe("falsch") > 0 && (
            <Link href="/lernen?modus=fehler" className={buttonVariants({ variant: "outline", size: "lg", className: "border-white/30 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit dark:bg-transparent" })}>
              Nur Fehler üben
            </Link>
          )}
        </div>
      </section>

      <div className="mt-10 mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">Themen</h2>
        <Legende />
      </div>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {themen.map((t) => {
          const dran = t.faellig + t.falsch;
          return (
            <li key={t.slug}>
              <Link href={`/lernen?themen=${t.slug}`} className="block px-4 py-4 outline-offset-[-3px] hover:bg-accent sm:px-5">
                <span className="flex items-baseline justify-between gap-4">
                  <span className="text-lg leading-tight font-semibold">{t.titel}</span>
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{t.richtig} von {t.gesamt}</span>
                </span>
                <span className="mt-0.5 mb-3 block text-sm text-muted-foreground">
                  {t.beschreibung}
                  {dran > 0 && <strong className="font-semibold text-foreground"> · {dran} zu wiederholen</strong>}
                </span>
                <ThemenBalken t={t} />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
