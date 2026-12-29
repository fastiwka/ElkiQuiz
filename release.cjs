const fs=require('node:fs');
const path=require('node:path');
const {build}=require('./pack.cjs');
const {version}=require('./package.json');
const {createHash}=require('node:crypto');
build({progress:console.log});
const {questions,resources}=JSON.parse(fs.readFileSync('.quiz-build.json'));
const dir=path.join('release',version);
const site=path.join(dir,'site');
fs.mkdirSync(site,{recursive:true});
const info={version,bank:questions.slice(0,16),assets:resources.slice(0,16)};
fs.writeFileSync('release-info.json',JSON.stringify(info,null,2)+'\n');
for(const file of ['index.html','questions.js','app.js','game.js','phones.js','audience.js','style.css','assets','release-info.json']) {
  fs.cpSync(file,path.join(site,file),{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
}
const standalone='elki-quiz-'+version+'.html';
fs.copyFileSync('Ёлки-квиз.html',path.join(dir,standalone),fs.constants.COPYFILE_FICLONE);
const sha256=createHash('sha256').update(fs.readFileSync(path.join(dir,standalone))).digest('hex');
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({...info,standalone,sha256},null,2)+'\n');
console.log(dir,info);
