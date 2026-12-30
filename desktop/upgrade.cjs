const fs=require('original-fs');
const path=require('node:path');
const {execFile}=require('node:child_process');
const run=require('node:util').promisify(execFile);

function newer(candidate,current) {
  const pattern=/^\d+\.\d+\.\d+$/;
  if(!pattern.test(candidate) || !pattern.test(current)) return false;
  const parts=current.split('.').map(Number);
  for(const [i,n] of candidate.split('.').map(Number).entries()) {
    if(n!==parts[i]) return n>parts[i];
  }
  return false;
}

module.exports=async function upgrade(app,host,source) {
  const root=source.path;
  if(!fs.existsSync(root)) return false;
  const dir=fs.lstatSync(root);
  if(!dir.isDirectory() || dir.ino!==source.ino || dir.uid!==process.getuid() || (dir.mode & 0o022)) return false;
  const manifest=path.join(root,'package.json');
  if(!fs.existsSync(manifest)) return false;
  const version=JSON.parse(fs.readFileSync(manifest,'utf8')).version;
  if(typeof version!=='string' || !newer(version,app.getVersion())) return false;
  const installed=path.resolve(process.resourcesPath,'../..');
  const bundle=path.join(root,'release',version,'desktop','mac-arm64','ElkiQuiz.app');
  const executable='Contents/MacOS/ElkiQuiz';
  const status=message=>host.webContents.executeJavaScript(
    'document.querySelector("[role=status]").textContent='+JSON.stringify(message));
  if(!fs.existsSync(path.join(bundle,'Contents/Resources/app.asar'))) {
    await status('Собираем версию '+version);
    const node=path.join(root,'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron');
    const options={cwd:root,env:{...process.env,ELECTRON_NO_ASAR:'1',ELECTRON_RUN_AS_NODE:'1',QUIZ_LOCAL_MAC:'1'}};
    await run(node,['pack.cjs','--desktop','--if-changed'],options);
    await run(node,['-e',`
      const {build,Platform,Arch}=require('electron-builder');
      build({
        targets:Platform.MAC.createTarget(['dir'],Arch.arm64),
        config:{...require('./electron-builder.cjs'),electronDist:'node_modules/electron/dist'},
        publish:'never'
      }).catch(error=>{console.error(error);process.exitCode=1});
    `],options);
  }
  await status('Устанавливаем версию '+version);
  const staging=fs.mkdtempSync(path.join(path.dirname(installed),'.elki-update-'));
  const next=path.join(staging,'ElkiQuiz.app');
  const backup=path.join(staging,'previous.app');
  try {
    await run('/usr/bin/ditto',[bundle,next]);
    const {stdout}=await run('/usr/libexec/PlistBuddy',['-c','Print :CFBundleShortVersionString',path.join(next,'Contents/Info.plist')]);
    if(stdout.trim()!==version) throw Error('Версия сборки отличается от версии проекта');
    fs.accessSync(path.join(next,executable),fs.constants.X_OK);
    for(const file of ['app.asar','local-update.cjs','pack.cjs']) {
      if(!fs.statSync(path.join(next,'Contents/Resources',file)).size) throw Error('Пустой файл '+file);
    }
    if(host.isDestroyed()) return false;
    fs.renameSync(installed,backup);
    try {
      fs.renameSync(next,installed);
      app.relaunch({execPath:path.join(installed,executable),args:['--user-data-dir='+app.getPath('userData')]});
    } catch(error) {
      if(fs.existsSync(installed)) fs.renameSync(installed,next);
      fs.renameSync(backup,installed);
      throw error;
    }
    app.exit(0);
    return true;
  } finally {
    if(!fs.existsSync(backup)) fs.rmSync(staging,{recursive:true,force:true});
  }
};
