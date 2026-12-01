export const BEAM_TYPES=['begin','continue','end','forward hook','backward hook'];

/** [] explicitly means source-unbeamed; absence permits a metric fallback. */
export function validateBeamMetadata(beams){
  if(!Array.isArray(beams)||beams.length>8||beams.some(beam=>!beam||Array.isArray(beam)||
    !Number.isInteger(beam.number)||beam.number<1||beam.number>8||!BEAM_TYPES.includes(beam.type))||
    new Set(beams.map(beam=>beam.number)).size!==beams.length){
    throw new Error('De bron bevat een ongeldige balkgroepering voor een noot.');
  }
  return beams;
}
