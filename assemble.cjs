// Необязательная сборка единого HTML для разработчиков.
// Для игры с диска достаточно открыть index.html.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {build}=require('./pack.cjs');

const expected='683a26e5db3da686a7c7e38bc82814114a639f0d28596e64209e927771b338c9';
const folders=['assets','bank','finale','practice'];
const local=name=>path.join(__dirname,name);
function verify(folder) {
  const hash=createHash('sha256');
  const files=fs.readdirSync(folder).filter(name=>name!=='.DS_Store' && name!=='Thumbs.db').sort();
  for(const name of files) {
    const file=path.join(folder,name);
    if(!fs.lstatSync(file).isFile()) throw Error('Неожиданный объект в assets — '+name);
    hash.update('assets/'+name+'\0');
    hash.update(createHash('sha256').update(fs.readFileSync(file)).digest());
  }
  if(hash.digest('hex')!==expected) throw Error('Проверьте версию ElkiQuiz-Media. Существующие материалы сохранены.');
}

function prepare() {
  const present=folders.filter(name=>fs.existsSync(local(name)));
  if(present.length===folders.length) return verify(local('assets'));
  if(present.length) throw Error('В проекте уже есть часть материалов. Проверьте папки '+folders.join(', ')+'. Существующие файлы сохранены.');
  const roots=process.argv[2]?[path.resolve(process.argv[2])]:
    ['ElkiQuiz-Media','ElkiQuiz-Media-main'].flatMap(name=>[local(name),local('../'+name)]);
  const source=roots.find(root=>folders.every(name=>fs.existsSync(path.join(root,name))));
  if(!source) throw Error('Положите папку ElkiQuiz-Media-main рядом с игрой или укажите её путь после node assemble.cjs.');
  verify(path.join(source,'assets'));
  const temp=fs.mkdtempSync(local('.assemble-'));
  try {
    for(const name of folders) fs.cpSync(path.join(source,name),path.join(temp,name),{
      recursive:true,mode:fs.constants.COPYFILE_FICLONE,
      filter:file=>{
        const stat=fs.lstatSync(file);
        if(!stat.isDirectory() && !stat.isFile()) throw Error('Неожиданный объект — '+file);
        return true;
      }
    });
    verify(path.join(temp,'assets'));
    for(const name of folders) fs.renameSync(path.join(temp,name),local(name));
  } finally { fs.rmSync(temp,{recursive:true,force:true}) }
}
try {
  prepare();
  build({progress:console.log});
  console.log('Готово. Откройте '+local('Ёлки-квиз.html'));
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
