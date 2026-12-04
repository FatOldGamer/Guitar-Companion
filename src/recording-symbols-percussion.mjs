// A shared playing surface makes the keyboard percussion family recognizable.
// The frame, depth of the pipes and playing tools identify the different instruments.
const shortBars = '<path d="M4 9v5m3-5v5m3-5v5m3-5v5m3-5v5m3-5v5m3-5v4m3-4v4m3-4v4M5.5 4.5v2m3-2v2m6-2v2m3-2v2m3-2v2m6-2v2"/>';
const marimbaBars = '<path d="M3 8v8m3-8v8m3-8v8m3-8v7m3-7v7m3-7v7m3-7v6m3-6v6m3-6v6m3-6v5M4.5 3v2.5m3-2.5v2.5m6-2.5v2.5m3-2.5v2.5m3-2.5v2.5m6-2.5v2.5m3-2.5v2.5"/>';
const vibraphoneBars = '<path d="M3 12v4m3-4v4m3-4v4m3-4v4m3-4v4m3-4v4m3-4v4m3-4v4m3-4v4m3-4v4M4.5 7.5v2m3-2v2m6-2v2m3-2v2m3-2v2m6-2v2m3-2v2"/>';
const vibraphone = vibraphoneBars + '<path d="M2 17.5h28M3 18v10m26-10v10M3 27h26M9 18v6m3-6v5.5m3-5.5v5m3-5v4.5m3-4.5v4m3-4v3.5M16 27v2m-3 1 5-1M1.5 29h3m23 0h3"/>';

const mountedCymbal = '<path d="M3 12c5-.3 7.6-1 9.6-2.5 1.2-1.7 5.6-1.7 6.8 0C21.4 11 24 11.7 29 12c-2.4 2.7-23.6 2.7-26 0Zm13-4V6m0 8v12m0-4-5 6m5-6 5 6"/>';
const handCymbals = '<ellipse cx="9" cy="16" rx="5" ry="10" transform="rotate(-16 9 16)"/><ellipse cx="23" cy="16" rx="5" ry="10" transform="rotate(16 23 16)"/><path d="M7 13c-5-2-5 5 0 6m18-6c5-2 5 5 0 6M8 14q2 2 1 5m15-5q-2 2-1 5"/>';
const conga = '<ellipse cx="16" cy="6.5" rx="7.5" ry="3"/><path d="M8.5 6.5C7.8 14 9 24 12 28q4 2 8 0c3-4 4.2-14 3.5-21.5M11 10v5m10-5v5m-10 10q5 2 10 0"/>';
const mbira = '<path d="M5 4h22v24H5zM5 8h22M8 11h16M9 11v5m3-5v8m3-8v12m3-12v8m3-8v6m3-6v4M8 25h.1m3 0h.1m3 0h.1m3 0h.1m3 0h.1m3 0h.1"/>';

