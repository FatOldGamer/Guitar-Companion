function freePats(repository, revision, licenseName, author = 'FreePats') {
  return {
    name: `FreePats · ${licenseName}`,
    author,
    repository: `freepats/${repository}`,
    revision,
    licensePath: 'LICENSE.txt',
    licenseFile: `recordings/FreePats-${repository}-CC0.txt`,
  };
}

const guitar = {
  family: 'Gitaar',
  category: 'chordophone',
  tail: 7,
  techniques: ['Normale snaaraanslag · twee dynamieklagen'],
  processing:
    '44.1 kHz mono Vorbis. The bridge-pickup sound is recorded from one Fender FSBS and processed by FreePats. The original clean, jazz or distortion chain stays specific to each bank. Both velocity layers and their SFZ key zones are retained, using the first take from each round-robin group.',
};

export const freePatsInstruments = [
  {
    source: freePats('electric-guitar-FSBS-clean', '192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91', 'FSBS elektrisch clean'),
    instrument: {
      ...guitar,
      id: 'electric-guitar-fsbs-clean',
      name: 'Elektrische gitaar · Fender FSBS clean',
      patch: 'EGuitarFSBS-clean bridge 20260807.sfz',
      program: 27,
      defaultFor: 27,
      patchProgram: 109,
      excitation:
        'Een snaaraanslag brengt de stalen snaren in trilling. Het brugelement vangt de snaartrilling op en een versterker bewaart de heldere, schone klank.',
      aliases: ['clean electric guitar', 'schone elektrische gitaar', 'bridge pickup'],
    },
  },
  {
    source: freePats('electric-guitar-FSBS-jazz', '9a5430a220725ee26f272f62de1381de8da982ed', 'FSBS elektrisch jazz'),
    instrument: {
      ...guitar,
      id: 'electric-guitar-fsbs-jazz',
      name: 'Elektrische gitaar · Fender FSBS jazz',
      patch: 'EGuitarFSBS-jazz bridge 20260807.sfz',
      program: 26,
      defaultFor: 26,
      patchProgram: 110,
      excitation:
        'De elektrisch versterkte snaartrilling komt uit het brugelement. De door FreePats vastgelegde jazzversterkerklank heeft een rondere aanzet en uitklank.',
      aliases: ['jazz electric guitar', 'jazzgitaar', 'elektrische jazzgitaar'],
    },
  },
  {
    source: freePats(
      'electric-guitar-FSBS-dist1',
      'bbae17f0ad16f5edd7ec22178d181f3e3f6696fa',
      'FSBS elektrisch distortion 1',
    ),
    instrument: {
      ...guitar,
      id: 'electric-guitar-fsbs-distortion-1',
      name: 'Elektrische gitaar · Fender FSBS distortion 1',
      patch: 'EGuitarFSBS-dist1 bridge 20220911.sfz',
      program: 30,
      patchProgram: 111,
      excitation:
        'Het brugelement vangt de trillende stalen snaar op. De eerste versterker- en effectketen van FreePats vervormt de golfvorm en verandert de boventonen.',
      aliases: ['distorted electric guitar', 'distortion 1', 'rockgitaar'],
    },
  },
  {
    source: freePats(
      'electric-guitar-FSBS-dist2',
      '21261b8bcb02d1cbf52dc02f1b1636df52d4a947',
      'FSBS elektrisch distortion 2',
    ),
    instrument: {
      ...guitar,
      id: 'electric-guitar-fsbs-distortion-2',
      name: 'Elektrische gitaar · Fender FSBS distortion 2',
      patch: 'EGuitarFSBS-dist2 bridge 20220911.sfz',
      program: 30,
      defaultFor: 30,
      patchProgram: 112,
      excitation:
        'De tweede versterker- en effectketen van FreePats verandert de elektrische golfvorm uit het brugelement. Zo blijven de andere vervorming en uitklank behouden.',
      aliases: ['distortion guitar', 'distortion 2', 'distortiongitaar'],
    },
  },
  {
    source: freePats('bagpipe', '496f2f6e82f226d650e270c0f0ad5febbebec249', 'Doedelzak in G', 'Gilles Sadowski'),
    instrument: {
      id: 'bagpipe-g',
      name: 'Doedelzak in G · Dubois–Geris',
      patch: 'Bagpipe 20260806.sfz',
      family: 'Houtblazers',
      category: 'aerophone',
      program: 109,
      defaultFor: 109,
      patchProgram: 113,
      sustain: true,
      tail: 10,
      onsetToleranceMs: 30,
      melodyRange: [64, 81],
      sampleGainDb: { 'drone_G2_1.flac': -11, 'drone_G3_3.flac': -3 },
      excitation:
        'De zak voert gelijkmatig lucht naar het dubbelriet van de melodiepijp. Twee apart opgenomen bourdonpijpen geven de lage doorlopende tonen.',
      aliases: ['bagpipe in G', 'doedelzak in G', 'Gilles Sadowski', 'bourdon'],
      techniques: ['Melodiepijp', 'Lage bourdon · G2', 'Hoge bourdon · G3'],
      processing:
        '44.1 kHz mono Vorbis. The chanter and both drones keep their separate recorded zones, original SFZ tuning and authored sustain loops where available. The source SFZ balances the low drone at −11 dB and the high drone at −3 dB after normalization. Non-playing MIDI positions outside the original SFZ map are left silent.',
    },
  },
];
