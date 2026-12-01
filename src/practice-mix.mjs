export const PRACTICE_MIX_DEFAULTS = Object.freeze({volume:100,pan:0,muted:false,lowDb:0,midDb:0,highDb:0});
export const PRACTICE_EQ_FREQUENCIES = Object.freeze([70,180,320,600,1000,3000,6000,12000,14000,16000]);
export const PRACTICE_EQ_RANGE = Object.freeze({min:-12,max:12});

const limits = Object.freeze({volume:[0,200],pan:[-100,100],lowDb:[-12,12],midDb:[-12,12],highDb:[-12,12],preampDb:[-12,12]});
const validDecibels=value=>Number.isFinite(value)&&value>=PRACTICE_EQ_RANGE.min&&value<=PRACTICE_EQ_RANGE.max;

export function validPracticeMix(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && Object.entries(value).every(([key,setting]) => {
    if(key==='muted')return typeof setting==='boolean';
    if(key==='eq')return Array.isArray(setting)&&setting.length===PRACTICE_EQ_FREQUENCIES.length&&Array.from(setting).every(validDecibels);
    if(!Object.hasOwn(limits,key))return false;
    const [min,max]=limits[key];
    return Number.isFinite(setting) && setting>=min && setting<=max;
  });
}

export function practiceMix(value) {
  return {...PRACTICE_MIX_DEFAULTS,...value};
}

/** Solo changes monitoring for the current session without changing saved mute states. */
export function monitoredPracticeMix(value, partId, soloParts) {
  const settings=practiceMix(value);
  return soloParts.size ? {...settings,muted:settings.muted||!soloParts.has(partId)} : settings;
}
