# Aanvulling op Opdracht 14 · na controle van 0.6d.10

Dit is een aanvulling op de opdracht voor 0.6d.10 en 0.6d.11. Opdracht 7 tot en met 13 blijven staan zoals ze zijn opgeleverd, op de punten hieronder na. Opdracht 14 (maatvoering, koppen, keuzevormen) blijft ongewijzigd, met één aanpassing in de kleurstap (punt 7). De bevindingen staan met bewijs in het auditrapport onder D29.

Werk eerst stap 0 af, voordat je met Opdracht 14 begint. Elk punt krijgt een eigen bewijsbestand in `verification/`, met beeld voor en na.

## Stap 0 · correcties

### 0.1 Rock, A# groot: foute functielabels in het akkoordenschema (D29.1, Hoog)

In rock met toonsoort A# groot tonen de schemakaarten voor dezelfde akkoorden andere functies dan in standaard met Bb groot.

| Akkoord | Standaard, Bb groot | Rock, A# groot (nu) |
| --- | --- | --- |
| Bb of A# | I · T | dubbel verlaagde II |
| F | V · D | dubbel verlaagde VI |
| Gm | vi · T | ii · S |
| Eb of D# | IV · S | verlaagde VII |
| C7 | II7 · S | V7 · D |

Het zijpaneel ernaast (Wat kan erna?) geeft wel de goede functies. Er zijn dus twee berekeningen die elkaar tegenspreken.

Eis:

- Trap, functie (T, S, D) en label worden berekend uit toonklassen ten opzichte van de tonica. De spelling (kruis of mol) bepaalt alleen hoe het resultaat wordt getoond, nooit wat het is.
- Schema en zijpaneel gebruiken dezelfde functie.
- Test: voor alle twaalf grondtonen, zes genres en de zeven diatonische akkoorden plus V7 en II7 is het functielabel gelijk aan dat van standaard in dezelfde toonsoort. Een enharmonisch gelijke toonsoort mag een andere spelling hebben, maar nooit een ander label. De bestaande test "rock spelt bemolde tonen enharmonisch en houdt verlaagde akkoordgraden hoorbaar hetzelfde" toetst alleen toonhoogte en blijft staan.
- Bewijs: `rock-akkoorden.png` met A# groot toont I · T, V · D, vi · T, IV · S en II7 · S bij A#, F, Gm, D# en C7.

### 0.2 Partijchips bovenin zijn niet themabaar (D29.3, Midden)

In donker en hoog contrast zijn de partijchips (Gitaar, Trompet) wit (255, 255, 255). De gekozen chip is lichtblauw (233, 243, 251), precies als in licht.

Eis:

- Chip, gekozen chip, rand, tekst en de kleine knoppen erin (volume, mixer, 100 %) krijgen rolnamen in `tokens.css` en volgen het thema.
- Contrast: tekst op chip minstens 4,5 : 1, rand van de gekozen chip minstens 3 : 1 tegen de balk, in licht, donker en hoog contrast.
- Test (themadekking): voor acht vensters in donker en hoog contrast mag buiten het notenblad geen vlak groter dan 24 × 24 px zuiver wit zijn. Het rapport noemt elke uitzondering met reden.

### 0.3 Schermfactoren terugschrijven in de set (D29.6, Laag)

De app voegt 21 schermfactoren toe aan de 56 inpasfactoren van de set (`iconen-screen-fit.json`). Daardoor wijken set en app af op kleine maten.

Eis: schrijf de 21 factoren in `icons-data.json` als apart veld (bijvoorbeeld `small`), zodat de set de enige bron is. De app leest alleen nog dat veld. De rock-variant van `harmony-cadence` heeft dan geen extra schaallaag meer in de app. Maak de vergelijking in `negen-genre-iconen.diff` opnieuw; de enige verschillen die mogen blijven zijn het plectrum (ten opzichte van set 3) en de blueshalo via CSS.

### 0.4 Stappenbalk: huidige stap niet uitschakelen (D29.7, Laag)

In `stijl-proef.json` staat de huidige stap met `disabled: true`. Schermlezers melden dan "niet beschikbaar" voor de stap waar je bent.

