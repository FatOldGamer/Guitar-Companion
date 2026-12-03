export const OPENING_METER_MEASURES = 8;

const epsilon = 1e-7;

export function uncertainOpeningMeter(partOpenings, [numerator, denominator]) {
  // An explicit MusicXML time declaration is stronger evidence than the durations.
  if (partOpenings.some((opening) => opening.some((bar) => bar.declaredTime))) return [];
  const expected = (numerator * 4) / denominator;
  return partOpenings.map((opening) => {
    const observed = opening.filter((bar) => !bar.implicit && bar.hasNotes);
    if (observed.length < 4 || observed.some((bar) => bar.used > expected + epsilon)) return undefined;
    const short = observed.filter((bar) => bar.used < expected - epsilon).length;
    if (short < observed.length * 0.75) return undefined;
    return {
      index: opening[0].index,
      reason:
        `De herkenner gaf aan het begin geen maatsoort. De meeste herkende openingsmaten vullen de voorlopige ${numerator}/${denominator} niet. Vergelijk maatsoort en ritme met de PDF.`,
    };
  });
}
