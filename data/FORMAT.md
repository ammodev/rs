# Format der Fragendateien

Eine Datei pro Thema unter `data/fragen/NN-name.txt`. Erste Zeile:

```
# slug | Titel | Kurzbeschreibung | Bezug zum Rahmenlehrplan NRW
```

Danach Fragenblöcke, getrennt durch Leerzeilen. Die erste Zeile legt den Typ fest:

```
? Single-Choice-Frage           (genau ein +, drei -)
+ richtige Antwort
- falsche Antwort
> Erklärung (optional, ein bis zwei Sätze)

?? Multiple-Choice-Frage        (mindestens zwei +, mindestens zwei -)
+ richtig
+ richtig
- falsch
- falsch
> Erklärung

T Textfrage | 3                 (Zahl = wie viele Punkte für volle Wertung nötig sind)
= Angezeigte Musterantwort | stichwort | stichwort
= Zweite Musterantwort | stichwort
> Erklärung
```

Stichwörter sind klein geschriebene Wortteile und werden als Teiltreffer in der
Antwort gesucht („atemfreq“ findet „Atemfrequenz“). Kurze Stichwörter (bis 3 Zeichen) und
Zahlen müssen als ganzes Wort vorkommen. Umlaute normal schreiben. Pro Musterantwort zählt
höchstens ein Punkt; ein Stichwort darf nicht auch in der Frage stehen.

Bildfragen stehen in `data/bilder.json`, die Zeichnungen als SVG in `public/bilder/`.
