// node pack.cjs — автономная копия, открывающаяся напрямую с диска.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=require('node:worker_threads').workerData?.quizSource ?? __dirname;
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const output=path.join(root,'Ёлки-квиз.html');
const buildInfo=path.join(root,'.quiz-build.json');
const scripts=['questions.js','game.js','audience.js','phones.js','app.js'];

// Сравниваем содержимое, чтобы заметить и замену файлов с сохранённой датой.
function inputsIn(folder,pattern) {
  return fs.readdirSync(path.join(root,folder)).sort()
    .filter(name=>pattern.test(name)).map(name=>folder+'/'+name);
}
function fingerprint(files) {
  const hash=createHash('sha256');
  for(const file of files) {
    hash.update(file+'\0');
    hash.update(createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest());
  }
  return hash.digest('hex');
}
function readJSON(file) {
  try { return JSON.parse(read(file)) }
  catch(error) { throw Error(file+' — '+error.message) }
}
function validateBank() {
  const seen=new Set();
  const pictureTasks=new Set();
  const pictureHashes=new Map();
  const mediaFiles=new Set();
  const names=new Set();
  const normalized=text=>text.normalize('NFC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]/gu,'');
  const picture=/^quiz-[\w-]+\.(jpg|svg|png)$/;
  const formats={picture,after:picture,audio:/^quiz-[\w-]+\.(mp3|ogg)$/,video:/^quiz-[\w-]+\.webm$/};
  function validateQuestion(question,file,used) {
    if(question.used!==used) throw Error('Проверьте поле used в '+file+' — '+question.q);
    if(!['q','a','fact'].every(key=>typeof question[key]==='string' && question[key].trim()))
      throw Error('Пустой вопрос, ответ или пояснение в '+file);
    if(question.aliases!==undefined && (!Array.isArray(question.aliases) ||
        question.aliases.some(a=>typeof a!=='string' || !normalized(a)))) throw Error('Проверьте варианты ответа в '+file);
    if(question.source!==undefined && (typeof question.source!=='string' || !/^https:\/\//.test(question.source)))
      throw Error('Проверьте ссылку на источник в '+file);
    for(const field of Object.keys(formats)){
      const asset=question[field];
      if(asset && (!formats[field].test(asset) || !fs.existsSync(path.join(root,'assets',asset))))
        throw Error('Проверьте файл '+asset+' в '+file);
      if(asset) mediaFiles.add(asset);
    }
    const symbols=question.q.match(/[+−→\p{Extended_Pictographic}]/gu);
    const key=normalized(question.q)+'|'+[question.picture,question.audio,question.tile,question.cropSide,question.zoom,symbols].join('|');
    if(!key || seen.has(key)) throw Error('Пустой или повторный вопрос в '+file+' — '+question.q);
    seen.add(key);
    if(question.picture) {
      const {picture,source,tile,cropSide,a}=question;
      if(!pictureHashes.has(picture)) {
        const bytes=fs.readFileSync(path.join(root,'assets',picture));
        pictureHashes.set(picture,createHash('sha256').update(bytes).digest('hex'));
      }
      const meme=file==='bank/22.json';
      const answer=meme?'':normalized(a.replace(/\s*\([^()]*\)$/u,''));
      const task=[file.split('/').pop(),tile,cropSide,answer].join('|');
      const keys=[pictureHashes.get(picture),source].filter(Boolean).map(id=>task+'|'+id);
      if(keys.some(id=>pictureTasks.has(id)))
        throw Error('Повтор задания по картинке в '+file+' — '+picture+' '+cropSide+' — '+a);
      for(const id of keys) pictureTasks.add(id);
    }
  }
  function validateMasks(topic) {
    const rows=[...topic.packs.flat(),...topic.finale];
    const questions=new Set(), answers=new Set(), tiles=new Set(), photos=new Set(), sources=new Set();
    if(topic.finale.length!==20) throw Error('В финале «Маскировки ИИ» должно быть 20 карточек');
    for(const item of rows) {
      if(!item.picture || !Number.isInteger(item.tile) || item.tile<0 || item.tile>=12 ||
          !item.after || item.after===item.picture || (!item.source && item.a!=='Скворечник'))
        throw Error('Неполная карточка «Маскировка ИИ» — '+item.a);
      const question=normalized(item.q);
      const tile=item.picture+'|'+item.tile;
      const photo=createHash('sha256').update(fs.readFileSync(path.join(root,'assets',item.after))).digest('hex');
      const names=new Set([item.a,...(item.aliases||[])].map(normalized));
      if(questions.has(question) || tiles.has(tile) || photos.has(photo) ||
         (item.source && sources.has(item.source)) || [...names].some(name=>answers.has(name)))
        throw Error('Повтор в «Маскировке ИИ» — '+item.a);
      questions.add(question);
      tiles.add(tile);
      photos.add(photo);
      if(item.source) sources.add(item.source);
      for(const name of names) answers.add(name);
    }
  }
  function loadTopic(folder,index,packCount) {
    const file=folder+'/'+String(index).padStart(2,'0')+'.json';
    const data=readJSON(file);
    const {topic,packs,reserve=[]}=data;
    if(!Array.isArray(reserve) || (folder!=='bank' && reserve.length)) throw Error('Проверьте резерв в '+file);
    for(const item of reserve) validateQuestion(item,file,false);
    if(!topic?.trim() || names.has(topic) || !packs.length || (packCount!==undefined && packs.length!==packCount)) throw Error('Проверьте тему и число наборов в '+file);
    names.add(topic);
    const answers=new Set();
    for(const [i,pack] of packs.entries()){
      if(data.variants) answers.clear();
      if(pack.length!==6) throw Error('Ожидалось шесть вопросов в '+topic+' №'+(i+1));
      if(topic==='Кино' && !pack.some(item=>item.quote || item.picture || item.video))
        throw Error('Добавьте реплику, кадр или видео в '+topic+' №'+(i+1));
      if(topic==='Музыка' && !pack.some(item=>item.audio || item.emoji || item.picture))
        throw Error('Добавьте запись, ребус или картинку в '+topic+' №'+(i+1));
      for (const question of pack){
        validateQuestion(question,file,true);
        if(folder==='bank'){
          const answer=normalized(question.a);
          if(answers.has(answer)) throw Error('Повтор ответа в '+file+' — '+question.a);
          answers.add(answer);
        }
      }
    }
    return data;
  }
  const bank=[loadTopic('bank',0)];
  for(let i=1;i<15;i++) bank.push(loadTopic('bank',i,bank[0].packs.length));
  for(let i=15;i<=17;i++){
    const village=loadTopic('bank',i,10);
    if(village.firstPack!==62 || village.firstPack-1+village.packs.length>bank[0].packs.length) throw Error('Проверьте диапазон спецтемы');
    bank.push(village);
  }
  for(let i=18;i<=28;i++) bank.push(loadTopic('bank',i,bank[0].packs.length));
  const practice=Array.from({length:6},(_,i)=>loadTopic('practice',i,2));
  const guide=['# Большой новогодний финал','На каждый вопрос отводится 60 секунд. Ответ и пояснение приведены под вопросом.'];
  guide.push(bank.map(({topic},i)=>'['+topic+'](#topic-'+i+')').join(' · '));
  for(const [i,row] of bank.entries()){
    const file='finale/'+String(i).padStart(2,'0')+'.json';
    const {topic,questions}=readJSON(file);
    if(topic!==row.topic || !Array.isArray(questions) || questions.length<20) throw Error('Проверьте тему и число вопросов в '+file);
    guide.push('<a id="topic-'+i+'"></a>\n\n## '+topic);
    for(const [j,item] of questions.entries()){
      validateQuestion(item,file,true);
      const media=item.picture || item.audio;
      const attachment=media?'\n\n[Материал к вопросу](assets/'+media+')'+(item.tile!==undefined?' · ряд '+(Math.floor(item.tile/4)+1)+', столбец '+(item.tile%4+1):''):'';
      guide.push('**'+(j+1)+'. '+item.q+'**'+attachment+'\n\n**Ответ** — '+item.a+'\n\n'+item.fact);
    }
    row.finale=questions;
  }
  validateMasks(bank.find(row=>row.topic==='Маскировка ИИ'));
  const source='// Собрано из bank/, finale/ и practice/ командой node pack.cjs\n'
    +'window.QUESTIONS = '+JSON.stringify(bank,null,2)+';\n'
    +'window.PRACTICE = '+JSON.stringify(practice,null,2)+';\n';
  return {source,guide:guide.join('\n\n')+'\n',mediaFiles,count:seen.size};
}

function uri(file) {
  const type=file.endsWith('.jpg')?'image/jpeg':file.endsWith('.png')?'image/png':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.mp3')?'audio/mpeg':file.endsWith('.ogg')?'audio/ogg':file.endsWith('.webm')?'video/webm':file.endsWith('.woff2')?'font/woff2':'image/webp';
  return 'data:'+type+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64');
}
function prepareAssets(mediaFiles) {
  const music=[];
  for(const file of fs.readdirSync(path.join(root,'assets')).sort()) {
    if(/^(topic|player|gift|trophy|practice)-\d+\.webp$/.test(file)) mediaFiles.add(file);
    if(/^music-\d+\.mp3$/.test(file)) music.push('assets/'+file);
  }
  const images=[...mediaFiles].sort().map(file=>'assets/'+file);
  for(const [,file] of (read('style.css')+read('index.html')).matchAll(/url\((assets\/[^)]+)\)/g)) fs.accessSync(path.join(root,file));
  return {images,music};
}

function standalone(source,assets,Transformer) {
  function imageUri(file) {
    if(!Transformer || !file.endsWith('.png')) return uri(file);
    const png=fs.readFileSync(path.join(root,file));
    const webp=new Transformer(png).webpSync(90);
    return 'data:image/webp;base64,'+webp.toString('base64');
  }
  const images=Object.fromEntries(assets.images.map(file=>[file,imageUri(file)]));
  const music=assets.music.map(uri);
  const embedCSS=text=>text.replace(/url\((assets\/[^)]+)\)/g,(_,file)=>'url('+uri(file)+')');
  const code=[source,...scripts.slice(1).map(read)].join('\n');
  return embedCSS(read('index.html').replace(/  <!-- folder-start -->[\s\S]*?<!-- folder-end -->\n/,''))
    .replace(' media="not all"','').replace('data-src=', 'src=').replace('data-href=', 'href=')
    .replace(/"((?:assets\/).*?\.webp)"/g,(_,file)=>'"'+(images[file]||uri(file))+'"')
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+embedCSS(read('style.css'))+'</style>')
    .replace('</body>',()=>'<script>window.QUIZ_ASSETS='+JSON.stringify(images)+';\nwindow.QUIZ_MUSIC='+JSON.stringify(music)+';\n'+code.replace(/<\/script/gi,'<\\/script')+'</script>\n<!--\n'+read('assets/Rubik-OFL.txt')+'\n-->\n</body>');
}

