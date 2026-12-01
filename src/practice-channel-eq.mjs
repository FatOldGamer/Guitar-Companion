import { PRACTICE_EQ_FREQUENCIES } from './practice-mix.mjs';

// Biquad coefficients from the Audio EQ Cookbook, W3C Working Group Note.
function makeBiquad(type, hertz, decibels, rate, q=.8) {
  const amplitude = 10 ** (decibels / 40);
  const angle = 2 * Math.PI * (type === 'peak' ? hertz : Math.min(hertz, rate * .45)) / rate;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'mid' || type === 'peak') {
    const alpha = sine / (2 * q);
    b0 = 1 + alpha * amplitude;
    b1 = a1 = -2 * cosine;
    b2 = 1 - alpha * amplitude;
    a0 = 1 + alpha / amplitude;
    a2 = 1 - alpha / amplitude;
  } else {
    const sum = amplitude + 1, difference = amplitude - 1;
    const slope = Math.sqrt(2 * amplitude) * sine;
    if (type === 'low') {
      b0 = amplitude * (sum - difference * cosine + slope);
      b1 = 2 * amplitude * (difference - sum * cosine);
      b2 = amplitude * (sum - difference * cosine - slope);
      a0 = sum + difference * cosine + slope;
      a1 = -2 * (difference + sum * cosine);
      a2 = sum + difference * cosine - slope;
    } else {
      b0 = amplitude * (sum + difference * cosine + slope);
      b1 = -2 * amplitude * (difference + sum * cosine);
      b2 = amplitude * (sum + difference * cosine - slope);
      a0 = sum - difference * cosine + slope;
      a1 = 2 * (difference - sum * cosine);
      a2 = sum - difference * cosine - slope;
    }
  }
  return {b0:b0/a0,b1:b1/a0,b2:b2/a0,a1:a1/a0,a2:a2/a0,left:[0,0],right:[0,0]};
}

function bandDecibels(gain) {
  return Number.isFinite(gain) ? Math.max(-12, Math.min(12, gain)) : 0;
}

function legacyBiquads(bands, rate) {
  const filters = [];
  for (const [type, hertz] of [['low',220], ['mid',1000], ['high',3600]]) {
    const gain = bandDecibels(bands[`${type}Db`]);
    if (gain) filters.push(makeBiquad(type,hertz,gain,rate));
  }
  return filters;
}

function graphicBiquads(gains, frequencies, rate) {
  const responses = [];
  const warped = frequencies.map(hertz => hertz < rate / 2 ? Math.tan(Math.PI * hertz / rate) : Infinity);
  for (const [index, hertz] of frequencies.entries()) {
    const gain = bandDecibels(gains[index]);
    if (!gain || hertz >= rate / 2) continue;
    // Fit each band's width to its nearest neighbour on the prewarped axis.
    // The closely spaced treble bands therefore remain individually useful.
    const position = warped[index];
    const left = index ? Math.log(position / warped[index - 1]) : Infinity;
    const right = Math.log((warped[index + 1] ?? Infinity) / position);
    const width = .425 * Math.min(left, right, 2);
    const q = .5 / Math.sinh(width);
    responses.push(makeBiquad('peak',hertz,gain,rate,q));
  }
  return responses;
}

export function configurePracticeChannelEq(channel, bands, rate) {
  if (!channel) return;
  const {eq, frequencies, preampDb} = bands;
  const filters = Array.isArray(eq) && eq.length === frequencies?.length
    ? graphicBiquads(eq, frequencies, rate)
    : legacyBiquads(bands,rate);
  const preamp = 10 ** (bandDecibels(preampDb) / 20);
  channel.guitaristEq = filters.length || preamp !== 1 ? {filters,preamp} : undefined;
}

/** Starting handles for a part still using the three original EQ controls. */
export function legacyPracticeEqPoints(mix, rate=48000) {
  const filters = legacyBiquads(mix,rate);
  return PRACTICE_EQ_FREQUENCIES.map(hertz => {
    const angle = 2 * Math.PI * hertz / rate;
    const cos1 = Math.cos(angle), cos2 = Math.cos(2 * angle);
    const sin1 = Math.sin(angle), sin2 = Math.sin(2 * angle);
    const power = (x0, x1, x2) => (x0+x1*cos1+x2*cos2)**2 + (x1*sin1+x2*sin2)**2;
    let gain = 0;
    for (const {b0,b1,b2,a1,a2} of filters) gain += 10 * Math.log10(power(b0,b1,b2) / power(1,a1,a2));
    return bandDecibels(gain);
  });
}

function filterBlock(samples, filter, delay, length) {
  const {b0,b1,b2,a1,a2} = filter;
  let [first,second] = delay;
  for (let i=0;i<length;i++) {
    const input=samples[i], output=b0*input+first;
    first=b1*input-a1*output+second;
    second=b2*input-a2*output;
    samples[i]=output;
  }
  delay[0]=Math.abs(first)<1e-18?0:first;
  delay[1]=Math.abs(second)<1e-18?0:second;
}

export function applyPracticeChannelEq(channel, length) {
  const settings = channel.guitaristEq;
  if (!settings) return;
  const {outputLeft,outputRight} = channel;
  if (settings.preamp !== 1) for (let frame=0;frame<length;frame++) {
    outputLeft[frame] *= settings.preamp;
    outputRight[frame] *= settings.preamp;
  }
  for (const filter of settings.filters) {
    filterBlock(outputLeft,filter,filter.left,length);
    filterBlock(outputRight,filter,filter.right,length);
  }
}

export function limitPracticeInstrumentMix(output) {
  // The instrument bus is multiplied by .55 before adding the click bus.
  // Give strong chords and a 200% fader setting headroom without delaying notes.
  const knee=1.15, headroom=.34;
  for (const side of output) for (let frame=0;frame<side.length;frame++) {
    const sample=side[frame], magnitude=Math.abs(sample);
    if(magnitude>knee)side[frame]=Math.sign(sample)*(knee+headroom*Math.tanh((magnitude-knee)/headroom));
  }
}

export const practiceWorkletMixSource = [makeBiquad,bandDecibels,legacyBiquads,graphicBiquads,configurePracticeChannelEq,filterBlock,applyPracticeChannelEq,limitPracticeInstrumentMix];
