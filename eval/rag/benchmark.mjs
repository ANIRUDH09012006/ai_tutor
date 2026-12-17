import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { buildPassages, retrieveDetailed } from '../../retrieval.mjs';
import { answerMetrics, latencyMetrics, retrievalMetrics } from './metrics.mjs';

function parseArgs(args) {
  const options={mode:'lexical',limit:8};
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(!arg.startsWith('--'))throw new Error(`Unexpected argument ${arg}`);
    const key=arg.slice(2);
    if(key==='help'){options.help=true;continue;}
    if(i+1>=args.length||args[i+1].startsWith('--'))throw new Error(`Missing value for --${key}`);
    options[key]=args[++i];
  }
  if(!['lexical','hybrid','both'].includes(options.mode))throw new Error('Use --mode lexical, hybrid, or both.');
  options.limit=Number(options.limit);
  if(!Number.isInteger(options.limit)||options.limit<1||options.limit>20)throw new Error('--limit must be an integer from 1 to 20.');
  return options;
}

function lines(text) {
  return text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map((line,index)=>{
    try{return JSON.parse(line);}catch{throw new Error(`Invalid JSONL row ${index+1}.`);}
  });
}

function validate(materials,questions) {
  if(!Array.isArray(materials)||!materials.length)throw new Error('Corpus must be a non-empty array of materials.');
  if(!Array.isArray(questions)||!questions.length)throw new Error('Question file must contain at least one JSONL row.');
  const ids=new Set();
  for(const material of materials){
    if(!material.id||!Array.isArray(material.pages))throw new Error('Each material needs an id and pages array.');
    for(const page of material.pages)if(!Number.isInteger(Number(page.page))||typeof page.text!=='string')throw new Error('Each page needs an integer page and text.');
  }
  for(const question of questions){
    if(!question.id||ids.has(question.id)||typeof question.question!=='string'||!Array.isArray(question.expected))throw new Error('Each query needs a unique id, question, and expected array.');
    ids.add(question.id);
    for(const ref of question.expected)if(!ref.materialId||!Number.isInteger(Number(ref.page)))throw new Error(`Invalid expected source in ${question.id}.`);
  }
}

async function evaluateStrategy(strategy,passages,questions,options,credentials) {
  const rows=[];
  for(const query of questions){
    const start=performance.now();
    const detail=await retrieveDetailed(passages,{
      question:query.question,
      context:query.context||'',
      extraQueries:Array.isArray(query.extraQueries)?query.extraQueries:[],
      apiKey:strategy==='hybrid'?credentials.apiKey:undefined,
      embeddingModel:strategy==='hybrid'?credentials.model:'off',
      limit:options.limit,
    });
    rows.push({
      id:query.id,
      question:query.question,
      expected:query.expected,
      answerable:query.answerable,
      goldAnswer:query.goldAnswer,
      retrieved:detail.results.map(({id,materialId,page,label,text})=>({id,materialId,page,label,text})),
      latencyMs:performance.now()-start,
      mode:detail.mode,
      embeddingStatus:detail.embeddingStatus,
      fallbackReason:detail.fallbackReason,
    });
  }
  const successful=rows.every(row=>strategy!=='hybrid'||row.embeddingStatus==='used');
  return {
    requestedMode:strategy,
    complete:successful,
    retrieval:successful?retrievalMetrics(rows):null,
    latency:successful?latencyMetrics(rows.map(row=>row.latencyMs)):null,
    semanticFallbacks:strategy==='hybrid'?rows.filter(row=>row.embeddingStatus!=='used').map(row=>({id:row.id,status:row.embeddingStatus,reason:row.fallbackReason})):[],
    rows,
  };
}

const help=`Learn RAG benchmark\n\nUsage:\n  node eval/rag/benchmark.mjs --corpus path.json --questions path.jsonl [--mode lexical|hybrid|both] [--answers answers.jsonl] [--out results.json]\n\nLexical mode is offline. Hybrid mode requires GEMINI_API_KEY and GEMINI_EMBEDDING_MODEL and makes embedding API requests. No model calls run by default.`;

async function main() {
  const options=parseArgs(process.argv.slice(2));
  if(options.help){console.log(help);return;}
  if(!options.corpus||!options.questions)throw new Error('Provide --corpus and --questions.');
  const projectRoot=resolve(fileURLToPath(new URL('../..',import.meta.url)));
  try{loadEnvFile(resolve(projectRoot,'.env.local'));}catch(error){if(error.code!=='ENOENT')throw error;}
  const corpusPath=resolve(options.corpus),questionsPath=resolve(options.questions);
  const parsedCorpus=JSON.parse(await readFile(corpusPath,'utf8'));
  const materials=Array.isArray(parsedCorpus)?parsedCorpus:[parsedCorpus];
  const questions=lines(await readFile(questionsPath,'utf8'));
  validate(materials,questions);
  const modes=options.mode==='both'?['lexical','hybrid']:[options.mode];
  const needsHybrid=modes.includes('hybrid');
  const apiKey=process.env.GEMINI_API_KEY?.trim();
  const model=process.env.GEMINI_EMBEDDING_MODEL?.trim();
  if(needsHybrid&&(!apiKey||!model||model==='off'))throw new Error('Hybrid mode needs GEMINI_API_KEY and GEMINI_EMBEDDING_MODEL in the local environment. No credentials were printed.');
  const passages=buildPassages(materials);
  const strategies={};
  for(const mode of modes)strategies[mode]=await evaluateStrategy(mode,passages,questions,options,{apiKey,model});
  let answers=null;
  if(options.answers){
    const answerRows=lines(await readFile(resolve(options.answers),'utf8'));
    answers=answerMetrics(questions,answerRows,materials);
  }
  const output={
    schemaVersion:1,
    createdAt:new Date().toISOString(),
    protocol:{corpusPath,questionsPath,answerPath:options.answers?resolve(options.answers):null,passages:passages.length,questions:questions.length,limit:options.limit,mode:options.mode,answerEvaluation:'reference overlap and source-quote checks only; human faithfulness labels are optional'},
    strategies,
    answers,
  };
  const target=resolve(options.out||'learn-rag-results.json');
  await writeFile(target,JSON.stringify(output,null,2)+'\n');
  console.log(JSON.stringify({output:target,passages:passages.length,questions:questions.length,strategies:Object.fromEntries(Object.entries(strategies).map(([key,value])=>[key,{complete:value.complete,retrieval:value.retrieval,latency:value.latency,semanticFallbacks:value.semanticFallbacks.length}])),answers},null,2));
  if(needsHybrid&&strategies.hybrid&&!strategies.hybrid.complete)process.exitCode=2;
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
