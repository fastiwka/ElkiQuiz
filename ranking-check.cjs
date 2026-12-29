const assert=require('node:assert/strict');

// Проверяем пиксели готового PNG, не открывая системный диалог сохранения.
module.exports=async function checkRanking(page) {
  const result=await page.evaluate(async()=>{
    const button=document.querySelector('#save-ranking');
    let png;
    const click=HTMLAnchorElement.prototype.click;
    try {
      HTMLAnchorElement.prototype.click=function() {
        if(this.download.endsWith('.png')) png=fetch(this.href).then(r=>r.blob());
        else click.call(this);
      };
      button.click();
      while(button.disabled) await new Promise(resolve=>setTimeout(resolve,30));
    } finally { HTMLAnchorElement.prototype.click=click }
    if(!png) throw Error(button.textContent);
    const bitmap=await createImageBitmap(await png);
    const canvas=document.createElement('canvas');
    canvas.width=bitmap.width;
    canvas.height=bitmap.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    bitmap.close();
    const matches=async(file,x,y,w,h)=>{
      const img=new Image();
      img.src=file==='assets/logo.webp'?document.querySelector('h1 img').src:window.QUIZ_ASSETS?.[file] || file;
      await img.decode();
      const reference=document.createElement('canvas');
      reference.width=w;
      reference.height=h;
      const ref=reference.getContext('2d');
      ref.drawImage(img,0,0,w,h);
      const expected=ref.getImageData(0,0,w,h).data;
      const actual=ctx.getImageData(x,y,w,h).data;
      let opaque=0,same=0;
      for(let i=0;i<expected.length;i+=4) if(expected[i+3]>=240) {
        opaque++;
        if([0,1,2].every(c=>Math.abs(actual[i+c]-expected[i+c])<20)) same++;
      }
      return opaque>100 && same/opaque>0.95;
    };
    const first=[...Game.state.players].sort((a,b)=>b.score-a.score)[0];
    return {logo:await matches('assets/logo.webp',370,15,460,145),
      avatar:await matches('assets/player-'+first.avatar+'.webp',112,249,96,96)};
  });
  assert.deepEqual(result,{logo:true,avatar:true});
};
