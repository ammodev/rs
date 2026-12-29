import type { Metadata } from "next";
import { PruefungStart } from "@/components/pruefung-start";
import { db } from "@/lib/db";
import { offenePruefung, themenStand } from "@/lib/dienst";
import { nutzerOderStart } from "@/lib/sitzung";

export const metadata: Metadata = { title: "Prüfung" };

export default async function Pruefung() {
  const n = await nutzerOderStart();
  const themen = themenStand(db(), n.id).map(({ slug, titel }) => ({ slug, titel }));
  return <PruefungStart themen={themen} offen={offenePruefung(db(), n.id)} />;
}