const instrumentSymbols = {
  aambeeld: '<path d="M2 12h25l-3.5 4-5.5 2v3l3.5 3.5h-15L10 21v-3L5.5 16zm8 12.5h8M23 4l5 4m-3 3 2-2m-5.5-2.5 2-2"/>',
  agogo: '<path d="M9 11V7a5 5 0 0 1 10 0v3M7 11h4l3 12H4l3-12zm11-1h4l5 17H15l3-17zM4 23q5-2 10 0m1 4q6-2 12 0"/>',
  balafoon: '<path d="M3 16 29 14M4 16v11m24-13v13M4 26l24-5M4 6v10m3-10v10m3-9v8m3-8v8m3-7v7m3-7v7m3-6v5m3-5v5m3-5v5"/><path d="M8 16v3a3.5 3.5 0 1 0 4.5 0v-3m2.5 0v2a2.7 2.7 0 1 0 3.5 0v-2m2.5-.5v1.5a2.2 2.2 0 1 0 3 0v-2"/>',
  bekken: mountedCymbal,
  bellenboom: '<path d="M8 28h16m-8 0V4m-2 0h4m-8 5h12l1.5 3h-15zm-2 6h16l1.5 3h-19zm-2 6h20l1.5 3h-23z"/>',
  'bongo-s': '<ellipse cx="8.5" cy="12" rx="5.5" ry="2.8"/><ellipse cx="22.5" cy="10.5" rx="6.5" ry="3.3"/><path d="M3 12l1 9q4.5 3 9 0l1-9m2-1.5 1.2 12q5.3 3 10.6 0l1.2-12M14 17h2.5M6 15v4m14-5v6m5-6v6"/>',
  buisklokken: '<path d="M3 29V4h26v25M1.5 29h4m21 0h4M7 4v3h3v19H7V7m6-3v3h3v16h-3V7m6-3v3h3v13h-3V7m6-3v3h2v10h-2V7"/>',
  cabasa: '<ellipse cx="16" cy="7" rx="9" ry="3"/><path d="M7 7v10q9 5 18 0V7M7 11q9 5 18 0M7 15q9 5 18 0m-12 4v8a3 3 0 0 0 6 0v-8M11 10v8m5-7v9m5-10v8"/>',
  cajon: '<path d="M5.5 7.5 12 3l14.5 2.5v21l-6.5 4-14.5-2.5zM5.5 7.5l14.5 2.5 6.5-4.5M20 10v20.5"/><circle cx="12.75" cy="18" r="3"/>',
  claves: '<rect x="4" y="6" width="4.5" height="23" rx="2.25" transform="rotate(-21 6.25 17.5)"/><rect x="21" y="4" width="4.5" height="23" rx="2.25" transform="rotate(30 23.25 15.5)"/>',
  conga,
  darbuka: '<ellipse cx="16" cy="6.5" rx="9.5" ry="3"/><path d="M6.5 6.5c0 7.5 2.5 10 6.5 12v3.5c0 2.5-2 4.5-4 6q7 3 14 0c-2-1.5-4-3.5-4-6v-3.5c4-2 6.5-4.5 6.5-12M11 14q5 2 10 0m-8 5h6"/>',
  drumstel: '<circle cx="16" cy="21.5" r="7"/><circle cx="18.5" cy="24" r="1.3"/><ellipse cx="12" cy="10" rx="4" ry="2"/><ellipse cx="21" cy="10" rx="4" ry="2"/><path d="M8 10v4.5l2 1M16 10v4m1-4v4m8-4v4.5l-2 1M3.5 7.5v18m-2-18 5-.5m-3 16-2 4m2-4 2 4m23-21v19m-2-19 5 .5m-3 17-2 4m2-4 2 4M9 24l-2 4m16-4 2 4"/>',
  flexatone: '<path d="M8 27l4-7m0 0L9 16 19 5l4 4-7 12zm3-1 6-7m-5-2 8 6m-2-4 5 2"/><circle cx="24" cy="16" r="1.8"/><circle cx="27.8" cy="14" r="1.5"/>',
  glasharp: '<path d="M4 8h7l-.7 6a2.8 2.8 0 0 1-5.6 0zM7.5 17v6m-3 0h6M13 5h7l-.6 7a2.9 2.9 0 0 1-5.8 0zm3.5 10v8m-3 0h6m2-13h6l-.6 5a2.4 2.4 0 0 1-4.8 0zm3 8v5m-3 0h6"/>',
  gong: '<circle cx="16" cy="17" r="9.5"/><circle cx="16" cy="17" r="3.2"/><path d="M3 29V4h26v25M12 4v4m8-4v4M1.5 29h4m21 0h4"/><path d="M11.5 12a6 6 0 0 1 6-1.5"/>',
  'grote-trom': '<ellipse cx="12" cy="14" rx="8.5" ry="10.5"/><path d="M12 3.5h7a8.5 10.5 0 0 1 0 21h-7m7-17 6 .5m-5 12 6-.5M3.5 15h-2v13h28v-13h-2M4 28v2m23-2v2"/>',
  guiro: '<path d="M4.5 25q-2-3 1.5-7l13-12c3-2.5 8-2.5 10-.2S29 12 26 15L13 27q-4 4-8.5-2zM8 17l6 6m-3-9 6 6m-3-9 6 6m-3-9 6 6M5 6l9 7"/>',
  handchimes: '<path d="M6 4v11m4-11v11m-2-9v9M6 15h4v13H6zM18 8v10m4-10v10m-2-8v8m-2 0h4v10h-4zM10 20l3-4m9 6 3-4"/><circle cx="13.5" cy="15.5" r="1.4"/><circle cx="25.5" cy="17.5" r="1.4"/>',
  handgeklap: '<path d="M11 28 8 23l-4-4a2 2 0 0 1 2.8-2.7l2 2-1.6-9a1.4 1.4 0 0 1 2.7-.5l1.5 6.1-.6-8a1.4 1.4 0 0 1 2.7-.2l.7 8.3 1.2-6.5a1.4 1.4 0 0 1 2.8.4l-.1 10 2.1-2.7a1.4 1.4 0 0 1 2.2 1.6l-4.2 6.8-1 4zm10-15 5-6m-2 9 5-2m-9-5 1-5"/>',
  'hi-hat': '<path d="M3 11c6-.2 9-3 13-3s7 2.8 13 3c-6 1.7-20 1.7-26 0Zm0 4c5 .2 8 2.3 13 2.3s8-2.1 13-2.3M16 8V4m0 13.5v9.5m0-4-5 6m5-6 5 6m-5-2h4l4 2"/>',
  kalimba: '<path d="M6 5h20v15a10 7 0 0 1-20 0zM8 9h16M9 9v5m3-5v7m4-7v10m4-10v7m3-7v5"/><circle cx="16" cy="23" r="1.6"/>',
  klokkenspel: '<path d="M2.5 22V10l5-4h22v13l-5 5h-22zM2.5 22h22l5-5M6.5 13v6m3-6v6m3-6v6m3-6v6m3-6v6m3-6v5m3-6v5M9 8.5v2m3-2v2m6-2v2m3-2v2m3-2v2"/><path d="m6 3 10 7"/><circle cx="5" cy="2.5" r="1.4"/>',
  koebel: '<path d="m10 7 7.5-2 5.5 3 5 14-8.5 5L4 22l6-15Zm0 0 9.5 3.5v16.5m0-16.5L23 8M4 22l9.5-4 14.5 4"/>',
  lijsttrom: '<ellipse cx="15" cy="16" rx="11" ry="11.5"/><path d="M15 4.5h2.5a11 11.5 0 0 1 0 23H15"/>',
  marimba: marimbaBars + '<path d="M2 17.5h28M3 18v11m26-11v11M3 27h26M6 18v6.5a1.5 1.5 0 0 0 3 0V18m1.5 0v5.5a1.25 1.25 0 0 0 2.5 0V18m1.5 0v4a1.25 1.25 0 0 0 2.5 0v-4m1.5 0v3a1.25 1.25 0 0 0 2.5 0v-3m1.5 0v2a1.25 1.25 0 0 0 2.5 0v-2"/><circle cx="3" cy="29" r="1.3"/><circle cx="29" cy="29" r="1.3"/>',
  mbira,
  oceaantrommel: '<ellipse cx="16" cy="13.5" rx="11.5" ry="7.5"/><path d="M4.5 14v4.5c0 4 5.2 7.5 11.5 7.5s11.5-3.5 11.5-7.5V14M7.5 13.5q2.2-3 4.3 0t4.3 0 4.3 0 4.3 0"/>',
  pauken: '<ellipse cx="16" cy="9" rx="11.5" ry="3.8"/><path d="M4.5 9v3.5c0 7 4 12 11.5 12s11.5-5 11.5-12V9M5 13.5q11 5 22 0M7 21l-2 8m20-8 2 8M16 24v3l4 1.5m-4-1.5h-4"/>',
  shaker: '<path d="M11 7c3-3 7-3 10 0 3.6 3.6 5 10 3 14.5-2.4 5.4-13.6 5.4-16 0C6 17 7.4 10.6 11 7zM3 10a12 12 0 0 0 0 11m26-11a12 12 0 0 1 0 11"/>',
  ratel: '<path d="M3 19V9h16v10zm1 0v4h9v-4m6-4h3m-7 4v6m6-17 1.5 3 3 .6-1.8 2.4 1 2.8-3-.3-2 2.4-.7-3.2m6.8-7 3-2m-2.8 7.8 3 .8"/>',
  sleebellen: '<path d="M6 22 22 6m-1 2 4 4M8 18l4 4m1-9 4 4m1-9 4 4"/><circle cx="9" cy="23" r="3"/><circle cx="14" cy="18" r="3"/><circle cx="19" cy="13" r="3"/><circle cx="24" cy="8" r="3"/>',
  snaredrum: '<ellipse cx="16" cy="10" rx="11.5" ry="4.5"/><path d="M4.5 10v10.5q11.5 8.5 23 0V10M4.5 18.5q11.5 8.5 23 0M9 14v6m7-5v7m7-8v6m4.5-5 2-1v4l-2 1"/>',
  spleettrommel: '<path d="M4 10 26 8l2 6v8L6 25l-2-6zm0 0 2 6 22-2M6 16v9m3-12 13-1.5m-8-.6v3m2-11 5.5 5"/>',
  steelpan: '<ellipse cx="16" cy="11.5" rx="12.5" ry="7.5"/><path d="M3.5 11.5V19c0 4 6 7.5 12.5 7.5s12.5-3.5 12.5-7.5v-7.5M10 7.5l3 2-1.5 3.5-4-.5m13.5-5-2.5 2 2 3.5 3.5-.5M13 16h6"/><ellipse cx="16" cy="11" rx="1.6" ry="1.2"/>',
  tamboerijn: '<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="8"/><path d="M4.5 14h3.5m-3.5 4h3.5m16-4h3.5m-3.5 4h3.5M14 4.5v3.5m4-3.5v3.5M14 24v3.5m4-3.5v3.5"/>',
  tom: '<ellipse cx="16" cy="7.5" rx="10" ry="4.2"/><path d="M6 7.5v14q10 7 20 0v-14M6 19q10 7 20 0M10 12v7m6-6v8m6-9v7M7 23l-1.5 6M25 23l1.5 6"/>',
  triangel: '<path d="M13 7l-2 3m-2.5 4-6 10A2 2 0 0 0 4 27h24a2 2 0 0 0 1.5-3L18 5q-2-3-4 0l-1 2m4 15 10-11M16 3V1.5"/>',
  vibrafoon: vibraphone,
  vibraslap: '<path d="M7 12c1-5 4-6.5 7-3l11 12M20 17l-2 6 5.5 4 5-6-5.5-4zM8 25l7-10"/><circle cx="6.4" cy="10.8" r="3.5"/>',
  vingerbekkens: '<ellipse cx="10" cy="19" rx="6" ry="3.5" transform="rotate(-22 10 19)"/><ellipse cx="22" cy="14" rx="6" ry="3.5" transform="rotate(-22 22 14)"/><path d="M8.8 16.3c-2-2.3.4-4.4 2.3-2.4m9.5-2.6c-2-2.3.4-4.4 2.3-2.4M8 18.4l4 1.2m8-6.1 4 1.2"/>',
  woodblock: '<path d="M4 13l7-6 17 3v11l-7 6-17-3zm0 0 17 3 7-6m-7 6v11M7 18.5l10 2"/>',
  xylofoon: shortBars + '<path d="M2.5 15.5 29.5 14.5M5 16l2 13m20-14-2 14M6 24h20M9 16v4.5h3V16m3-.5v4h3v-4m3 0v3h3v-3"/>',
  zweepplank: '<path d="M5 22 26 9l2 3-21 13zm0 0 20-3v3L7 25m-2 .2-3 2m25-10 2-1m-2 5 3 .5"/>',
};

