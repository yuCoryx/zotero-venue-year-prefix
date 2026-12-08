const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=path.join(__dirname,'../addon'),prefs=new Map(),items=new Map(),timers=new Map(),saves=[],errors=[],requests=[];
let observer,nextTimer=0,beforeResponse=()=>{},section,registered=0,unregistered=0;
const locale={registerSources(){},removeSources(){}};
const main={ZoteroPane:{getSelectedItems:()=>[]},document:{l10n:{removeResourceIds(){}},getElementById:()=>null},L10nRegistry:{getInstance:()=>locale},L10nFileSource:class{}};
const resultWork={title:'Published Paper',publication_year:2022,primary_location:{version:'publishedVersion',source:{type:'conference',display_name:'ICLR'}},authorships:[{author:{display_name:'Edward Hu'}}]};
const boot={Services:{scriptloader:{loadSubScript(file,target){vm.runInNewContext(fs.readFileSync(path.join(dir,file),'utf8'),target);}}},
 setTimeout(fn,delay){timers.set(++nextTimer,{fn,delay});return nextTimer;},clearTimeout:id=>timers.delete(id),
 Zotero:{Prefs:{get:k=>prefs.get(k),set:(k,v)=>prefs.set(k,v)},getMainWindow:()=>main,getMainWindows:()=>[main],debug(){},logError:e=>errors.push(e),
  ItemPaneManager:{registerSection(s){section=s;registered++;return s.paneID;},unregisterSection(){unregistered++;}},
  Notifier:{registerObserver:o=>{observer=o;return 1;},unregisterObserver(){observer=null;}},Libraries:{userLibraryID:1},Items:{getAsync:async id=>items.get(id)},
  Date:{sqlToDate:d=>d},ItemTypes:{getName:t=>t===1?'preprint':'conferencePaper'},DB:{executeTransaction:fn=>fn()},
  HTTP:{request:async(method,url,options)=>{requests.push({url,options});await beforeResponse();return {status:200,response:url.includes('works?')?{results:[resultWork]}:resultWork};}}
 }};
