import assert from 'node:assert/strict';

const opcode = /([a-z][a-z0-9_]*)\s*=\s*([^\r\n]*?)(?=[ \t]+[a-z][a-z0-9_]*\s*=|[\r\n]|$)/gi;

export function readSfz(text) {
  const definitions = new Map();
  const body = text.replace(/^\uFEFF/, '').replace(/\/\/[^\r\n]*/g, '')
    .replace(/^\s*#define\s+\$(\w+)\s+([^\r\n]+)$/gm,(_,key,value)=>{definitions.set(key,value.trim());return '';})
    .replace(/\$(\w+)/g,(directive,key)=>definitions.get(key)??directive);
  const headers = [...body.matchAll(/<([a-z]+)>/gi)];
  let global = {}, master = {}, group = {}, control = {};
  const rows = [];
  for (const [index, header] of headers.entries()) {
    const [, name] = header;
    const source = body.slice(header.index + header[0].length, headers[index + 1]?.index);
    const settings = Object.fromEntries([...source.matchAll(opcode)].map(([, key, value]) => [key, value.trim()]));
    switch (name.toLowerCase()) {
      case 'control': control = {...control, ...settings}; break;
      case 'global': global = settings; master = {}; group = {}; break;
      case 'master': master = settings; group = {}; break;
      case 'group': group = settings; break;
      case 'region': rows.push({...control, ...global, ...master, ...group, ...settings}); break;
    }
  }
  return rows;
}

const midi = (value, fallback) => {
  if (value === undefined) return fallback;
  if (/^\d+$/.test(value)) return Number(value);
  const note = /^([A-G])([#b]?)(-?\d+)$/i.exec(value);
  if (!note) throw new Error(`Onbekende SFZ-toon: ${value}`);
  const [, letter, accidental, octave] = note;
  return 12 * (Number(octave) + 1) + 'C D EF G A B'.indexOf(letter.toUpperCase()) +
    (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
};

const rise = (value, lo, hi) => lo === hi ? Number(value >= hi) : Math.max(0, Math.min(1, (value - lo) / (hi - lo)));

function weight(row, value) {
  const fadeIn = row.xfin_lovel === undefined ? 1 : rise(value, Number(row.xfin_lovel), Number(row.xfin_hivel));
  const fadeOut = row.xfout_lovel === undefined ? 1 : 1 - rise(value, Number(row.xfout_lovel), Number(row.xfout_hivel));
  return fadeIn * fadeOut;
}

export function attackZones(text, {filter, mapKey = key => key, limitToRecordedRange = false, highestKey = 127}) {
  const ready = readSfz(text).filter(row => row.sample && (!row.trigger || row.trigger === 'attack') &&
    !Object.keys(row).some(key=>/^on_(?:lo|hi)cc\d+$/.test(key)) &&
    Number(row.locc64 ?? 0) === 0 && Number(row.seq_position ?? 1) === 1 && (!filter || filter(row.sample)));
  const entries = ready.map(row => {
    const root = midi(row.pitch_keycenter, midi(row.key, 60));
    const low = midi(row.lokey, midi(row.key, 0)), high = midi(row.hikey, midi(row.key, 127));
    const options = {offset:Number(row.offset ?? 0), fineTune:Number(row.tune ?? 0),
      release:Number(row.ampeg_release ?? .18), velocityCurve:Number(row.amp_veltrack ?? 100),
      loopStart:row.loop_start, loopEnd:row.loop_end};
    assert.ok([root, low, high].every(value => Number.isInteger(value) && value >= 0 && value <= 127) && low <= high,
      `Ongeldig SFZ-bereik ${low}–${high}, grondtoon ${root}: ${row.sample}`);
    return {row, root, low, high, minVelocity:Number(row.lovel ?? 1), maxVelocity:Number(row.hivel ?? 127), options};
  });
  const zones = [];
  const [firstKey,lastKey]=limitToRecordedRange?[Math.min(...entries.map(entry=>entry.root)),Math.max(...entries.map(entry=>entry.root))]:[0,127];
  for (let key = firstKey; key <= Math.min(lastKey,highestKey); key++) {
    const sources = entries.filter(({low,high})=>key>=low&&key<=high);
    if (!sources.length) continue;
    const keyZones = [];
    let zone;
    for (let velocity = 1; velocity <= 127; velocity++) {
      let match, best = -Infinity;
      for (const source of sources) {
        if (velocity < source.minVelocity || velocity > source.maxVelocity) continue;
        const priority = weight(source.row, velocity);
        if (priority > best || (priority === best && Math.abs(source.root-key) < Math.abs(match.root-key))) {
          match = source; best = priority;
        }
      }
      if (!match) continue;
      if (zone?.match !== match || zone.velocityMax + 1 !== velocity) {
        zone = {match, keyMin:key, keyMax:key, velocityMin:velocity, velocityMax:velocity};
        keyZones.push(zone);
      } else zone.velocityMax = velocity;
    }
    for (const candidate of keyZones) {
      const previous = zones.find(zone=>zone.match===candidate.match&&zone.keyMax===key-1&&
        zone.velocityMin===candidate.velocityMin&&zone.velocityMax===candidate.velocityMax);
      if (previous) previous.keyMax=key;
      else zones.push(candidate);
    }
  }
  return zones.map(({match,keyMin,keyMax,velocityMin,velocityMax})=>{
    const {row,root,options}=match;
    return {file:`${row.default_path ?? ''}${row.sample}`.replaceAll('\\','/'), root:mapKey(root),
      keyMin:mapKey(keyMin), keyMax:mapKey(keyMax), velocityMin, velocityMax, ...options};
  });
}
