const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {version}=require('./package.json');
const root=path.join(__dirname,'release',version);
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
assert.equal(manifest.version,version);
const digest=file=>{
  const hash=createHash('sha256');
  const fd=fs.openSync(file,'r');
  const bytes=Buffer.allocUnsafe(1024*1024);
  try {
    let n;
    while((n=fs.readSync(fd,bytes))>0) hash.update(bytes.subarray(0,n));
    return hash.digest('hex');
  } finally { fs.closeSync(fd) }
};
const files=[manifest.standalone,...fs.readdirSync(path.join(root,'desktop'))
  .filter(name=>name.startsWith('elki-quiz-'+version+'-') && /\.(dmg|zip|exe|blockmap)$/.test(name))
  .map(name=>'desktop/'+name)];
const checksums=files.sort().map(file=>digest(path.join(root,file))+'  '+file);
assert.ok(checksums.includes(manifest.sha256+'  '+manifest.standalone));
assert.equal(digest('Ёлки-квиз.html'),manifest.sha256);
for(const ext of ['dmg','zip','exe']) assert.ok(files.some(f=>f.endsWith('.'+ext)),'Нет файла '+ext);
const assets=fs.readdirSync('assets').map(f=>'assets/'+f);
for(const file of ['index.html','game.js','phones.js','app.js','audience.js','style.css','questions.js','release-info.json',...assets]) {
  assert.equal(digest(path.join(root,'site',file)),digest(file),file);
}
fs.writeFileSync(path.join(root,'SHA256SUMS'),checksums.join('\n')+'\n');
console.log('Проверены файлы сайта и автономный HTML. Записаны контрольные суммы для',files.length,'файлов.');
