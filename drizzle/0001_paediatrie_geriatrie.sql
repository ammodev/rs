-- „Kinder & ältere Menschen“ wird zu Pädiatrie und Geriatrie. Die Fragen behalten ihre id,
-- damit hängen Antworten, Lernstand und Prüfungen unverändert daran. Titel und Reihenfolge setzt der Seed.
INSERT OR IGNORE INTO themen (slug, titel, beschreibung, lehrplan, sortierung) VALUES
  ('paediatrie', 'Pädiatrie', '', 'C5', 13),
  ('geriatrie', 'Geriatrie', '', 'C6', 14);
--> statement-breakpoint
UPDATE fragen SET thema = 'geriatrie' WHERE thema = 'lebensalter' AND frage IN (
  'Welche Fraktur ist nach einem Sturz beim älteren Menschen wahrscheinlich, wenn ein Bein verkürzt und nach außen gedreht ist?',
  'Warum kann ein Herzinfarkt bei hochbetagten oder diabetischen Menschen übersehen werden?',
  'Welche Vorgehensweise ist bei einem schwerhörigen älteren Patienten sinnvoll?',
  'Welches Medikament kann bei einem Volumenmangel die erwartete Tachykardie verschleiern?',
  'Welche Veränderungen sind im höheren Alter typisch?',
  'Welche Merkmale sprechen eher für eine Demenz als für ein Delir?',
  'Wie heißt der Fachbegriff für ein Druckgeschwür, das bei bettlägerigen Menschen durch langes Liegen entsteht?',
  'Nennen Sie drei Ursachen für Stürze im Alter.',
  'Wie nennt man die regelmäßige Einnahme vieler verschiedener Medikamente, meist fünf oder mehr?',
  'Nennen Sie drei Besonderheiten, auf die Sie beim Transport oder bei der Versorgung älterer Menschen achten.'
);
--> statement-breakpoint
UPDATE fragen SET thema = 'paediatrie' WHERE thema = 'lebensalter';
--> statement-breakpoint
DELETE FROM themen WHERE slug = 'lebensalter';