vm.createContext(boot);vm.runInContext(fs.readFileSync(path.join(dir,'bootstrap.js'),'utf8'),boot);
function make(id,{title='Published Paper',past=false,library=1,type=1,regular=true,doi='10.48550/arXiv.2106.09685'}={}){
 const item={id,key:'KEY'+id,libraryID:library,itemTypeID:type,dateAdded:new Date(Date.now()+(past?-86400000:1000)),fields:{title,DOI:doi,conferenceName:type===2?'ICML 2026':'',date:'2021'},isRegularItem:()=>regular,getField(n){return this.fields[n]||'';},getCreatorsJSON:()=>[{creatorType:'author',firstName:'Edward',lastName:'Hu'}],setField(n,v){this.fields[n]=v;},async save(){return this.saveTx();},async saveTx(){saves.push(id);observer?.notify('modify','item',[id]);}};items.set(id,item);return item;
}
async function drain(){for(let i=0;i<30;i++){const e=timers.entries().next().value;if(!e)break;timers.delete(e[0]);await e[1].fn();await new Promise(r=>setImmediate(r));}assert.equal(timers.size,0);}
class Element {
 constructor(tag){this.tag=tag;this.style={};this.childNodes=[];this.events={};this.attrs={};}
 append(...els){this.childNodes.push(...els);for(const e of els)e.parentNode=this;}
 replaceChildren(...els){this.childNodes=[];this.append(...els);}
 setAttribute(k,v){this.attrs[k]=v;}removeAttribute(k){delete this.attrs[k];}focus(){}
 addEventListener(n,fn){const old=this.events[n];this.events[n]=old?(...a)=>{old(...a);return fn(...a);}:fn;}
}
(async()=>{
 boot.startup({rootURI:''});assert.equal(registered,1);assert.equal(section.pluginID,'venue-year-prefix@local.zotero');
 const a=make(1),old=make(2,{past:true}),group=make(3,{library:2}),attachment=make(4,{regular:false});
 observer.notify('add','item',[1,1,2,3,4]);await drain();assert.equal(a.fields.title,'[ICLR 2022] Published Paper');assert.deepEqual(saves,[1]);assert.equal(requests.length,1);
 assert.equal(old.fields.title,'Published Paper');assert.equal(group.fields.title,'Published Paper');assert.equal(attachment.fields.title,'Published Paper');
 assert.ok(requests.every(r=>r.url.startsWith('https://api.openalex.org/')));assert.equal(requests[0].options.timeout,4000);
 console.log('PASS upstream automatic import gating, OpenAlex only, duplicate notifications and lifecycle registration');
 const count=requests.length;await boot.updateItem(old,true);assert.equal(old.fields.title,'[ICLR 2022] Published Paper');assert.equal(requests.length,count+1);
 const cached=make(5,{title:'[arXiv 2021] Published Paper'});await boot.updateItem(cached,true);cached.fields.title='[arXiv 2021] Published Paper';const before=requests.length;await boot.updateItem(cached);assert.equal(requests.length,before);cached.fields.title='[arXiv 2021] Published Paper';await boot.updateItem(cached,true);assert.equal(requests.length,before+1);
 console.log('PASS forced lookup for older papers and cache bypass');
 const edited=make(6);beforeResponse=async()=>{edited.fields.title='User edited title';};await boot.updateItem(edited,true);beforeResponse=()=>{};assert.equal(edited.fields.title,'User edited title');
 const manual=make(7);await boot.setManualLabel([manual],'arXiv 2021');const manualCount=requests.length;await boot.updateItem(manual,true);assert.equal(requests.length,manualCount);
 await boot.setManualLabel([manual],'NeurIPS 2026');assert.equal(manual.fields.title,'[NeurIPS 2026] Published Paper');
 console.log('PASS edits during HTTP and manual prefix protection');
 const disabled=make(8);boot.setAutoEnabled(false);const disabledCount=requests.length;await boot.updateItem(disabled);assert.equal(requests.length,disabledCount);assert.equal(disabled.fields.title,'[arXiv 2021] Published Paper');
 await boot.updateItem(disabled,true);assert.equal(disabled.fields.title,'[ICLR 2022] Published Paper');
 const offline=make(9);beforeResponse=()=>{throw new Error('offline');};assert.match(await boot.updateItem(offline,true),/暂时失败/);assert.equal(offline.fields.title,'[arXiv 2021] Published Paper');beforeResponse=()=>{};
 console.log('PASS automatic query switch, explicit lookup and offline fallback');
 const doc={defaultView:main,createElementNS:(_,tag)=>new Element(tag)},body=new Element('body');
 section.onRender({doc,body,item:manual,editable:true,tabType:'library'});
 const form=body.childNodes[0],venue=form.childNodes[0].childNodes[1],year=form.childNodes[1].childNodes[1],status=form.childNodes[4];
 venue.value='Ne';venue.events.input();const list=venue.parentNode.childNodes[2];assert.equal(list.hidden,false);assert.match(list.childNodes[0].childNodes[0].textContent,/NeurIPS/);
 venue.events.keydown({key:'Enter',preventDefault(){}});assert.equal(venue.value,'NeurIPS');assert.equal(list.hidden,true);
 year.value='26';await form.events.submit({preventDefault(){}});assert.match(status.textContent,/四位/);
 year.value='2025';await form.events.submit({preventDefault(){}});assert.equal(manual.fields.title,'[NeurIPS 2025] Published Paper');
 venue.value='ICML';await form.events.submit({preventDefault(){}});assert.equal(manual.fields.title,'[ICML 2025] Published Paper');
 venue.value='Draft';section.onRender({doc,body,item:manual,editable:true});assert.equal(body.childNodes[0],form);
 section.onRender({doc,body,item:manual,editable:false});assert.equal(body.childNodes[0].childNodes[0].childNodes[1].disabled,true);
 const findings=make(10,{title:'[EMNLP 2026 Findings] Published Paper'});section.onRender({doc,body,item:findings,editable:true});assert.equal(body.childNodes[0].childNodes[0].childNodes[1].value,'EMNLP Findings');assert.equal(body.childNodes[0].childNodes[1].childNodes[1].value,'2026');
 console.log('PASS sidebar split fields, Findings prefill, CCF keyboard completion, saves and draft/read-only state');
 const current=make(11,{past:true}),stale=make(12,{past:true});main.ZoteroPane.getSelectedItems=()=>[stale];
 section.onRender({doc,body,item:current,editable:true,tabType:'reader'});const controls=body.childNodes[1];controls.childNodes[1].events.click();assert.equal(controls.childNodes[1].disabled,true);await drain();
 assert.equal(current.fields.title,'[ICLR 2022] Published Paper');assert.equal(stale.fields.title,'Published Paper');assert.match(controls.childNodes[2].textContent,/1\/1/);
 section.onDestroy({body});console.log('PASS reader targets current paper, manual query, inline progress and section cleanup');
 let removed=0;const menuWin={ZoteroPane:{},document:{getElementById:()=>({remove(){removed++;}}),createXULElement(){throw new Error('No Tools menu permitted');}}};boot.onMainWindowLoad({window:menuWin});assert.equal(removed,4);boot.onMainWindowUnload({window:menuWin});
 const noID=make(14,{doi:'',past:true,type:2});noID.fields.conferenceName='';
 const noIDCount=requests.length;await boot.updateItem(noID,true);assert.equal(requests.length,noIDCount+1);assert.match(requests.at(-1).url,/works\?/);assert.equal(noID.fields.title,'[ICLR 2022] Published Paper');
 const noAuthors=make(15,{doi:'',type:2});noAuthors.fields.conferenceName='';noAuthors.getCreatorsJSON=()=>[];assert.match(await boot.updateItem(noAuthors,true),/缺少.*作者/);assert.equal(noAuthors.fields.title,'Published Paper');
 const changedDuringTitle=make(16,{doi:'',type:2});changedDuringTitle.fields.conferenceName='';beforeResponse=()=>{changedDuringTitle.fields.title='Edited during title lookup';};await boot.updateItem(changedDuringTitle,true);beforeResponse=()=>{};assert.equal(changedDuringTitle.fields.title,'Edited during title lookup');
 const automaticNoID=make(17,{doi:'',type:2});automaticNoID.fields.conferenceName='';const automaticCount=requests.length;await boot.updateItem(automaticNoID);assert.equal(requests.length,automaticCount);
 console.log('PASS explicit no-ID title lookup, author status, edits during title HTTP and original auto scope');
 const late=make(13);beforeResponse=()=>boot.shutdown();await boot.updateItem(late,true);assert.equal(late.fields.title,'Published Paper');assert.equal(observer,null);assert.equal(timers.size,0);assert.equal(unregistered,1);assert.deepEqual(errors,[]);
 console.log('PASS no Tools menu and no writes after shutdown');
 console.log('8 bootstrap integration groups passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
