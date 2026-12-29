// node assemble.cjs [папка ElkiQuiz-Media]
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {build}=require('./pack.cjs');

const expected='b40a838a6a673cb8ecf79f83275e3a61b173837c53cb1b051703add77a06e305';
const target=path.join(__dirname,'assets');
function verify(folder) {
  const hash=createHash('sha256');
  const files=fs.readdirSync(folder).filter(name=>name!=='.DS_Store' && name!=='Thumbs.db').sort();
  for(const name of files) {
    const file=path.join(folder,name);
    if(!fs.lstatSync(file).isFile()) throw Error('Неожиданный объект в assets — '+name);
    hash.update('assets/'+name+'\0');
    hash.update(createHash('sha256').update(fs.readFileSync(file)).digest());
  }
  if(hash.digest('hex')!==expected) throw Error('Папка '+folder+' не соответствует media-v1. Проверьте набор по ссылке в README. Существующие файлы сохранены.');
  return files;
}
function prepare() {
  if(fs.existsSync(target)) return verify(target);
  const roots=process.argv[2]?[path.resolve(process.argv[2])]:
    ['ElkiQuiz-Media','ElkiQuiz-Media-main','ElkiQuiz-Media-media-v1'].map(name=>path.resolve(__dirname,'..',name));
  const source=roots.map(root=>path.join(root,'assets')).find(folder=>fs.existsSync(folder));
  if(!source) throw Error('Не найдена папка с медиа. Запустите node assemble.cjs "путь к ElkiQuiz-Media" по инструкции в README.');
  const files=verify(source);
  const temp=fs.mkdtempSync(path.join(__dirname,'.assemble-'));
  try {
    for(const name of files) fs.copyFileSync(path.join(source,name),path.join(temp,name),fs.constants.COPYFILE_FICLONE);
    verify(temp);
    fs.renameSync(temp,target);
  } finally { fs.rmSync(temp,{recursive:true,force:true}) }
  return files;
}
try {
  console.log('Проверено файлов media-v1 — '+prepare().length);
  build({progress:console.log});
  console.log('Готово. Откройте '+path.join(__dirname,'Ёлки-квиз.html'));
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
