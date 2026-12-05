# Kleurtoewijzingen buiten de eerdere schermproef

Alle 3.560 eerder ongemeten toewijzingen uit 0.6d.13 zijn langs dezelfde genummerde regels opnieuw doorgelopen. Per toewijzing vermeldt het register de CSS-voorwaarde, de best bereikte toestand, voorbeelden van vensters, gevonden stijlregels en gemeten eigenschapswaarden. Een kleurvergelijking gebruikt Chromium-berekende waarden van maximaal zestien zichtbare elementen per selector en toestand.

## Meting per toestand

Het register bevat 283 toestanden, waarvan 265 in het hoofdvenster en 3 in losse greepvensters. Daarnaast bevat het 12 toestanden op geëmuleerde smalle schermen en 3 met het afdrukmedium. Het desktopvenster heeft een minimumbreedte van 780 px. De geëmuleerde toestanden met een kleinere breedte tellen afzonderlijk.

| Best bereikte toestand | Toewijzingen |
| --- | ---: |
| Zichtbaar element | 794 |
| Toepassing op het document | 0 |
| Buiten het zichtbare deel | 61 |
| Achter een andere laag | 9 |
| Verborgen element | 140 |
| Pseudo-element zonder zichtbare weergave | 21 |
| Geen element in de doorlopen toestanden | 2.535 |
| Selector niet toetsbaar met DOM | 0 |
| CSS-voorwaarde bleef onwaar | 0 |
| Zonder meting | 0 |

Bij 785 toewijzingen is een zichtbaar element in een gewoon venster bereikt. 9 zijn uitsluitend in emulatie bereikt. In 599 toewijzingen kwam ook de goedgekeurde kleur voor in de gemeten eigenschap. De CSS-cascadeproef verklaart welke declaratie de doorslag geeft als meerdere regels op een eigenschap van toepassing zijn.

## Grootste resterende groepen

| Bestand | Zonder aangetroffen DOM-element |
| --- | ---: |
| workspace.css | 720 |
| studio.css | 351 |
| progression-workbench.css | 225 |
| harmony.css | 216 |
| source-review.css | 168 |
| workspace-tools.css | 162 |
| ribbon.css | 132 |
| feedback024.css | 102 |
| audit-c-workspace.css | 81 |
| practice-workspace.css | 78 |
| score-theory.css | 42 |
| chord-cards-audit.css | 36 |

Geen aangetroffen element betekent alleen dat de selector in deze toestanden geen treffer gaf. Voorwaardelijke fouten, andere projecten, afdrukopbouw buiten het geteste document en oudere schermroutes kunnen eigen elementen toevoegen. Het register vermeldt per regel de inactieve voorwaarden. Een CSSOM-vermelding bevestigt dat de selector en eigenschap geladen waren.

| Aanwijzing bij de niet bereikte selector | Toewijzingen |
| --- | ---: |
| CSS-voorwaarde was in een deel van de proeven inactief | 30 |
| Verwacht een werkruimte zonder data-station | 15 |
| Geen overeenkomst voor selector plus eigenschap in het geladen stijlblad | 15 |
| Selector gebruikt een interactietoestand, zoals hover of focus | 405 |
| Selector verwijst naar voortgang, validatie of foutfeedback | 114 |
| In Chromium geladen selector zonder treffer in deze proeven | 1.956 |

De selector met een werkruimte zonder `data-station` past niet bij de huidige hoofdwerkruimte. De overige aanwijzingen geven aan wat in de selector of CSSOM is aangetroffen.

## Niet doorlopen stappen

Alle toegevoegde handelingen zijn uitgevoerd.

[Register per toewijzing](d36-bereikbaarheid.json)
