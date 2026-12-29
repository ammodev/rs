import type { ThemaStand } from "@/lib/dienst";

/** Gestapelter Balken: sicher, einmal gewusst, falsch, Rest neu. */
export function ThemenBalken({ t }: { t: Pick<ThemaStand, "gesamt" | "sicher" | "richtig" | "falsch"> }) {
  const teile = [
    { n: t.sicher, klasse: "bg-richtig" },
    { n: t.richtig - t.sicher, klasse: "bg-richtig/45" },
    { n: t.falsch, klasse: "bg-falsch/75" },
  ];
  return (
    <div role="img" className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted"
      aria-label={`${t.sicher} sicher, ${t.richtig - t.sicher} gewusst, ${t.falsch} falsch, ${t.gesamt - t.richtig - t.falsch} noch offen`}>
      {teile.map((x, i) => x.n > 0 && <div key={i} className={x.klasse} style={{ width: `${(x.n / t.gesamt) * 100}%` }} />)}
    </div>
  );
}

export function Legende() {
  const p = "inline-block size-2.5 rounded-full";
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span><i className={`${p} bg-richtig`} /> sicher (dreimal gewusst)</span>
      <span><i className={`${p} bg-richtig/45`} /> gewusst</span>
      <span><i className={`${p} bg-falsch/75`} /> falsch</span>
      <span><i className={`${p} border bg-muted`} /> neu</span>
    </p>
  );
}