Eis: de huidige stap krijgt `aria-current="step"` en is niet uitgeschakeld. Alleen stappen die nog niet bereikbaar zijn krijgen `aria-disabled="true"`, met de reden in `aria-describedby`. Toetsenbord: Tab bereikt de huidige stap, Enter op de huidige stap doet niets en meldt niets.

### 0.5 Eén tekenconventie voor mol en kruis (D29.8, Laag)

Nu staan "Bb groot" en "A# groot" als letters in kop, schema en chip, "B♭" als teken in de theorietekst van standaard en "A#" als letter plus # in die van rock.

Eis: voer dit pas uit na het besluit van de eigenaar. Mijn advies: overal ♯ en ♭ als teken in lopende tekst, chips en labels; letters alleen in invoervelden en bestandsnamen. Zoek-, Ctrl + K- en toegankelijkheidsteksten blijven werken met beide schrijfwijzen.

### 0.6 Bewijs aanvullen

- Toonsoort met latere modulatie: het rapport noemt die proef, maar `opdracht-7-8-desktop.json` bevat hem niet. Voeg de stap toe (bladkop, schema, chip en Theorie na een modulatie in maat 5).
- Acties zonder pictogram (D29.5): voor K102, K103, K291, K540, K085 en K608 een beeld uit het gereedschap waarop de knop met pictogram te zien is, of de reden waarom die knop er geen heeft. De 38 regels met "bediening binnen het gereedschap" krijgen per gereedschap één beeld met de aangewezen knoppen.
- Geef bij elke Windows-proef de SHA-256 van het uitvoerbare bestand waarop ze draaide, en zorg dat die gelijk is aan `SHA256SUMS.txt` in `release/`. In 0.6d.10 draaiden de stijlproef en de wielproef op twee builds (5561FB… en 43FC48…) die alleen in een testbestand verschilden. Dat was bewezen, maar eenvoudiger is één build.

## Besluiten die bij de eigenaar liggen

Voer deze niet zelf in. Wacht op het besluit.

1. A#, D# en G# groot in rock hebben tien, negen en acht kruisen. Nu staat er dan geen voorteken (D29.2). Optie a: kruisen blijven, tekens per noot, een regel uitleg. Optie b: Bb, Eb of Ab als toonsoortnaam, met mollen in die toonsoort.
2. De instrumentnaam "Trompet in A#" in rock.
3. Eenwording van primaire knop en stappen op 59 plekken met een kleurverschil boven ΔE 6 (advies: goedkeuren) en de oranje Afspelen-knop als aparte rol `--transport` (advies: behouden).

## 7 · Aangepaste kleurstap van Opdracht 14

In 0.6d.10 zijn kleuren alleen samengevoegd tot ΔE 6. Er blijven 239 uitgaande waarden over uit de kleurkaart, waarvan 238 heten `--palette-<hex>` en geen rol hebben; 103 komen één keer voor (`token-map.json`). Voor de doelgrens van 60 in `style-nulmeting.json` is een andere werkwijze nodig.

1. Maak een kleurenblad (HTML en PNG) met alle 238 waarden, gegroepeerd per dichtstbijzijnde themarol, elk met kleurvlak, hex, aantal plaatsen, rol, ΔE tot die rol en een voorbeeld van waar de kleur voorkomt. Waarden binnen ΔE 10 van een rol staan bovenaan.
2. Geef per groep een voorstel (samenvoegen, behouden als eigen rol, of verwijderen) en wacht op de goedkeuring van de eigenaar. Voeg niets samen boven ΔE 6 zonder die goedkeuring.
3. Na goedkeuring: hernoem elk behouden `--palette-<hex>` naar een rolnaam. Het rapport geeft het aantal kleurwaarden vóór en na, en de lijst met rollen.

De rest van Opdracht 14 (maatvoering, koppen, keuzevormen, hoofdletters of zinsvorm na besluit) blijft zoals beschreven.

## Acceptatie

- Rock met A# groot toont de functielabels van standaard (0.1).
- Geen wit vlak buiten het blad in donker en hoog contrast (0.2).
- Eén bron voor de schermfactoren van de iconen (0.3).
- De huidige stap is niet uitgeschakeld (0.4).
- Alle bewijsbestanden uit 0.6 staan in `verification/`.
- Het kleurenblad staat bij de oplevering, met voorstellen per groep.
