// В персональной сборке на Mac проверку выполняет упакованный код.
// Из проекта читаем только материалы игры и файлы для изолированного окна.
const {workerData,parentPort}=require('node:worker_threads');
const fs=require('node:fs');
const path=require('node:path');
const {Script}=require('node:vm');
const {quizSource,ino,cache,version}=workerData;
const dir=fs.lstatSync(quizSource);
if(!dir.isDirectory() || dir.ino!==ino || dir.uid!==process.getuid() || (dir.mode & 0o022))
  throw Error('Папка проекта была заменена или недоступна');
const {interfaceFiles,inputsIn,fingerprint,validateBank,prepareAssets}=require('./pack.cjs');
const files=[...interfaceFiles,'phone.html'];
const folders=['bank','finale','practice','assets'];
const regular=(file,directory=false)=>{
  const stat=fs.lstatSync(path.join(quizSource,file));
  if(!(directory?stat.isDirectory():stat.isFile()) || stat.uid!==dir.uid || (stat.mode & 0o022))
    throw Error('Не удалось проверить файл '+file);
};
for(const folder of folders) regular(folder,true);
const assets=inputsIn('assets',/\.(jpg|png|svg|webp|mp3|ogg|webm|woff2|txt)$/i);
const inputs=[...files,...assets,...folders.slice(0,3).flatMap(folder=>inputsIn(folder,/\.json$/))];
for(const file of inputs) regular(file);
const stamp=version+'-'+fingerprint(inputs);
const previous=cache+'.old';
if(!fs.existsSync(cache) && fs.existsSync(previous)) fs.renameSync(previous,cache);
if(!fs.existsSync(path.join(cache,'stamp')) || fs.readFileSync(path.join(cache,'stamp'),'utf8')!==stamp ||
   ![...files,'questions.js',...assets].every(file=>fs.existsSync(path.join(cache,file)))) {
  parentPort.postMessage('Идёт обновление');
  const {source,mediaFiles}=validateBank();
  prepareAssets(mediaFiles);
  const temp=cache+'.new';
  fs.rmSync(temp,{recursive:true,force:true});
  fs.mkdirSync(path.join(temp,'assets'),{recursive:true});
  for(const file of files) {
    let data=fs.readFileSync(path.join(quizSource,file),'utf8');
    if(file==='index.html') data=data.replace(/<meta name="application-version" content="[^"]*">/,
      '<meta name="application-version" content="'+version+'">');
    if(!data.trim()) throw Error('Пустой файл '+file);
    if(file.endsWith('.js')) new Script(data,{filename:file});
    fs.writeFileSync(path.join(temp,file),data);
  }
  fs.writeFileSync(path.join(temp,'questions.js'),source);
  for(const file of assets)
    fs.copyFileSync(path.join(quizSource,file),path.join(temp,file),fs.constants.COPYFILE_FICLONE);
  if(version+'-'+fingerprint(inputs)!==stamp) throw Error('Файлы изменились во время проверки');
  fs.writeFileSync(path.join(temp,'stamp'),stamp);
  fs.rmSync(previous,{recursive:true,force:true});
  if(fs.existsSync(cache)) fs.renameSync(cache,previous);
  try { fs.renameSync(temp,cache) }
  catch(error) {
    if(fs.existsSync(previous)) fs.renameSync(previous,cache);
    throw error;
  }
}
