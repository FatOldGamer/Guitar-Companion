const iowaUrl = 'https://theremin.music.uiowa.edu/MIS.html';
const standardLicenses = Object.freeze({
  'CC0-1.0': ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  Unlicense: ['The Unlicense', 'https://unlicense.org/'],
  'CC-BY-3.0': ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'],
  'CC-BY-4.0': ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  MIT: ['MIT', 'https://opensource.org/license/mit'],
});

export const MS_BASIC_LICENSE_SOURCE = Object.freeze({
  name: 'MuseScore Studio 4.6.5 · MS Basic',
  url: 'https://github.com/musescore/MuseScore/tree/v4.6.5/share/sound',
  license: 'MIT',
  licenseUrl: 'https://github.com/musescore/MuseScore/blob/v4.6.5/share/sound/MS%20Basic_License.md',
  licenseFile: 'MS Basic_License.md',
  attribution:
    'Copyright- en toestemmingsverklaringen behouden. Behoud ook de namen en bijdragen uit MS Basic_License.md, waaronder Frank Wen, Michael Cowgill, S. Christian Collins, Ethan Winer en Michael Schorsch.',
});

export function recordingLicense(source) {
  if (
    source?.license === 'Unrestricted project use' &&
    source.terms === iowaUrl &&
    source.name === 'University of Iowa Electronic Music Studios'
  ) {
    return {
      label: 'Toestemming voor onbeperkt projectgebruik',
      termsUrl: iowaUrl,
      redistributionAllowed: true,
      scope: 'adapted-in-app',
      redistribution:
        'Ja, als aangepaste klankbank in de app. Losse herdistributie van de ruwe opnamen wordt niet apart genoemd.',
      creditRequired: false,
      credit:
        'Geen verplichte vermelding opgegeven. Bron vermeld als University of Iowa Electronic Music Studios, Musical Instrument Samples, Lawrence Fritts.',
    };
  }
  const code = source?.license;
  const standard = Object.hasOwn(standardLicenses, code) && standardLicenses[code];
  if (!standard) throw Error(`Geen duidelijke toestemming voor herdistributie van ${source?.name ?? 'de opname'}.`);
  const [label, licenseUrl] = standard;
  const creditRequired = code.startsWith('CC-BY-') || code === 'MIT';
  if (creditRequired && !source.attribution?.trim())
    throw Error(`Verplichte bronvermelding ontbreekt voor ${source.name}.`);
  return {
    label,
    termsUrl: source.licenseUrl ?? licenseUrl,
    redistributionAllowed: true,
    scope: 'source-and-adaptation',
    redistribution: creditRequired ? 'Ja, onder de vermelde licentievoorwaarden.' : 'Ja.',
    creditRequired,
    credit: creditRequired ? source.attribution : 'Geen verplichte vermelding.',
  };
}
