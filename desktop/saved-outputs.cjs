'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

/** File paths stay in the main process. Only completed saves get a handle. */
function createSavedOutputs(shell, filesystem = fs) {
  const files = new Map();

  function remember(filename) {
    if (typeof filename !== 'string' || !path.isAbsolute(filename)) throw new Error('Kies een volledig bestandspad.');
    const destination = path.normalize(filename);
    const fileId = randomUUID();
    files.set(fileId,destination);
    return {fileId,name:path.basename(destination),location:path.dirname(destination)};
  }

  async function reveal(request) {
    const { fileId,action } = request ?? {};
    if (typeof fileId !== 'string' || !files.has(fileId) || !['open','folder'].includes(action)) {
      throw new Error('Kies een bestand dat tijdens deze sessie is opgeslagen.');
    }
    const filename = files.get(fileId);
    let details;
    try { details = await filesystem.stat(filename); }
    catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw new Error('Het opgeslagen bestand is verplaatst of verwijderd. Sla het opnieuw op.');
      throw new Error('Het opgeslagen bestand kan niet worden geopend. Controleer of je toegang hebt tot de map.');
    }
    if (!details.isFile()) throw new Error('Het opgeslagen bestand is vervangen. Sla het opnieuw op.');
    if (action === 'folder') shell.showItemInFolder(filename);
    else {
      const error = await shell.openPath(filename);
      if (error) throw new Error('Het bestand kon niet met een programma worden geopend. Open de map om het zelf te kiezen.');
    }
    return {opened:true,action};
  }

  return {remember,reveal};
}

module.exports = {createSavedOutputs};
