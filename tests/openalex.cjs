const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const lib={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../addon/venue.js'),'utf8'),lib);
const input={id:'2106.09685',title:'LoRA: Low-Rank Adaptation of Large Language Models',firstAuthor:'Edward J. Hu'};
const work=(overrides={})=>({title:input.title,publication_year:2022,primary_location:{version:'publishedVersion',source:{type:'conference',display_name:'International Conference on Learning Representations'}},authorships:[{author:{display_name:'Edward J. Hu'}}],...overrides});
(async()=>{
 let paths=[];
 assert.equal(await lib.findPublishedTitle(input,async p=>{paths.push(p);return work();}),'[ICLR 2022] '+input.title);assert.equal(paths.length,1);assert.match(paths[0],/^works\/doi:10\.48550\/arxiv\.2106\.09685/);
 const search=async candidate=>lib.findPublishedTitle(input,async p=>p.startsWith('works?')?{results:candidate}:null);
 assert.equal(await search([work()]),'[ICLR 2022] '+input.title);
 assert.equal(await search([work({authorships:[{author:{display_name:'Different Author'}}]})]),'');
 assert.equal(await search([work({title:'Other paper'})]),'');
 assert.equal(await search([work({primary_location:{version:'submittedVersion',source:{type:'conference',display_name:'ICLR'}}})]),'');
 assert.equal(await search([work({primary_location:{version:'publishedVersion',source:{type:'journal',display_name:'Nature'}}})]),'');
 assert.equal(await search([work(),work({publication_year:2023})]),'');
 assert.equal(await search([work(),work()]),'[ICLR 2022] '+input.title);
 console.log('8 upstream OpenAlex matching cases passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