const recordingSymbols = {
  'suspended-cymbal': '<path d="M1.5 29h8m-4.5-1.5V5h12.8v6.8M6.5 15.5c5-.3 7-1 8.5-2.8 1.2-1.3 4.5-1.3 5.6 0 1.5 1.8 3.7 2.5 8.4 2.8-1.4 3-21.5 3-22.5 0Z"/>',
  'clash-cymbals': handCymbals,
  quinto: '<ellipse cx="16" cy="7.5" rx="6" ry="2.6"/><path d="M10 7.5C9.6 14 10.5 23 13 27q3 1.5 6 0c2.5-4 3.4-13 3-19.5m-10 4v4m8-4v4m-8 9q4 1.5 8 0"/>',
  tumba: '<ellipse cx="16" cy="6" rx="9.5" ry="3.4"/><path d="M6.5 6C5.5 14 7.5 24 11.5 28q4.5 1.8 9 0c4-4 6-14 5-22M10 10v6m12-6v6m-11.5 9q5.5 2 11 0"/>',
  'kalimba-ke': '<path d="M6 5h20v15a10 7 0 0 1-20 0zM8 9h16M9 9v5m3-5v7m4-7v11m4-11v7m3-7v5"/><circle cx="16" cy="23" r="1.6"/>',
  'kalimba-tz': '<path d="M6 5h20v15a10 7 0 0 1-20 0zM8 9h16M9 9v8m3-8v5m4-5v10m4-10v5m3-5v8"/><circle cx="16" cy="23" r="1.6"/>',
  'mbira-mavembe': '<path d="M5 4h22v24H5zM5 8h22M8 11h16M9 11v8m3-8v5m3-5v12m3-12v5m3-5v8m3-8v6M8 25h.1m3 0h.1m3 0h.1m3 0h.1m3 0h.1m3 0h.1"/>',
  'nyunga-nyunga': '<path d="M5 4h22v24H5zM5 8h22M8 10h16M9 10v4m3-4v6m3-6v5m3-5v6m3-6v4m3-4v3M8 19h16m-15 0v3m3-3v5m3-5v7m3-7v5m3-5v3m3-3v2"/>',
  'rope-tension-snare': '<ellipse cx="16" cy="8" rx="11.5" ry="4.5"/><path d="M4.5 8v15q11.5 8.5 23 0V8M4.5 21q11.5 8.5 23 0M6 11l5 13 5-11 5 11 5-13"/>',
  'shaker-large': '<ellipse cx="14" cy="13" rx="9" ry="6.4" transform="rotate(32 14 13)"/><path d="M19 18.5l5 7c1.7 1.8 4 .3 3-1.6l-5-7.4m-13-7.7q5-.7 8 3"/>',
  'tom-high': '<ellipse cx="16" cy="8" rx="8.5" ry="3.4"/><path d="M7.5 8v10q8.5 6 17 0V8M7.5 16q8.5 6 17 0M11 11.5v4m10-4v4m-5 5.5v5m0-2-5 5m5-5 5 5"/>',
  'tom-low': '<ellipse cx="16" cy="7.5" rx="11" ry="4.5"/><path d="M5 7.5v15q11 7 22 0v-15M5 20q11 7 22 0M9 12v8m7-7v9m7-10v8M6 24l-1.5 5m21.5-5 1.5 5"/>',
  vibraphone: vibraphone + '<path d="m9 2.5 8 3"/><circle cx="8" cy="2" r="1.3"/>',
  'vibraphone-bowed': vibraphone + '<path d="M5 2.5Q14 .6 25.5 4L5 4.5z"/>',
};

/** Return the stroked contents of a 32 × 32 icon. */
export function percussionInstrumentSymbol(type, bank) {
  return (bank && Object.hasOwn(recordingSymbols, bank.id) ? recordingSymbols[bank.id] : undefined)
    ?? (Object.hasOwn(instrumentSymbols, type) ? instrumentSymbols[type] : undefined);
}

