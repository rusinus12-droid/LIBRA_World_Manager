const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname,'../extensions/libra_game_weaver.js'),'utf8');
const clear = Function(src.slice(src.indexOf('    const clearWhiteMatte ='),src.indexOf('    const backdropCache ='))+';return clearWhiteMatte')();
const w=200, h=240, pixels=new Uint8ClampedArray(w*h*4);
const paint=(x,y,...rgba)=>pixels.set(rgba,4*(y*w+x));
const alpha=(x,y)=>pixels[4*(y*w+x)+3];
for(let y=0;y<h;y++) for(let x=0;x<w;x++){
  const v=(x>>3 ^ y>>3)%3===0 ? 236 : 255;
  paint(x,y,v,v+3,v,255);
  if(x>=30 && x<=170 && y>=25) paint(x,y,35,30,30,255);
  if(y>40 && y<95 && x>=38 && x<38+y-40) paint(x,y,254,254,254,255);
  if((x-100)**2+(y-150)**2<25**2) paint(x,y,255,255,255,255);
  if((x-145)**2+(y-60)**2<20**2) paint(x,y,243,243,243,255);
}
paint(29,140,222,222,222,255);
assert.ok(clear(pixels,w,h));
for(let y=0;y<h;y++) for(let x=0;x<w;x++){
  if(x===29 && y===140) assert.ok(alpha(x,y)>0 && alpha(x,y)<255);
  else {
    const gap=y>40 && y<95 && x>=38 && x<38+y-40;
    assert.equal(alpha(x,y),gap || x<30 || x>170 || y<25 ? 0 : 255, x+','+y);
  }
}
for(const rgba of [[255,255,255,255],[255,255,255,0],[210,240,255,255]]){
  for(let p=0;p<w*h;p++) pixels.set(rgba,p*4);
  const before=pixels.slice();
  assert.equal(clear(pixels,w,h),false);
  assert.deepEqual(pixels,before);
}
console.log('White matte pixel checks passed');
