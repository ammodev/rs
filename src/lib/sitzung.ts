import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { Hinweis, holeNutzer, type Nutzer } from "./dienst";

export const COOKIE = "rs_nutzer";

export async function aktuellerNutzer(): Promise<Nutzer | null> {
  const id = Number((await cookies()).get(COOKIE)?.value);
  return Number.isInteger(id) ? holeNutzer(db(), id) : null;
}

/** Für Seiten: ohne Namen geht es zur Startseite. */
export async function nutzerOderStart(): Promise<Nutzer> {
  return (await aktuellerNutzer()) ?? redirect("/");
}

type Eingabe = Record<string, unknown>;

/** Rahmen für die JSON-Routen: Nutzer prüfen, Eingabe lesen, Hinweise als Fehlertext zurückgeben. */
export async function route(req: Request, fn: (nutzer: Nutzer, eingabe: Eingabe) => unknown): Promise<Response> {
  try {
    const nutzer = await aktuellerNutzer();
    if (!nutzer) throw new Hinweis("Bitte gib zuerst deinen Namen ein.", 401);
    return Response.json((await fn(nutzer, await lies(req))) ?? { ok: true });
  } catch (e) {
    return fehler(e);
  }
}

export async function lies(req: Request): Promise<Eingabe> {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new Hinweis("JSON erwartet.", 415);
  const text = await req.text();
  if (text.length > 300_000) throw new Hinweis("Die Anfrage ist zu groß.", 413);
  try {
    const e = JSON.parse(text);
    if (e && typeof e === "object" && !Array.isArray(e)) return e;
  } catch {}
  throw new Hinweis("Die Anfrage ist kein gültiges JSON.");
}

export function fehler(e: unknown): Response {
  if (e instanceof Hinweis) return Response.json({ fehler: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ fehler: "Da ist etwas schiefgelaufen. Bitte versuche es noch einmal." }, { status: 500 });
}

export const textListe = (x: unknown): string[] =>
  Array.isArray(x) ? x.filter((s): s is string => typeof s === "string").slice(0, 50) : [];