function replaceFile(file,contents) {
  const temp=file+'.'+process.pid+'.tmp';
  try {
    fs.writeFileSync(temp,contents);
    fs.renameSync(temp,file);
  } finally { fs.rmSync(temp,{force:true}) }
}

function build({web=true,ifChanged=true,progress=()=>{}}={}) {
  const {version}=readJSON('package.json');
  const index=read('index.html');
  const stamped=index.replace(/<meta name="application-version" content="[^"]*">/,
    '<meta name="application-version" content="'+version+'">');
  if(stamped!==index) replaceFile(path.join(root,'index.html'),stamped);
  let saved={};
  try { saved=readJSON('.quiz-build.json') || {} } catch {}
  const bank=fingerprint(['pack.cjs',...['bank','finale','practice'].flatMap(dir=>inputsIn(dir,/\.json$/))]);
  const resources=fingerprint(inputsIn('assets',/\.(jpg|png|svg|webp|mp3|ogg|webm|woff2|txt)$/i));
  const questions=path.join(root,'questions.js');
  const guide=path.join(root,'FINAL.md');
  const updateBank=!ifChanged || bank!==saved.bank || !fs.existsSync(questions) ||
    saved.questions!==fingerprint(['questions.js']);
  const updateAssets=!ifChanged || resources!==saved.resources;
  let Transformer;
  if(web) {
    try { Transformer=require('@napi-rs/image').Transformer }
    catch { progress('Модуль WebP недоступен. Проверьте установку Node.js и выполните npm ci.') }
  }
  const inputs=web && bank+resources+fingerprint(interfaceFiles);
  const pack=web && (!ifChanged || inputs!==saved.inputs || !fs.existsSync(output) ||
    saved.size!==fs.statSync(output).size || !fs.existsSync(guide) || (Transformer && !saved.webp));
  if(!updateBank && !updateAssets && !pack) return false;
  if(updateBank) progress('Готовим новые вопросы…');
  if(updateAssets && !updateBank) progress('Обновляем иллюстрации…');
  const result=validateBank();
  if(updateAssets && updateBank) progress('Обновляем иллюстрации…');
  const assets=prepareAssets(result.mediaFiles);
  if(pack) {
    progress(Transformer?'Сжимаем PNG в WebP…':'Встраиваем исходные PNG…');
    replaceFile(output,standalone(result.source,assets,Transformer));
    replaceFile(guide,result.guide);
    Object.assign(saved,{inputs,size:fs.statSync(output).size,webp:!!Transformer});
  }
  if(updateBank) replaceFile(questions,result.source);
  replaceFile(buildInfo,JSON.stringify({...saved,bank,resources,questions:fingerprint(['questions.js'])}));
  return result.count;
}

const interfaceFiles=['index.html','style.css',...scripts.slice(1)];
module.exports={build,interfaceFiles,fingerprint,validateBank,prepareAssets,inputsIn};
if(require.main===module) {
  const count=build({web:!process.argv.includes('--desktop'),ifChanged:process.argv.includes('--if-changed'),progress:console.log});
  console.log(count?'Готово. Уникальных вопросов — '+count:'Вопросы и материалы игры актуальны.');
}
