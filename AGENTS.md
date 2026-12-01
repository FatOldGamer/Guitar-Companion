# Guitarist Companion

## Project en versies

Gebruik deze Git-checkout voor ontwikkeling. De tag `v0.6c.4` bevat de broncode van de gepubliceerde nulmeting. Gebruik een commit per afgeronde migratiestap en een tag per uitgebrachte versie.

Installeer met `npm ci` op Node.js 22.18 of nieuwer. Windows-portables gebruiken de bestaande Electron- en Vite-basis.

| Commando | Controle |
| --- | --- |
| `npm run check` | Strikte typen, omvang en complexiteit, importgrenzen, opmaak van de gemigreerde modules en Node-tests |
| `npm run build` | Productiebundel voor Electron |
| `npm run test:desktop` | Windows-rooktest via Electron met een tijdelijk profiel. Bouw eerst de productiebundel |
| `npm run test:desktop -- --accept-audit-c-files` | Zoek-, import- en exportroute |
| `npm run test:desktop -- --accept-audit-d5` | Vijf werkplekken, bladbediening, broncontrole en PDF/WAV-export |
| `npm run test:desktop -- --accept-audit-d6` | Vervolgcontrole van partijbalk, Akkoorden, Uitvoer, bronherkenning en oefenpercentages |
| `npm run test:desktop -- --accept-audit-d7` | Live vervolgcontrole van TAB, de mixer met vier partijen en de gekoppelde bronselectie |
| `npm run test:desktop -- --accept-audit-d8` | Vergelijk ook bronakkoorden en controleer herkenningspartijen en behoud van broncontrole |
| `npm run portable` | Windows-portable bouwen. Gebruikt de gecontroleerde Audiveris- en Poppler-mappen in `.local` |

De lokale muziekproeven voor Antibes en lange oefenlussen draaien als `GC_ANTIBES_PROJECT` en `GC_LONG_PRACTICE_PROJECT` naar de overeenkomstige projectbestanden wijzen. De proeven voor variant D gebruiken `GC_D5_PDF_PROJECT`, een `.guitarist` met vier partijen en een PDF als bron voor de eerste partij. De vervolgcontrole gebruikt ook `GC_D6_SCAN_PDF`, de tweepagina-scan Amazing Grace uit de audit. Testkopieën, installaties en distributies horen buiten Git.

## Architectuur en grenzen

- `src/core/` bevat muziekregels en getypeerde modellen. Deze modules importeren alleen uit de kern en werken zonder DOM, bestandssysteem of Electron. Houd rekenwerk onafhankelijk van de weergave.
- `src/project.mjs` en `src/sources.mjs` lezen en normaliseren projecten en geïmporteerde partijen. Valideer onbekende gegevens aan die grenzen. Werk met de gedeelde partituurtypen in de kern. Bewaar bestaande projectversies en de opgeslagen maat- en partijvolgorde.
- `src/main.mjs` koppelt de werkruimte, toestand en browsergebeurtenissen. Opdrachten onder `src/renderer/` horen bij hun functiegebied. De opdracht-ID is onderdeel van de koppeling met het lint, de opdrachtenzoeker, losse vensters en de Windows-tests.
- `desktop/` handelt bestandsdialogen, lokale opslag, herkenning, afdrukken en IPC af. Behandel IPC-invoer als onbekend en controleer vorm en bevoegdheid voordat acties gegevens wijzigen.
- `tests/*.test.mjs` controleert de muziekkern en de grenzen. `tests/desktop.cjs` koppelt Windows-scenario's aan de uitvoerbare applicatie. Gebruik voor nieuwe controles zo mogelijk bestaande fixtures en opdracht-ID's.

## Conventies

Typeer nieuwe kernmodules in strikte modus. Gebruik `unknown` met validatie voor onbetrouwbare invoer. Onderscheid absolute tellen in kwarten, geschreven en klinkende toonhoogtes en het interne partij-ID van de zichtbare naam. Bestaande JavaScript-modules kunnen getypeerde kernfuncties rechtstreeks aanroepen.

De kwaliteitscontrole bewaakt 500 regels per bestand, 80 per functie en complexiteit 20. Bestaande overschrijdingen staan in `audit/eslint-suppressions.json`. Beperk nieuwe code tot het functiegebied en verwijder uitzonderingen zodra de bijbehorende overschrijding weg is. Formatteer nieuwe en gemigreerde modules volgens de ingestelde richtbreedte van 120 tekens.
