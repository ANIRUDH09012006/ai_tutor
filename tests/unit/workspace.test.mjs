import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePace,paceProfile} from '../../tutor-intelligence.mjs';
import {canonicalPace,visualUrl} from '../../tutor-workspace.mjs';
import {belongsToReply} from '../../tutor-render.mjs';
test('all four modes and legacy aliases have distinct teaching policies',()=>{
 assert.equal(normalizePace('medium-paced'),'balanced');
 assert.equal(normalizePace('quick'),'accelerated');
 assert.equal(canonicalPace('beginner'),'beginner');
 assert.equal(new Set(['beginner','balanced','accelerated','deep'].map(x=>paceProfile(x).instruction)).size,4);
 assert.ok(paceProfile('deep').maxTokens>paceProfile('quick').maxTokens);
 assert.equal(paceProfile('quick').routineReview,false);
});
test('source URL targets exact page and rejects invalid path inputs',()=>{
 const visual={materialId:'12345678-1234-1234-1234-123456789abc',type:'pdf',page:7};
 assert.equal(visualUrl('notes',visual),'/api/notebooks/notes/visual/12345678-1234-1234-1234-123456789abc#page=7&view=FitH');
 assert.equal(visualUrl('../notes',visual),null);
 assert.equal(visualUrl('notes',{...visual,page:0}),null);
});
test('bold inside fragmented paragraphs can be matched against full reply',()=>{
 const replies=new Set(['## Bearing types\n\n**Load** determines service life.']);
 assert.equal(belongsToReply('**Load** determines service life.',replies),true);
 assert.equal(belongsToReply('**Unrelated**',replies),false);
});
