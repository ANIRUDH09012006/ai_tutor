import { describe,it,expect } from 'vitest';
import { validateQuestion,validateMark,markScore } from '../../assessment.mjs';
import { weakTopics,recordAssessment,practiceStats } from '../../dist/learn-assessment.mjs';
describe('assessment',()=>{
 it('validates real source quotations',()=>{const q={question:'Why?',criteria:['a','b','c'],quote:'source'};expect(validateQuestion(q,'actual source')).toBe(true);expect(validateQuestion(q,'other')).toBe(false);});
 it('scores bounded criteria',()=>{const m={criteria:[{points:2,feedback:'yes'},{points:1,feedback:'part'},{points:0,feedback:'no'}],right:'yes',missing:'no'};expect(validateMark(m)).toBe(true);expect(markScore(m)).toBe(50);m.criteria[0].points=9;expect(validateMark(m)).toBe(false);});
 it('updates weak topics and mastery using actual attempts',()=>{const t={title:'Example',sourceMaterialId:'a',sourcePage:1},b={plan:{topics:[t]}};recordAssessment(b,t,{id:'1',score:50},'q','a');expect(weakTopics(b,[t]).length).toBe(1);expect(practiceStats(b).done).toBe(1);for(let i=2;i<=4;i++)recordAssessment(b,t,{id:String(i),score:100},'q','a');expect(weakTopics(b,[t]).length).toBe(0);expect(practiceStats(b).mastery).toBe(1);});
});