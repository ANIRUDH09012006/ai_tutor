import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMath,splitInline} from '../../tutor-render.mjs';
test('bearing life equation renders as subscript, fraction and power',()=>{
 const ast=parseMath(String.raw`L_{10}=\left(\frac{C}{P}\right)^{10/3}`);
 const all=JSON.stringify(ast);
 for(const tag of ['msub','mfrac','msup'])assert.ok(all.includes(tag));
 assert.ok(all.includes('"value":"10"'));
 assert.ok(all.includes('"value":"3"'));
});
test('inline bold, code and math are distinguished',()=>{
 const parts=splitInline(String.raw`**Load**: \(P=5\) and \[\frac{C}{P}\]`);
 assert.equal(parts[0].type,'bold');
 assert.equal(parts.filter(p=>p.type==='math').length,2);
 assert.equal(parts.filter(p=>p.type==='math')[1].display,true);
});
test('unsupported commands are not silently changed',()=>{
 assert.throws(()=>parseMath(String.raw`\unknown{x}`));
});
