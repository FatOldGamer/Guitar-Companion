# Guitarist Companion 0.6b.0

Variant B verwerkt het tweede onafhankelijke UI/UX-rapport. Het bronarchief van 0.5.30 is het vertrekpunt. Het meegeleverde auditrapport bevat de oorspronkelijke bevindingen en de voorgestelde gebruikstaken.

## Belangrijkste wijzigingen

- Het lege blad geeft vier benoemde startkeuzes, met recente muziekstukken zodra die beschikbaar zijn. Het blad kan ook direct worden bewerkt.
- Het lint toont de bewerkpartij en de selectie. Korte labels bij veelgebruikte pictogrammen zijn instelbaar. Waar een taak een selectie nodig heeft, staat erbij wat je op het blad kunt selecteren.
- Kaarten toont de inzet of het maatbereik waarvoor een voorstel geldt. Voor grepen kun je kiezen tussen alle gelijknamige inzetten, het bereik in Kaarten en één inzet. Na toepassen kun je de wijziging ongedaan maken.
- Oefenen bundelt bereik, snelheid en mixer. De afspeelbalk toont waar het afspelen begint. De mixer heeft Solo en toont de luisterstatus bij de partijtabs.
- De bladkop bevat de weergave voor het scherm, inclusief TAB groot. De papierinstellingen bepalen het blad in PDF. Het grotere opmaakvenster geeft de voorvertoning meer ruimte.
- Eén exportvenster kiest formaat en partij. PDF kan een enkele partij bevatten, alle partijen achter elkaar of losse bestanden per partij. De voorvertoning gebruikt de PDF die wordt opgeslagen. Openen en Toon map zijn na de export beschikbaar.
- Teruggaan uit een zoekresultaat herstelt de zoekinvoer. Na een herkenningsfout kun je de PDF opnieuw proberen met dezelfde paginaselectie. Bij sluiten met wijzigingen is Opslaan en sluiten beschikbaar.

## Testgrenzen

De 800 Node-regressietests zijn geslaagd. Vier werkruimtescenario’s zijn in de gebundelde app doorlopen. Zes scenario’s testten de bestandsroute in de Windows Portable. Een controle van de bestandsintegriteit bevestigde dat beide testbundels dezelfde productie-inhoud hebben. De directe Windows-proeven voor Kaarten en harmonie doorliepen 13 en 21 scenario’s. Een aparte oefenproef gebruikte vier partijen van Dans les rues d’Antibes.

De Windows-proeven gebruiken proefkopieën en een vaste catalogus. De PDF-herstelproef simuleert een herkenningsfout. Meeluisteren is getest met gesimuleerde microfoontoegang. De audit stelt aparte gebruiksproeven met beginnende en ervaren spelers voor, waaronder vindbaarheid zonder uitleg, NVDA en leesbaarheid op fysieke afstand. Ook een sleepbare lintbreedte en het omzetten van alle specialistische vensters naar kleine popovers zijn in deze ronde niet uitgevoerd.

De gebundelde proef bevestigde de hoogte en bediening van het smalle opmaakvenster via Chromium. De schermafbeelding van die smalle weergave is uit de ontwikkelbuild afkomstig.

Het muziekbestandsformaat blijft bruikbaar in dezelfde 0.5.30-familie. Variant B gebruikt een eigen gebruikersprofiel. Windows toont 0.6b.0. De interne pakketversie is `0.6.0-b.0`.
