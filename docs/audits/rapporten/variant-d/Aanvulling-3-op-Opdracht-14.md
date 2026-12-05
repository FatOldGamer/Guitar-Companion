# Aanvulling 3 op Opdracht 14 · naar aanleiding van 0.6d.11-opmaak

Dit is de derde aanvulling. Lees eerst Opdracht 14 en Aanvulling 2. Wat daar staat en hier niet wordt genoemd, blijft zoals het was. Ik heb 0.6d.11-opmaak nagelopen aan de hand van jullie bewijs (checksum, codetests, de 15 repertoireproeven, de pdf, de kleurplan-gegevens en de voor- en nabeelden).

## Wat is aanvaard

- **A1 genrewissel.** Alle 16 wissels geven dezelfde klinkende toonhoogtes, B♭ F Gm E♭ in plaats van A♯ E♯ F♯♯m, en terug naar Rock weer A♯ F Gm D♯. Aanvaard.
- **A3 schaduwtelling.** De hertelling klopt: vier waarden werden rolverwijzingen, één inzetlijntje is nieuw. Aanvaard.
- **A4.** 1.006 van 1.006 codetests, 15 van 15 repertoireproeven, negen routes met dezelfde SHA-256, en een pdf met maat 1 tot en met 24 en de laatste TAB. Aanvaard.
- **Koppen en keuzevormen** in de beelden: gewone hoofdletters, Sluiten, vinkjes bij geselecteerde keuzes. Aanvaard, onder voorbehoud van de live controle.

## A · B6 opnieuw, want het bewijs is leeg

Van de 32 vergelijkingen in B6 zijn er 31 pixel voor pixel gelijk aan de huidige app, en één verschilt in één pixel. Er zijn 14 groene regels en 80 warme regels gewijzigd zonder dat er iets zichtbaar veranderde. Daarmee kan de eigenaar niet beslissen, en het besluit blokkeert de telling (zie B).

1. Meet per CSS-regel met een kleur of die in de draaiende app wordt gebruikt. Gebruik de CSS-dekking van Chromium (bijvoorbeeld rule usage tracking) tijdens de negen routes, de 15 repertoireproeven en de vensters die nu ontbreken: Theorie, Bibliotheek en elk ander venster dat bereikbaar is. Lever één lijst per regel: bestand, regel, selector, kleur, gebruikt ja of nee, in welk venster.
2. Voor regels die nooit worden gebruikt: stel verwijdering voor, met de kleurwaarden die daarmee uit de telling gaan. Dit is geen kleurkeuze en verandert niets zichtbaars.
3. Voor regels die wel in beeld komen: voor- en nabeeld in dezelfde venstergrootte (1.424 × 921) en dezelfde toestand, per thema. Toon bij elk paar welk element verandert.
4. Voor de 14 groene en alle warme regels die in beeld komen: laat in het beeld zien wat het voorstel is (--heading voor de koppen, koele ondergronden voor de aardetinten).

## B · Kleurplan van boven naar beneden

Het blad geeft nu elke toepassing een rol (B1 gehaald), maar de uitkomst is 296 → 307 (t/m ΔE 6) → 291 (t/m ΔE 10). Dat komt doordat er alleen van onderop wordt samengevoegd: --text heeft in Licht 88 waarden, na ΔE 10 nog 49. Een rol met 49 waarden is geen rol.

1. **Budget per rol.** Geef elke rol per thema een aantal waarden dat past bij zijn betekenis: een tekstrol één tot vier waarden, --heading één, --border één tot drie, een laagrol één, enzovoort. Toon de tabel rol × thema met het budget, het huidige aantal en de waarde of waarden die blijven.
2. **Toewijzen.** Wijs elke toepassing toe aan de dichtstbijzijnde waarde van haar rol, met ΔE en vensters erbij. Boven ΔE 10 kies je zelf een andere rol, tenzij de toepassing een eigen betekenis heeft; leg die betekenis dan vast. "Wacht op eigenaar" is geen toewijzing.
3. **Ondergrens opnieuw.** De ondergrens van 75, 82 en 80 is vaste kleuren (20, 27, 25) plus 55 kleuren die op de eigenaar wachten. Het getal 55 is in alle thema's gelijk en hangt aan het besluit uit A. Reken de ondergrens zonder aanname over dat besluit, en noem de vaste kleuren één voor één met de reden dat ze buiten de opdracht vallen.
4. **Doel.** Mijn doel van 60 was te krap voor drie thema's. Ik stel voor: ten hoogste 100 waarden per thema, inclusief de vaste kleuren, en ten hoogste 200 in de unie. De eigenaar bevestigt dit. Toon in de tabel van punt 1 dat het haalbaar is.
5. **Schaduwen.** B7 staat in het voorstel (drie niveaus, één tint, achtergronddoek, scrim), maar --shadow-1 telt nog 28 verschillende kleuren. Neem het schaduwplan op in de telling.
6. De app en het palet in de portable blijven ongewijzigd tot de eigenaar het blad heeft goedgekeurd.

## C · Opmaak afmaken

1. De migratie omvat 10 van de 38 bestanden. In de volledige bron zijn de radii van 26 naar 29 gegaan en de lettergroottes van 53 naar 60, doordat tokens en berekeningen meetellen. Migreer de overige bestanden of laat per bestand zien waarom niet, en laat de telling per bestand zien. De doelen blijven: vier radii, zeven lettergroottes, vijf mediavarianten.
2. Gebruik voor elk voor-nabeeld dezelfde venstergrootte. In de hoofdvergelijking zijn de beelden "voor" 1.783 × 974 en de beelden "na" 1.424 × 921; daarmee zijn afstandsverschillen niet te beoordelen. De drie maatproeven bovenaan zijn wel gelijk.
3. Controleer de kop van het paneel Schrijven zonder selectie. In het bewijs staat de titel rechts met veel ruimte naast het pictogram; in stap-0 stond hij ernaast. Herstel dat of leg uit waarom het zo hoort.
4. Het verschil van 3 tot 6 px bij negen declaraties is gemeld. Eén daarvan (`.progression-note-value`, 30 naar 24 px) zit in een venster dat niet draait; bevestig dat het verwijderd of bereikbaar is.

## D · Kleine punten

1. A2: het losse bestand toont dat de 21 factoren gelijk zijn aan 0.6d.10. Lever ook de bestandsgegevens waaruit blijkt dat set 3.1 in de app zit (naam en SHA-256 van het pictogrambestand in de portable).
2. Leg uit wat `persisted.trumpet` (Ab, Bb) in de genrewisselproef betekent bij stukken in B♭, E♭ en A♭ groot. Ik verwachtte geschreven toonsoorten voor een trompet in B♭.

## Oplevering

Een nieuwe portable met alleen C en D (de kleurstap pas na goedkeuring), een nieuw kleurenblad voor A en B, en daarbij weer de lijst van niet-live geziene dingen.
