import { buildOpenInstruments } from './build-versilian-library.mjs';

const source = {
  name: 'itsclipping · Ganjo',
  repository: 'sfzinstruments/ganjo',
  revision: 'ccff5cd5cd3b513873a48994c07724d9d3c39e1c',
  licensePath: 'LICENSE.md',
  licenseFile: 'recordings/Itsclipping-Ganjo-CC0.txt',
  author: 'itsclipping',
  recording: 'SX zessnarige gitaarbanjo',
};

const guitarBanjo = {
  id: 'guitar-banjo-sx', name: 'Gitaarbanjo · SX zessnarig', patch: 'ganjo.sfz',
  category: 'chordophone', family: 'Tokkelinstrumenten', program: 105, patchProgram: 114,
  excitation: 'Zes snaren brengen via de kam een gespannen banjovel in trilling. De tokkel geeft een korte, heldere aanslag en het vel versterkt de uitklank.',
  aliases: ['guitar banjo', 'guitjo', 'ganjo', 'six-string banjo', 'banjogitaar'],
  techniques: ['Losse getokkelde aanslagen'], tail: 4,
};

await buildOpenInstruments([guitarBanjo], source);
