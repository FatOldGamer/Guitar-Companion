# Kleurplan beoordelen

Open `Kleurenblad.html` in een browser. Het eerste scherm toont de aantallen per thema en de rolkleuren. Kies daarna een functie en open de gewenste rol. Met **Eigenschap** vergelijk je bijvoorbeeld alleen randen. Iedere declaratie is uitklapbaar.

Maak voor een leesbare afbeelding een browseropname op 1.440 × 1.050 pixels bij 100% zoom. Leg het overzicht en de rollen afzonderlijk vast. Gebruik bij lange tabellen een afbeelding per functie. Samenvoegingen boven ΔE 6 vragen daarnaast vóór- en nabeeld in de echte app per venster. De te controleren vensters staan in `beeldbewijs-nodig.json`. Een afbeelding van het kleurenblad is daar geen vervanging voor.

Maak dezelfde uitvoer vanuit de projectmap met de JSON van het vorige kleurenblad en de gearchiveerde bronmap van tag `v0.6d.10`.

```powershell
node tools/build-colour-plan.mjs ".local/d11-verification/kleurrollen-voorstel.json" ".local/d11b-kleurplan" ".local/d29-theory-snapshot-baseline/src"
```

De generator schrijft alleen rapporten. De code en kleuren van de app blijven zoals ze waren.
