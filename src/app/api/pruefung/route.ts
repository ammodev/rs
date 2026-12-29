import { db } from "@/lib/db";
import { startePruefung } from "@/lib/dienst";
import { route, textListe } from "@/lib/sitzung";

export const POST = (req: Request) =>
  route(req, (n, e) => ({
    id: startePruefung(db(), n.id, {
      themen: textListe(e.themen),
      anzahl: e.anzahl === 40 ? 40 : 30,
      format: e.format === "nrw" ? "nrw" : "gemischt",
      mitZeit: e.mitZeit !== false,
    }),
  }));
