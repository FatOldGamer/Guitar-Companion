# CSS-cascade bij 743 bestaande afwijkingen

De campagne volgt de oorspronkelijke toewijzingsnummers en venstertoestanden uit 0.6d.13. Een regel is als winnaar bewezen als Chromium de herkenbare testkleur teruggeeft nadat die declaratie op dezelfde positie en met dezelfde prioriteit tijdelijk is vervangen. Daarna is de oorspronkelijk berekende waarde opnieuw gecontroleerd.

Van 743 toewijzingen zijn er 743 opnieuw gezien. Bij 743 is minstens één winnende auteursregel experimenteel bevestigd. Bij 0 zichtbare toewijzingen is de oorsprong nog onbewezen en 0 zijn in de oorspronkelijke toestanden niet opnieuw bereikt.

Bij 743 zijn bovendien alle eerder geregistreerde kleuren verklaard. Een samengestelde eigenschap zoals een rand heeft waar nodig een aparte uitkomst per zijde.

De twee extra berekende randkleuren bij de harmoniegereedschappen (§487 en §488) volgen de tekstkleur via `currentColor`. De gerichte herhaling toonde `border-style: none` en `border-width: 0px` op alle vier zijden. Ook deze berekende waarden zijn verklaard. De aanvullende proef staat in het register bij de herhaalde toestand.

Bij de rand van de ingedrukte partituurknop (§7) was de uitkomst #7d92aa in plaats van #2966ac. De regel `#workspace[data-station] .sheet-tools .button[aria-pressed="true"]` wint met `border-color: var(--accent-outline)` uit `src/styles/surfaces.css:87`.

Per observatie staan de oorspronkelijke en berekende waarde, het element, de winnaarsproef, het gebundelde CSS-bestand en de positie in de regelboom in het register. Als een exacte bronovereenkomst ontbreekt of dubbel is, blijft de gebundelde regel de directe runtime-waarneming. Achtergrond- en kaderkleuren zijn hier berekende CSS-waarden. De aparte contrastmeting controleert het beeld.

[Register per toewijzing](d36-css-winnaars-met-bron.json)
