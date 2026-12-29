import type { Metadata } from "next";
import { Lernrunde } from "@/components/lernrunde";
import { db } from "@/lib/db";
import { themenStand } from "@/lib/dienst";
import { nutzerOderStart } from "@/lib/sitzung";

export const metadata: Metadata = { title: "Lernen" };

export default async function Lernen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const n = await nutzerOderStart();
  const { themen, modus } = await searchParams;
  const gewaehlt = typeof themen === "string" ? themen.split(",") : [];
  const titel = themenStand(db(), n.id).filter((t) => gewaehlt.includes(t.slug)).map((t) => t.titel).join(", ");
  return <Lernrunde key={`${themen}|${modus}`} themen={gewaehlt} startModus={modus === "fehler" ? "fehler" : "standard"} titel={titel || "Alle Themen"} />;
}
