import assert from 'node:assert/strict';
import test from 'node:test';
import {commandMatches,ribbonCommand} from '../src/audit-c-workspace.mjs';

test('werkbalkzoekfunctie vindt Nederlandse synoniemen, accenten en kleine typefouten',()=>{
  assert(commandMatches('harmony-tool:modes','Modi afleiden en vergelijken','modus'));
  assert(commandMatches('composition-tool:meter','Maatsoort wijzigen','tijdsignatuur'));
  assert(commandMatches('composition-tool:crescendo','Geleidelijk sterker spelen','cresendo'));
  assert(!commandMatches('composition-tool:diminuendo','Geleidelijk zachter spelen','cresendo'));
  assert(commandMatches('composition-tool:copy','Maten kopiëren','maten kopieren'));
  assert(!commandMatches('composition-tool:meter','Maatsoort wijzigen','maatsoort sax'));
});

test('een onbeschikbare opdracht heeft een eigen focusbare status en blijft herkenbaar als wisopdracht',()=>{
  const command=ribbonCommand('composition-tool:delete-measures','<button type="button" disabled title="Maten verwijderen · Selecteer eerst een maat." aria-label="Maten verwijderen">×</button>');
  assert.match(command,/aria-disabled="true".*data-c-command/);
  assert.match(command,/data-c-reason="Selecteer eerst een maat\."/);
  assert.match(command,/data-c-destructive/);
  assert.match(command,/<span class="c-command-label">Maten verwijderen<\/span>/);
});
