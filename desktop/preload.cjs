'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');
const invoke = (channel, value) => ipcRenderer.invoke(`guitarist:${channel}`, value);

contextBridge.exposeInMainWorld('guitarist', {
  info: () => invoke('info'),
  toolRequest: request => invoke('tools',request),
  onToolEvent: listener => {const receive=(_event,value)=>listener(value);ipcRenderer.on('guitarist:tool-event',receive);return ()=>ipcRenderer.removeListener('guitarist:tool-event',receive);},
  onToolSnapshot: listener => {const receive=(_event,value)=>listener(value);ipcRenderer.on('guitarist:tool-snapshot',receive);return ()=>ipcRenderer.removeListener('guitarist:tool-snapshot',receive);},
  chooseFile: kind => invoke('choose-file', kind),
  readDroppedFile: file => invoke('read-dropped-file',webUtils.getPathForFile(file)),
  acceptOpenFile: fileId => invoke('accept-open-file',fileId),
  save: data => invoke('save', data),
  saveSeparateOutputs: data => invoke('save-separate-outputs',data),
  outputPreviewPdf: () => invoke('output-preview-pdf'),
  printPdf: info => invoke('print-pdf', info),
  revealSaved: data => invoke('reveal-saved', data),
  recentProjects: () => invoke('recent-projects'),
  openRecentProject: data => invoke('open-recent-project', data),
  removeRecentProject: data => invoke('remove-recent-project', data),
  request: data => invoke('request', data),
  cancelRequest: data => invoke('cancel-request', data),
  openMusicSearch: data => invoke('open-music-search', data),
  inspectPdf: data => invoke('inspect-pdf', data),
  cancelPdfLayout: () => invoke('cancel-pdf-layout'),
  recognize: data => invoke('recognize', data),
  transcribeAudio: data => invoke('transcribe-audio', data),
  onRecognitionProgress: listener => {
    if(typeof listener!=='function')throw new TypeError('Kies een geldige voortgangsontvanger.');
    const receive=(_event,progress)=>listener(progress);
    ipcRenderer.on('guitarist:recognition-progress',receive);
    return ()=>ipcRenderer.removeListener('guitarist:recognition-progress',receive);
  },
  cancelRecognition: () => invoke('cancel-recognition'),
  setDirty: value => invoke('set-dirty', value),
  onSaveBeforeClose: listener=>{const receive=()=>listener();ipcRenderer.on('guitarist:save-before-close',receive);return ()=>ipcRenderer.removeListener('guitarist:save-before-close',receive);},
  completeCloseSave: value=>invoke('complete-close-save',value),
});
