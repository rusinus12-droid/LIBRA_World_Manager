// Sync the field module into the canonical plugin and mirror that same file for local installs.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),plugin=path.join(root,'extensions/libra_game_weaver.js');
function fieldSource(){
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').trim().replace(/\r\n/g,'\n');
  const field=read('weaver-field.js');
  if(!field.includes('// <editor-module>'))throw Error('필드 편집기 연결 확인 필요');
  return field.replace('// <editor-module>',()=>read('weaver-editor.js'));
}
function build(){
  const src=fs.readFileSync(plugin,'utf8'),start=src.indexOf('// <rpg-field>'),end=src.indexOf('    const appRender =',start);
  if(start<0||end<0||start!==src.lastIndexOf('// <rpg-field>'))throw Error('필드 모듈 경계 확인 필요');
  // Match the field marker's line ending on both Windows and LF checkouts.
  const eol=src.startsWith('// <rpg-field>\r\n',start)?'\r\n':'\n';
  const field=fieldSource().replace(/\n/g,eol);
  const out=src.slice(0,start)+field+eol+src.slice(end);
  new vm.Script(out);
  return out;
}
module.exports=build;
module.exports.fieldSource=fieldSource;
if(require.main===module){
  const out=build();
  fs.writeFileSync(plugin,out);
  fs.mkdirSync(path.join(root,'dist'),{recursive:true});
  fs.writeFileSync(path.join(root,'dist','Game-Weaver-RPG.js'),out);
}
