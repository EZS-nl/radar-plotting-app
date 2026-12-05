# RNOL Plotten — Errata

Abweichungen im EZS RNOL-Kursmaterial selbst: Fälle, in denen die
Plotdaten des Arbeitsblatts und der Lösungsschlüssel des Dozenten nicht
zusammenpassen, auch nicht innerhalb der normalen Rundungstoleranz beim
Handplotten. Geprüft mit exakter Vektorrechnung der Relativbewegung (siehe
`plotmath.js` in diesem Repository), angewendet auf den eigenen Kurs und die
Fahrt sowie die Plotpeilungen und -entfernungen jeder Übung — keine zweite
Meinung, sondern dieselbe Methode, die der Kurs lehrt, ohne die Ungenauigkeit
des Ablesens mit dem Lineal.

Quellen: `RNOL Plotting Exercises.pdf` (das Arbeitsblatt mit den tatsächlichen
Zahlen), `answers to exersises.pdf` (der Lösungsschlüssel des Dozenten) und
`PPT7.pdf` (die Vorlesungsfolien, nur verwendet, wo sie einen dritten
Datenpunkt liefern).

Überall, wo unten nichts steht, stimmten die berechneten Werte gut mit dem
Lösungsschlüssel überein — meist passte der TCPA auf die Minute —, Methode
und Material passen also insgesamt gut zusammen. Dies sind die Ausnahmen.

## 1. Übung 6a, Schiff B — der Lösungsschlüssel passt nicht zu den Daten des Arbeitsblatts

Das Arbeitsblatt gibt die drei Plots von Schiff B als **230°/4,0′ um 14:00,
14:06 und 14:12 — jedes Mal identisch**. Das ist eine Lage mit konstanter
Peilung und konstanter Entfernung: keine Relativbewegung, B läuft also mit
dem eigenen Schiff mit (gleicher rechtweisender Kurs und gleiche Fahrt). Aus
diesen Daten ergibt sich für B eine wahre Bewegung von 125°/13,0 kn — genau
Kurs und Fahrt des eigenen Schiffs (TC 125°, SPD 13 kn), was bestätigt, dass
die Plotdaten in sich stimmig sind.

Für ein Ziel ohne Relativgeschwindigkeit gibt es weder Annäherung noch
Entfernung: **der CPA ist einfach die aktuelle Entfernung (4,0′) und TCPA
gilt nicht.**

Der Lösungsschlüssel nennt stattdessen **"CPA 3.1, TCPA ///"**. "TCPA ///"
(n. z.) passt zur Lage ohne Annäherung, aber ein CPA von 3,1′ ist mit den
konstanten Daten 230°/4,0′ nicht erreichbar — der kleinste Abstand eines
Punkts, der sich (im Relativbild) nie bewegt, ist zwangsläufig die
Entfernung selbst. Wahrscheinlichste Erklärung: der Lösungsschlüssel wurde
für eine andere Ausgabe dieser Übung mit anderen Entfernungen für Schiff B
geschrieben und nicht angepasst, als sich die Zahlen auf dem Arbeitsblatt
änderten.

## 2. Übung 2b — das Kursmaterial widerspricht sich selbst

Bei "um 16:43 wurde eine Kursänderung von 50° nach Steuerbord eingeleitet,
das eigene Schiff lief um 16:45 Kurs 296°" geben die Vorlesungsfolien und der
Lösungsschlüssel für dieselbe Größe unterschiedliche Zahlen:

| Quelle | CPA | TCPA |
|---|---|---|
| Vorlesungsfolien (`PPT7.pdf`, ~Folie 77) | 4,9′ | 17:10 |
| Lösungsschlüssel (`answers to exersises.pdf`) | 5,1′ | 17:10 |

Beide stimmen beim TCPA auf die Minute überein. Direkt aus den eigenen Zahlen
des Arbeitsblatts berechnet (eigener TC 246°/15 kn, die Plots von Schiff A,
Kurs 296° ab 16:44) ergibt sich ein dritter Wert, ≈5,8′, ebenfalls mit TCPA
17:10. Drei Quellen, drei verschiedene CPA-Werte, die nur im Zeitpunkt
übereinstimmen — das sieht nach einer über mehrere Ausgaben des Materials
angesammelten Ablese-Abweichung aus und nicht nach einer einzigen eindeutig
"richtigen" Zahl. Es lohnt sich, Studierende darauf hinzuweisen, dass man
diesem CPA-Wert nicht besser als auf eine halbe Meile trauen sollte.

## 3. Übung 1b — der Lösungsschlüssel lässt die 6 Minuten weg

Bei Übung 1b (gewünschter CPA 2 NM; 6 Minuten zum Rechnen und Kursändern;
neuer Kurs zum Zeitpunkt P) liegt P bei **06:30**, 6 Minuten nach dem letzten
Plot. Eine Tangente von P um 06:30 an den 2-NM-Kreis, mit Drehung nach
Steuerbord, ergibt einen neuen Kurs von **111°** (CPA′ 2,0 NM um 06:59).

Der Lösungsschlüssel gibt **105°**. Das ist der Kurs, den man erhält, wenn
die Tangente von 06:24 aus gezogen wird, dem letzten Plot selbst; der
Schlüssel lässt also die 6 Minuten weg, die die Aufgabe berücksichtigen
lässt. Die App verwendet 111° und vermerkt die 105° des Schlüssels als
Erratum.
