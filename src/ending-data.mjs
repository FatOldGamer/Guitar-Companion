// Ending appearance is independent from the numbered playback branches.
export const validEndingText = value => typeof value === 'string' && value.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value);

export function validateEndingText(measure) {
  if(Object.hasOwn(measure,'endingText') && !validEndingText(measure.endingText))
    throw new Error('De tekst van een alternatief einde moet uit maximaal 120 gewone tekens bestaan.');
  return measure;
}

export const endingNumbers = measure => (Array.isArray(measure?.volta) ? measure.volta : [measure?.volta])
  .filter(number => Number.isInteger(number) && number > 0 && number <= 16).sort((a,b) => a-b);

export function endingKey(measure) {
  const numbers=endingNumbers(measure);
  if(numbers.length)return `number:${numbers.join(',')}`;
  return measure && Object.hasOwn(measure,'endingText') ? `text:${measure.endingText}` : null;
}

export const hasEnding = measure => endingKey(measure) !== null;

export function endingDisplay(measure) {
  if(measure && Object.hasOwn(measure,'endingText'))return measure.endingText;
  const numbers=endingNumbers(measure);
  return numbers.length ? `${numbers.join(', ')}.` : '';
}
