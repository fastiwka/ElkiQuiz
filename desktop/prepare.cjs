const {parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs');
const path=require('node:path');
const {build,interfaceFiles,fingerprint}=require('../pack.cjs');
const root=path.dirname(__dirname);
const {backup}=workerData;
const progress=message=>parentPort.postMessage(message);
build({web:false,progress});
const {bank,resources}=JSON.parse(fs.readFileSync(path.join(root,'.quiz-build.json')));
const stamp=bank+resources+fingerprint(interfaceFiles);
const previous=backup+'.old';
if(!fs.existsSync(backup) && fs.existsSync(previous)) fs.renameSync(previous,backup);
if(!fs.existsSync(path.join(backup,'stamp')) || fs.readFileSync(path.join(backup,'stamp'),'utf8')!==stamp) {
  const temp=backup+'.new';
  fs.rmSync(temp,{recursive:true,force:true});
  fs.mkdirSync(temp,{recursive:true});
  for(const file of [...interfaceFiles,'questions.js','assets']) {
    fs.cpSync(path.join(root,file),path.join(temp,file),{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
  }
  fs.writeFileSync(path.join(temp,'stamp'),stamp);
  fs.rmSync(previous,{recursive:true,force:true});
  if(fs.existsSync(backup)) fs.renameSync(backup,previous);
  fs.renameSync(temp,backup);
  fs.rmSync(previous,{recursive:true,force:true});
}
