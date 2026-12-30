// Обработчик только для локального окна ведущего. Телефонам доступен /play.
const fs=require('node:fs');
const path=require('node:path');
const types={
  '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml',
  '.mp3':'audio/mpeg','.ogg':'audio/ogg','.webm':'video/webm','.woff2':'font/woff2'
};
const scripts=new Set(['/game.js','/app.js','/audience.js','/phones.js','/style.css']);

module.exports=function folderServer(code=__dirname) {
  const roots=[code];
  for(const name of ['ElkiQuiz-Media-main','ElkiQuiz-Media'])
    roots.push(path.join(code,name),path.resolve(code,'..',name));
  const media=roots.find(dir=>['questions.js','assets/logo.webp'].every(file=>fs.existsSync(path.join(dir,file))));
  if(!media) throw Error('Распакуйте ElkiQuiz-Media-main рядом с ElkiQuiz-main и заново запустите сервер.');
  return (req,res)=>{
    const url=req.url;
    const type=types[path.extname(url)];
    let base;
    if(scripts.has(url)) base=code;
    else if(url==='/questions.js' || (/^\/assets\/[\w-]+\.(webp|jpg|png|svg|mp3|ogg|webm|woff2)$/.test(url))) base=media;
    else return false;
    const file=path.join(base,url);
    if(!fs.existsSync(file)) return false;
    const {size}=fs.statSync(file);
    const headers={'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':size};
    // Safari запрашивает аудио и видео по частям.
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    let start=0, end=size-1;
    if(range) {
      start=Number(range[1]);
      if(range[2]) end=Math.min(Number(range[2]),end);
      if(start>end) {
        res.writeHead(416,{'Content-Range':'bytes */'+size});
        res.end();
        return true;
      }
      headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
      headers['Content-Length']=end-start+1;
    }
    res.writeHead(range?206:200,headers);
    const stream=fs.createReadStream(file,{start,end});
    stream.on('error',()=>res.destroy());
    res.on('close',()=>stream.destroy());
    stream.pipe(res);
    return true;
  };
};
