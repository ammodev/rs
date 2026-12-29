/** Schickt JSON an eine Route und wirft bei Fehlern eine anzeigbare Meldung. */
export async function sende<T = unknown>(url: string, daten: unknown = {}, method = "POST"): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten) });
  } catch {
    throw new Error("Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.");
  }
  const e = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(e.fehler ?? "Da ist etwas schiefgelaufen. Bitte versuche es noch einmal.");
  return e as T;
}

export const meldung = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const prozent = (x: number) => `${Math.round(x * 100)} %`;
export const datum = (ms: number) =>
  new Date(ms).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });
