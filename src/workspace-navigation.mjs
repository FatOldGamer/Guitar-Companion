const task = (id, label, icon, ...groups) => Object.freeze({id, label, icon, groups:Object.freeze(groups)});
const area = (id, label, icon, ...tasks) => Object.freeze({id, label, icon, tasks:Object.freeze(tasks)});

// A task owns the related button groups. Only the task itself is collapsible.
export const WORKSPACE_AREAS=Object.freeze([
  area('files','Werkmap','file',
    task('open-music','Openen en zoeken','search','open','find'),
    task('create','Nieuw muziekstuk','note-add','start'),
    task('parts-sources','Partijen en bronnen','parts','parts','source'),
    task('save-work','Werk bewaren','save','save')),
  area('compose','Arrangement','edit',
    task('notes','Noten invoeren en selecteren','note-add','entry','note-edits','selection'),
    task('pitch','Toonhoogte en spelling','pitch-up','pitch','spelling','melody'),
    task('rhythm','Ritme, stemmen en bogen','duration','rhythm','voices','connections'),
    task('expression','Dynamiek en articulatie','dynamic','dynamics','articulation','ornaments'),
    task('technique','Speeltechniek en aanslag','guitar-technique','string-techniques','attack','harmonics','percussion'),
    task('form','Maten, sleutels en vorm','meter','measure-edits','measure','form','cards','tempo'),
    task('markings','Tekst en secties','text','markings','measure-details')),
  area('chords','Gitaar','chords',
    task('grips','Grepen en ligging','harmony-voicing','harmony-grips','instrument'),
    task('progressions','Akkoordvolgorde bewerken','harmony-voicelead','passage','harmony-connect'),
    task('theory','Akkoorden en toonladders','harmony-function','harmony-build','harmony-material','harmony-harmony'),
    task('compare','Klank vergelijken','harmony-compare','harmony-compare')),
  area('tempo','Afspelen','tempo',
    task('score-tempo','Tempo van het stuk','tempo','timing'),
    task('practice','Oefenen en meespelen','play','speed','beat','practice-panels')),
  area('layout','Blad','layout',
    task('page-layout','Pagina’s en regels','layout','sheet'),
    task('appearance','Bladstijl en afmetingen','text','style','annotations'),
    task('export','Blad exporteren','output','export')),
  area('view','Beeld','view',
    task('display','Notatie en structuur','score-preview','layers','workspace'),
    task('windows','Vensters en lint','window-restore','windows','window-states')),
]);

export const WORKSPACE_RIBBONS=Object.freeze(Object.fromEntries(WORKSPACE_AREAS.map(({id,label})=>[id,label])));

const byArea=new Map(WORKSPACE_AREAS.map(entry=>[entry.id,entry]));
export const workspaceTasks=id=>byArea.get(id)?.tasks??[];

// Storage and applicability stay in the command catalogue. These exceptions
// split catalogue families into the groups musicians use in the same step.
const compositionGroups={
  cards:'cards',
  'insert-note':'note-edits','delete-notes':'note-edits','duplicate-notes':'note-edits',
  'insert-measure':'measure-edits','duplicate-measures':'measure-edits','delete-measures':'measure-edits',
  'insert-measure-before':'measure-edits','clear-measure-content':'measure-edits',
  'select-notes':'selection','select-measures':'selection','select-all':'selection','clear-selection':'selection',
  'sharp-spelling':'spelling','flat-spelling':'spelling','cycle-spelling':'spelling',
  'interval-third':'melody','interval-fifth':'melody','mirror-pitches':'melody','reverse-pitches':'melody',
  retrograde:'rhythm',
  'section-letter':'markings','section-name':'markings','measure-text':'markings','note-text':'markings',break:'markings',
};

export function compositionButtonGroup(toolId,family){
  return compositionGroups[toolId]??family;
}
