# RNOL Plotten — Errata

Afwijkingen in het EZS RNOL-cursusmateriaal zelf: gevallen waarin de
plotgegevens van de opgavenbladen en het antwoordmodel van de docent niet
met elkaar overeenkomen, ook niet binnen de normale afrondingstolerantie van
handmatig plotten. Gecontroleerd met exacte vectorrekening voor relatieve
beweging (zie `plotmath.js` in deze repository), toegepast op de eigen koers
en snelheid en de plotpeilingen en -afstanden van elke oefening — geen
tweede mening, maar dezelfde methode die de cursus leert, zonder de
onnauwkeurigheid van het aflezen met een liniaal.

Bronnen: `RNOL Plotting Exercises.pdf` (het opgavenblad, met de werkelijke
getallen), `answers to exersises.pdf` (het antwoordmodel van de docent) en
`PPT7.pdf` (de lesdia's, alleen gebruikt waar ze een derde gegeven toevoegen).

Overal waar hieronder niets staat, kwamen de berekende waarden goed overeen
met het antwoordmodel — meestal klopte de TCPA op de minuut — dus methode en
materiaal sluiten over het algemeen goed aan. Dit zijn de uitzonderingen.

## 1. Oefening 6a, schip B — het antwoordmodel past niet bij de gegevens van het opgavenblad

Het opgavenblad geeft de drie plots van schip B als **230°/4,0′ om 14:00,
14:06 en 14:12 — elke keer identiek**. Dat is een situatie met constante
peiling en constante afstand: geen relatieve beweging, dus B vaart met eigen
schip mee (dezelfde ware koers en snelheid). Uit deze gegevens volgt voor B
een ware beweging van 125°/13,0 kn — precies de koers en snelheid van eigen
schip (TC 125°, SPD 13 kn), wat bevestigt dat de plotgegevens in zichzelf
kloppen.

Voor een doel zonder relatieve snelheid is er geen nadering of verwijdering:
**de CPA is simpelweg de huidige afstand (4,0′) en TCPA is niet van
toepassing.**

Het antwoordmodel noemt in plaats daarvan **"CPA 3.1, TCPA ///"**. "TCPA ///"
(n.v.t.) past bij de situatie zonder nadering, maar een CPA van 3,1′ is niet
haalbaar met constante gegevens van 230°/4,0′ — de kleinste afstand van een
punt dat (in het relatieve beeld) nooit beweegt, is noodzakelijkerwijs de
afstand zelf. Meest waarschijnlijke verklaring: het antwoordmodel is
geschreven voor een andere uitgave van deze oefening met andere afstanden
voor schip B en is niet bijgewerkt toen de getallen op het opgavenblad
veranderden.

## 2. Oefening 2b — het cursusmateriaal spreekt zichzelf tegen

Bij "om 16:43 werd een koerswijziging van 50° naar stuurboord ingezet, eigen
schip voer om 16:45 koers 296°" geven de lesdia's en het antwoordmodel
verschillende getallen voor dezelfde grootheid:

| Bron | CPA | TCPA |
|---|---|---|
| Lesdia's (`PPT7.pdf`, ~dia 77) | 4,9′ | 17:10 |
| Antwoordmodel (`answers to exersises.pdf`) | 5,1′ | 17:10 |

Beide komen op de minuut nauwkeurig op dezelfde TCPA uit. Rechtstreeks
berekend uit de eigen getallen van het opgavenblad (eigen TC 246°/15 kn, de
plots van schip A, koers 296° vanaf 16:44) volgt een derde waarde, ≈5,8′,
eveneens met TCPA 17:10. Drie bronnen, drie verschillende CPA-waarden, die
alleen in de tijd overeenkomen — dit lijkt een opgebouwde afleesafwijking
over verschillende uitgaven van het materiaal dan één duidelijk "juist"
getal. Wijs studenten erop dat deze CPA-waarde niet nauwkeuriger dan een halve
mijl mag worden opgevat.

## 3. Oefening 1b — het antwoordmodel laat de 6 minuten weg

Bij oefening 1b (gewenste CPA 2 NM; 6 minuten om te berekenen en van koers te
veranderen; nieuwe koers op tijdstip P) ligt P op **06:30**, 6 minuten na de
laatste plot. Een raaklijn vanuit P om 06:30 aan de cirkel van 2 NM, met een
bocht naar stuurboord, geeft een nieuwe koers van **111°** (CPA′ 2,0 NM om
06:59).

Het antwoordmodel geeft **105°**. Dat is de koers die je krijgt als de
raaklijn vanaf 06:24 wordt getrokken, de laatste plot zelf, dus het model
laat de 6 minuten weg die de vraag je laat meenemen. De app gebruikt 111° en
vermeldt de 105° van het model als erratum.
