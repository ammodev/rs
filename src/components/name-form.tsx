"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { meldung, sende } from "@/lib/abruf";

export function NameForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(false);

  async function absenden(e: React.FormEvent) {
    e.preventDefault();
    setLaedt(true);
    setFehler("");
    try {
      await sende("/api/nutzer", { name });
      router.refresh();
    } catch (e) {
      setFehler(meldung(e));
      setLaedt(false);
    }
  }

  return (
    <form onSubmit={absenden} className="max-w-md">
      <label htmlFor="name" className="font-semibold">Dein Name</label>
      <div className="mt-2 flex gap-2">
        <Input id="name" autoComplete="nickname" required minLength={2} maxLength={40} value={name}
          onChange={(e) => setName(e.target.value)} aria-describedby="name-hinweis" className="h-12 bg-card text-base md:text-base" />
        <Button type="submit" size="lg" disabled={laedt}>Loslegen</Button>
      </div>
      {fehler && <p role="alert" className="mt-2 text-falsch">{fehler}</p>}
      <p id="name-hinweis" className="mt-3 text-sm text-muted-foreground">
        Kein Passwort. Mit demselben Namen machst du auf jedem Gerät dort weiter, wo du warst. Wer deinen Namen
        eingibt, sieht deinen Lernstand, also nimm etwas Eindeutiges.
      </p>
    </form>
  );
}

export function NameWechseln({ name }: { name: string }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-1 text-sm">
      <span className="max-w-32 truncate font-medium">{name}</span>
      <Button variant="ghost" size="sm" onClick={async () => {
        await sende("/api/nutzer", {}, "DELETE");
        router.push("/");
        router.refresh();
      }}>Wechseln</Button>
    </div>
  );
}
