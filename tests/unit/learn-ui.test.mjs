import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeLayout,normalizeMode,sourceUrl} from '../../dist/learn-ui.mjs';
test('safe defaults and independent resize limits',()=>{
 assert.deepEqual(normalizeLayout({}),{main:58,pdf:48});
 assert.deepEqual(normalizeLayout({main:99,pdf:0}),{main:75,pdf:25});
 assert.deepEqual(normalizeLayout({main:NaN,pdf:'70'}),{main:58,pdf:48});
});
test('learning mode aliases preserve the existing notebook setting',()=>{
 assert.equal(normalizeMode('quick'),'accelerated');
 assert.equal(normalizeMode('medium-paced'),'balanced');
 assert.equal(normalizeMode('beginner'),'beginner');
 assert.equal(normalizeMode('deep'),'deep');
});
test('source link follows exact page and rejects invalid ids',()=>{
 const v={type:'pdf',materialId:'12345678-1234-1234-1234-123456789abc',page:9};
 assert.ok(sourceUrl('notes',v).endsWith('#page=9&view=FitH'));
 assert.equal(sourceUrl('../notes',v),null);
});
