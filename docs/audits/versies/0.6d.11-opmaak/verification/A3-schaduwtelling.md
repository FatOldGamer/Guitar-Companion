# A3 · Schaduwtelling 63 → 64

De telling vergelijkt de unieke `box-shadow`-declaratiewaarden in de twee versietags. De tekst van elke declaratie telt als waarde. Een ingevulde rol zoals `var(--shadow-1)` telt daarmee verschillend van een letterlijke schaduw.

| Onderdeel | 0.6d.10 | 0.6d.11-stap-0 |
| --- | --- | --- |
| Bronafbeelding | `0 1px 5px var(--palette-00000022)` | `var(--shadow-1)` |
| Actieve werkplek | `inset 3px 0 var(--palette-e89556)` | `inset 3px 0 var(--nav-active)` |
| Bedieningsknoppen bij een noot | `0 4px 13px var(--palette-00000055)` | `var(--shadow-3)` |
| Papier in de werkruimte | `0 2px 4px var(--palette-2735260c), 0 8px 24px var(--palette-27352612)` | `var(--shadow-2)` |
| Geselecteerde partijchip |  | `inset 0 -2px var(--part-chip-selected-border)` |

Vier waarden maakten plaats voor rolverwijzingen. Het nieuwe inzetlijntje van 2 px onder de gekozen partijchip gebruikt dezelfde CSS-eigenschap en veroorzaakt de toename met één. [Bronlocaties en hertelling](schaduwtelling.json)
