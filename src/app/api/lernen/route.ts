import { db } from "@/lib/db";
import { lernrunde, type LernModus } from "@/lib/dienst";
import { route, textListe } from "@/lib/sitzung";

export const POST = (req: Request) =>
  route(req, (n, e) => {
    const modus: LernModus = e.modus === "fehler" || e.modus === "alle" ? e.modus : "standard";
    return { fragen: lernrunde(db(), n.id, textListe(e.themen), modus) };
  });
