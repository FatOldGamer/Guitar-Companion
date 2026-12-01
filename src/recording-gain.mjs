import gainsDb from './recording-gain.json' with {type:'json'};

const gains = new Map(Object.entries(gainsDb).map(([id,level])=>[id,10 ** (level / 20)]));

export function recordingGain(bank) {
  return gains.get(bank?.id)??1;
}
