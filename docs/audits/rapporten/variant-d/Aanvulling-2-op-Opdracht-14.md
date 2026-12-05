# Aanvulling 2 op Opdracht 14 · na controle van 0.6d.11-stap-0

Stap 0 is aanvaard, op twee punten na (A1 en A2). De stappen vóór de kleurstap (maatvoering, koppen, keuzevormen) mogen doorgaan. De kleurstap begint pas na goedkeuring van een nieuw kleurenblad (deel B). Pas in de app niets aan de kleuren aan voordat dat blad is goedgekeurd.

## A. Correcties

**A1 · Genre wisselen met een toonsoort die het nieuwe genre niet kent.** Live gezien: een stuk in Rock met A♯ groot (de akkoorden A♯, F, Gm, D♯) wordt na een wissel naar Standaard niet omgezet. De toonsoort blijft A♯ groot, terwijl de toonsoortlijst van Standaard geen A♯ kent (wel B♭). De akkoorden worden E♯ en F♯♯m in plaats van F en Gm. Verwacht: omzetting naar de enharmonische toonsoort van het nieuwe genre (B♭ groot, akkoorden F en Gm), of een melding vóór de wissel.
- Test: een stuk in Rock met A♯, D♯ en G♯ groot, dan wisselen naar Standaard, Akoestisch, Klassiek, Blues en Jazz; leg toonsoort en akkoordnamen vast. Doe ook de omgekeerde wissel (Standaard met B♭ groot naar Rock).
- De functielabels per maat na een toonsoortwijziging zijn in orde; dat hoeft niet opnieuw getest.

**A2 · De 21 schermfactoren als bestand.** Lever `icons-data.json` (of een los bestand) met het veld `small`: per regel genre, naam en factor, de 21 stuks. Zo kan ik ze in set 3.2 terugschrijven. De huidige map bevat alleen oud bewijs onder `voor-0.6d.10`.

**A3 · Schaduwtelling.** Leg uit waarom het aantal schaduwwaarden van 63 naar 64 ging.

**A4 · Testreeks.** Draai op de volgende build alle 15 Windows-proeven opnieuw. Houd de pdf-proef (eerste en laatste maat) in de reeks.

## B. Kleurenblad opnieuw (begin van de kleurstap)

Het huidige blad groepeert op CSS-eigenschap: 846 van de 1.545 toepassingen staan als "eigen rol", 299 als "controle". Als alleen de 112 en 170 voorstellen worden goedgekeurd, verdwijnen er maar 3 van de 238 waarden. Maak het blad opnieuw:

1. **Elke toepassing krijgt een rolnaam.** Geen "eigen rol" en geen "controle" meer. Wat geen bestaande rol past, krijgt een nieuwe rol of staat bij "wacht op de eigenaar".
2. **Ontbrekende rollen.** Selectie en accent in rand en tekst (nu een restcategorie; het selectieblauw #306dac heeft 63 plaatsen), focus, en de vlaklagen: geef de 176 vlakken zonder rol een laag (basis, paneel, verhoogd, hover). Geef de zeven rollen zonder kleurwaarde een waarde per thema: contour speellijn, theorietekst, toonsoort, tussendominant, slotbeweging, theoriefiguur, waarschuwingsvlak.
3. **Regels voor samenvoegen.** Tot ΔE 6 bij dezelfde rol én dezelfde eigenschap: samenvoegen en melden. Van ΔE 6 tot 10: alleen met een voor- en nabeeld per venster. Boven ΔE 10: een andere rol, of mijn en jouw keuze. Nooit samenvoegen over eigenschap heen (tekst, rand, vlak).
4. **Eén formule.** Houd CIE76 (D65) aan en vermeld die bij elke meting.
5. **Tabel per rol en thema.** Aantal waarden vóór en na, en het totaal na uitvoering. Laat zien dat het doel van 60 haalbaar is; zo niet, noem de rollen die het tegenhouden.
6. **Groene koppen (14 toepassingen) en warme aardetinten (104)** blijven apart, met een voor- en nabeeld in licht en donker voor de acht vensters, voor jouw beslissing.
7. **Schaduwen.** Wijs de overige schaduwen toe aan de drie niveaus, het achtergronddoek, de scrim en de tint, in één tint.

## Aanvaard als af

A1 met test en beeld, A2 als bestand, A3 beantwoord, A4 gedraaid en een nieuw kleurenblad dat aan B1 tot en met B7 voldoet, met een telling die het doel van 60 onderbouwt.
