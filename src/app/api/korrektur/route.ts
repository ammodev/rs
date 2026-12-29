import { db } from "@/lib/db";
import { korrigiere } from "@/lib/dienst";
import { route } from "@/lib/sitzung";

export const POST = (req: Request) => route(req, (n, e) => korrigiere(db(), n.id, Number(e.antwortId) || 0, e.richtig === true));
