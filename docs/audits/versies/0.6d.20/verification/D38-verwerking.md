# D38 · Guitarist Companion 0.6d.20

## Bibliotheek en herkenning

Bij een bekende PDF-uitgave staat **Bibliotheektranscriptie openen** naast **Noten herkennen**. *Baby Brown* en de 367 vioolmaten van *Il carnevale di Venezia* vallen onder de bibliotheek. *Big Butter and Egg Man* had al een opgeslagen partij en gebruikt dezelfde expliciete keuze. De app vermeldt de herkomst op het blad en in Bronnen. Viool en beide pianoversies blijven te kiezen. De pianoversies van Paganini gebruiken de herkenner.

De Paganini-controlekopie heeft dezelfde bytes tot en met het einde van het document, gevolgd door een PDF-commentaar. Dat verschil verandert de bibliotheekkeuze niet. De controle bewaart het origineel of de kopie zoals het bestand werd geopend. Een ander document met gewijzigde pagina-inhoud gaat via PDF-herkenning, ongeacht de titel. Wanneer de herkenner losse delen oplevert, staan ze in bronpaginavolgorde, met de bekende pagina’s per deel. Daarbij blijft de muziek per deel intact.

## Muzikale controles

De Engelstalige Paganini-meldingen zijn vertaald. De twee meldingen in maat 207 en 211 benoemen de onzekerheid over de rust. De Ricordi-scan laat zich lezen als twee rusten. De Ferdinand David-uitgave heeft op die plaatsen één kwartrust en sluit in 6/8. De bibliotheek bewaart de eerdere Ricordi-lezing met de bijgewerkte aanwijzing. In maat 343 zijn vijf geschreven toonhoogtes na de herlezing hersteld. De tweede bronlezing is een steekproef van specifieke passages. [Gecontroleerde passages](Paganini/bronsteekproef.md) · [Aanvullende lezing](Paganini/aanvulling-gemarkeerde-maten.md)

*Amazing Grace* importeert met automatische TAB-scheiding en 84 BPM. De G die al bij maat 10 in de gegevens stond, verschijnt ook bij de weergave van akkoordwisselingen en in de PDF. C in maat 9 en G in maat 13 blijven openstaande bronmeldingen. *La fille aux cheveux de lin* opent met de juiste titel en 66 BPM in Twijfelmaten. **Klopt zo**, **Aanpassen**, **Markeer voor later** en het bewaren van de markeringen na heropenen zijn afzonderlijk doorlopen. De herkenning van de eerste maat van *La fille* vraagt nog correctie.

## Schrijven met het toetsenbord

Selecteer een hele maat via het maatnummer. Klik met Shift op het laatste maatnummer om een reeks te selecteren. De opdrachten staan ook bij Bewerken wanneer een maat is geselecteerd.

- **1** plaatst een noot op een plek die je in de notenbalk aanwijst. In TAB voer je het fretnummer in.
- **Delete** wist de geselecteerde noten. De tijd op die plek blijft beschikbaar als rust.
- **Ctrl+Shift+B** voegt vóór de selectie een lege maat toe. **Ctrl+B** voegt erna een lege maat toe.
- **Shift+Delete** wist de noten en akkoorden in de geselecteerde hele maten van de actieve partij. De maten en hun structuur blijven staan.
- **Ctrl+Delete** verwijdert geselecteerde hele maten uit het stuk, voor alle partijen.
- **Ctrl+Z** maakt een bewerking ongedaan.

Een noot op een bestaande tel verandert de lengte van het stuk niet. Om tussen twee aansluitende noten te schrijven, verkort je een noot en vul je de vrijgekomen tijd. Als er extra tijd in het stuk nodig is, voeg je een maat in of gebruik je Maatsoort om de duur van een bestaande maat te wijzigen.

## Verificatie

De 1.053 codetests zijn geslaagd. De zichtbare proeven voor de editor, bibliotheek, Amazing Grace en Debussy zijn geslaagd op hetzelfde portable-bestand. De eerste repertoireproef gebruikte een vierpartijenproject zonder de herkenningsgegevens die die proef vereist. De hertest op hetzelfde uitvoerbare bestand met het oorspronkelijke testproject doorliep alle vijftien deelproeven.

[Portable-proeven](windows/step0-portable-manifest.json) · [Repertoirehertest](repertoire-hertest/step0-portable-manifest.json) · [Codecontrole](codecontrole.log)

De verse herkenningsproef buiten de bibliotheek besloeg twaalf afgebakende bronlocaties uit vier PDF’s. Twijfelmaten markeerde drie van de acht aangetoonde afwijkingen. Daarmee komt deze steekproef uit op 37,5%, onder het doel van 95%. [Herkenningsmeting per bronmaat](onbekend-meting/Onafhankelijke-PDF-proef.md)

De afzonderlijke opstartmeting gaf 0,29 seconde tot het opstartscherm en 27,50 seconden tot het zichtbare hoofdvenster. Bij drie starts tijdens andere proeven stond het hoofdvenster na 23,01 tot 57,44 seconden in beeld, met een mediaan van 41,95 seconden. De Windows-cache is niet bewust geleegd. [Afzonderlijke start](opstart-rustig/startup.json) · [Drie starts met gelijktijdige belasting](opstart/startup.json)
