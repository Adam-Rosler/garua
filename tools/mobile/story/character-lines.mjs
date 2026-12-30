// Extract only the game's original bilingual performance cues. TypeScript's
// AST lets us read checked literals, without running the desktop engine.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseSync} from 'vite';
const root=new URL('../../../src/',import.meta.url);
const books=[
  ['origen','script','origen_maca'],['teo','script','origen_teo'],['jose','script','jose'],
  ['deuda','TEXT','deuda'],['blindado','SCRIPT','blindado']
];
const rows={};
for(const [folder,variable,prefix] of books){
  const file='game/live/'+folder+'/lines.ts';
  const src=parseSync(file,readFileSync(new URL(file,root),'utf-8'));assert(!src.errors.length);
  const names=new Map();
  const text=node=>{
    const value=node.type==='Literal'?node.value:names.get(node.name);
    assert(typeof value==='string'&&value.trim(),file+': expected text in '+node.name);
    return value;
  };
  for(const block of src.program.body){
    const statement=block.declaration??block;if(statement.type!=='VariableDeclaration')continue;
    for(const entry of statement.declarations){
      const name=entry.id.name;
      let init=entry.init;
      if(!init)continue;
      if(init.type==='Literal')names.set(name,init.value);
      if(name!==variable)continue;
      if(init.type==='TSSatisfiesExpression')init=init.expression;
      assert(init.type==='ObjectExpression');
      for(const prop of init.properties){
        const key=prop.key.name??prop.key.value;
        if(folder==='deuda'&&key.startsWith('calle_'))continue;
        const id=prefix+'_'+key;
        assert(/^[a-z0-9_]+$/.test(id)&&!rows[id],id);
        assert(prop.value.type==='ArrayExpression',key);
        rows[id]=prop.value.elements.map(row=>{
          assert(row.type==='ArrayExpression'&&row.elements.length===4,key);
          const [speaker,,es,en]=row.elements.map(text);
          return [speaker,es,en];
        });
      }
    }
  }
  const count=Object.keys(rows).filter(id=>id.startsWith(prefix+'_')).length;
  assert(count>9,folder);
  console.log(prefix,count);
}
const speakers=[...new Set(Object.values(rows).flat().map(c=>c[0]))].sort();
console.log('Cast',speakers.join(', '));
writeFileSync(new URL('mobile/story/lines.json',root),JSON.stringify(rows)+'\n');
