(()=>{
if(typeof DATA==='undefined')return;
const $=id=>document.getElementById(id), perPage=20, pageTitle=document.title;
const levels={high:'High confidence',medium:'Probable link',low:'Tentative link'};
const count=(n,one,many)=>n.toLocaleString('en')+' '+(n===1?one:many);

// Names are indexed with and without German spellings, so Bärhold, Barhold and Baerhold all match.
const plain=s=>String(s??'').normalize('NFC').toLowerCase().replace(/ß/g,'ss').replace(/[‘’]/g,"'").normalize('NFKD').replace(/[̀-ͯ]/g,'');
const german=s=>plain(String(s??'').normalize('NFC').toLowerCase().replace(/[äöü]/g,c=>({'ä':'ae','ö':'oe','ü':'ue'}[c])));
const both=s=>plain(s)+'\n'+german(s)+'\n';

const UNLINKED='Citation without a link';
function siteOf(url){
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username?u.hostname.replace(/^www\./,''):''}catch{return ''}
}
function make(tag,attrs,...kids){
 const node=document.createElement(tag);
 for(const [k,v] of Object.entries(attrs||{}))if(v!==undefined)node.setAttribute(k,v);
 node.append(...kids.filter(k=>k!==undefined&&k!==null));return node;
}

// One person can hold several tree positions. One URL can carry several descriptions.
const people=new Map(),entries=new Map(),withheld=new Set(),sources=new Map();
for(const t of [...DATA.ancestors].sort((a,b)=>a.ahnentafel-b.ahnentafel)){
 if(t.status==='living'){withheld.add(t.id);continue}
 const key=t.personId||t.id;
 if(!people.has(key))people.set(key,{title:t.title,dates:t.dates||'',ids:[],sides:new Set(),name:'',places:'',cited:false});
 const p=people.get(key);
 p.ids.push(t.id);p.sides.add(t.ahnentafel.toString(2).slice(0,2)==='10'?'2':'3');
 p.name+=both([t.title,t.aliases,t.dates].join(' '));p.places+=both([...(t.locations||[]),t.places].join(' '));
 entries.set(t.id,{person:p,confidence:t.confidence,mapped:Boolean(t.locations?.length)});
 for(const c of t.citations||[]){
  const site=c.url===''?UNLINKED:siteOf(c.url),key=c.url||c.type+' '+c.label;if(!site)continue;
  if(!sources.has(key))sources.set(key,{url:c.url,site,notes:[]});
  const s=sources.get(key),type=c.type||'Reference',label=c.label||site;
  let n=s.notes.find(x=>x.type===type&&x.label===label);
  if(!n){n={type,label,people:new Set()};s.notes.push(n)}
  n.people.add(p);p.cited=true;
 }
}
const types=new Set(),sites=new Set();
for(const s of sources.values()){
 sites.add(s.site);
 for(const n of s.notes){
  types.add(n.type);n.head=both(n.label);
  n.text=both(n.type+' '+s.site)+n.head+[...n.people].map(p=>p.name+p.places).join('');
 }
}
for(const [id,values] of [['type',types],['site',sites]])
 for(const v of [...values].sort((a,b)=>a.localeCompare(b,'en')))$(id).add(new Option(v,v));

const cited=[...people.values()].filter(p=>p.cited);
$('totals').append(make('b',null,count(sources.size,'source','sources')),' from ',make('b',null,count(sites.size-sites.has(UNLINKED),'website','websites')),', linked to ',make('b',null,count(cited.length,'person','people')));

let state={},want=[],typing=false;
const asId=s=>'A-'+Number(s.replace(/\D/g,''));
function read(search){
 const v=new URLSearchParams(search),person=(v.get('person')||'').trim();
 const pick=id=>[...$(id).options].some(o=>o.value===v.get(id))?v.get(id):'';
 state={person:/^a[- ]?\d+$/i.test(person)?asId(person):person,q:(v.get('q')||'').slice(0,200),type:pick('type'),site:pick('site'),side:pick('side'),page:Math.max(1,parseInt(v.get('page'),10)||1)};
}
function address(change){
 const v=new URLSearchParams();
 for(const [k,x] of Object.entries({...state,...change})){
  const value=String(x).trim();if(value&&!(k==='page'&&value==='1'))v.set(k,value);
 }
 const query=v.toString();return 'library.html'+(query?'?'+query:'')+'#sources';
}
function commit(push){try{history[push?'pushState':'replaceState'](null,'',address())}catch{}}

function terms(q){
 q=q.trim();
 if(/^a[- ]?\d+$/i.test(q)||/^\d{1,3}$/.test(q))return [{id:asId(q)}];
 if(/^https?:/i.test(q))return [{url:q}];
 return q.split(/[\s,]+/).filter(Boolean).map(w=>/^a-?\d+$/i.test(w)?{id:asId(w)}:{forms:[plain(w),german(w)]});
}
function meets(w,text,list,url=''){
 if(w.id)return list.some(p=>p.ids.includes(w.id));
 return w.url?url.includes(w.url):w.forms.some(f=>text.includes(f));
}
const named=p=>want.length>0&&want.every(w=>meets(w,p.name,[p]));
function search(current){
 if(state.person&&!current)return [];
 const q=plain(state.q.trim()),out=[];
 for(const s of sources.values()){
  if(state.site&&s.site!==state.site)continue;
  const hit=s.notes.filter(n=>(!current||n.people.has(current))&&(!state.type||n.type===state.type)&&
   (!state.side||[...n.people].some(p=>p.sides.has(state.side)))&&want.every(w=>meets(w,n.text,[...n.people],s.url)));
  if(hit.length)out.push({s,hit,first:hit.some(n=>n.head.includes(q))});
 }
 return out.sort((a,b)=>Number(b.first)-Number(a.first));
}

const personLink=p=>make('a',{href:'library.html?person='+encodeURIComponent(p.ids[0])},p.title);
const treeLink=(p,id)=>make('a',{class:'id',href:'index.html#'+encodeURIComponent(id),'aria-label':id+', open '+p.title+' in the tree'},id);
const who=p=>make('span',null,personLink(p),...p.ids.flatMap(id=>[' ',treeLink(p,id)]));
const more=(label,...kids)=>make('details',null,make('summary',null,label),...kids);
function linked(list){
 const cut=list.length>8?6:list.length,box=part=>make('div',{class:'people'},...part.map(who));
 return cut<list.length?[box(list.slice(0,cut)),more(count(list.length-cut,'more person','more people'),box(list.slice(cut)))]:[box(list)];
}
function note(s,n,current){
 const lead=p=>Number(p===current||named(p));
 return make('div',{class:'note'},make('small',null,n.type),
  make('h3',null,!s.url?n.label:make('a',{href:s.url,target:'_blank',rel:'noopener'},n.label,make('span',{'aria-hidden':'true'},' ↗'),make('span',{class:'unseen'},' opens in a new tab'))),
  ...linked([...n.people].sort((a,b)=>lead(b)-lead(a))));
}
function card({s,hit},current){
 const show=n=>note(s,n,current),rest=s.notes.filter(n=>!hit.includes(n)),cut=hit.length>4?3:hit.length;
 const total=new Set(s.notes.flatMap(n=>[...n.people])).size;
 return make('li',{class:'source'},
  make('div',{class:'origin'},make('b',null,s.site),make('span',null,count(total,'person','people'))),
  make('div',null,...hit.slice(0,cut).map(show),
   cut<hit.length?more(count(hit.length-cut,'more description','more descriptions'),...hit.slice(cut).map(show)):null,
   rest.length?more(count(rest.length,'other description of this source','other descriptions of this source'),...rest.map(show)):null));
}
function showPerson(entry){
 const box=$('person'),id=state.person;
 box.hidden=!id;box.replaceChildren();if(!id)return;
 const all=make('a',{href:'library.html#sources'},'Show all sources');
 if(!entry){
  box.append(make('h3',null,withheld.has(id)?'Private entry':'Entry not found'),
   make('p',null,withheld.has(id)?'This public edition omits the details of this entry.':'The tree has no public entry with this ID. Search for a name to find the right one.'),
   make('div',{class:'actions'},all));
  return;
 }
 const p=entry.person,several=p.ids.length>1;
 box.append(make('small',null,'References for one person'),make('h3',null,p.title),
  make('p',null,[id,p.dates,levels[entry.confidence]].filter(Boolean).join(' · ')),
  make('div',{class:'actions'},
   ...p.ids.map(j=>make('a',{href:'index.html#'+encodeURIComponent(j)},several?'Open '+j+' in the tree':'Open in the tree')),
   entry.mapped?make('a',{href:'map.html?person='+encodeURIComponent(id)},'View on the map'):null,all));
}
function showNames(){
 const list=state.person?[]:cited.filter(named),box=$('names');
 box.hidden=!list.length;
 box.replaceChildren(make('span',null,'People'),...list.slice(0,8).map(personLink));
 if(list.length>8)box.append(make('span',null,count(list.length-8,'more name matches','more names match')+'. Add a first name or year to narrow the list.'));
}
function showPages(last){
 const now=state.page,box=$('pages');
 const to=(page,text,label)=>make('a',{href:address({page}),'data-page':page,'aria-label':label,'aria-current':page===now?'page':undefined},text);
 box.hidden=last<2;box.replaceChildren();if(last<2)return;
 if(now>1)box.append(to(now-1,'Previous','Previous page'));
 let before=0;
 for(const page of [...new Set([1,now-1,now,now+1,last])].filter(n=>n>0&&n<=last).sort((a,b)=>a-b)){
  if(page-before>1)box.append(make('span',{'aria-hidden':'true'},'…'));
  box.append(to(page,String(page),'Page '+page+' of '+last));before=page;
 }
 if(now<last)box.append(to(now+1,'Next','Next page'));
}
function render(){
 want=terms(state.q);
 const entry=entries.get(state.person),current=entry?.person,found=search(current),last=Math.max(1,Math.ceil(found.length/perPage));
 state.page=Math.min(state.page,last);
 const start=(state.page-1)*perPage,end=Math.min(start+perPage,found.length),total=count(found.length,'source','sources');
 if($('q').value!==state.q)$('q').value=state.q;
 for(const id of ['type','site','side'])$(id).value=state[id];
 const narrowed=Boolean(state.q.trim()||state.type||state.site||state.side);
 document.body.classList.toggle('filtered',Boolean(state.person||narrowed));
 document.title=(current?current.title+' · ':'')+pageTitle;
 showPerson(entry);showNames();
 $('status').textContent=found.length>perPage?'Showing '+(start+1).toLocaleString('en')+' to '+end.toLocaleString('en')+' of '+total:total;
 $('empty').hidden=found.length>0||Boolean(state.person&&!current);
 $('empty').textContent=current&&!narrowed?'No linked references are listed for this person yet.':'Try another spelling, a place or a tree ID such as '+($('q').placeholder.match(/A-\d+/)?.[0]??'A-192')+'. Clear all returns to the full list.';
 $('results').start=start+1;
 $('results').replaceChildren(...found.slice(start,end).map(item=>card(item,current)));
 showPages(last);
}
function arrive(focus,view=focus){focus.focus({preventScroll:true});view.scrollIntoView()}
const toSources=()=>arrive($('sources-title'),$('sources'));

$('q').oninput=()=>{state.q=$('q').value;state.page=1;render();commit(!typing);typing=true};
$('q').onchange=()=>commit(false);$('q').onblur=()=>{typing=false};
for(const id of ['type','site','side'])$(id).onchange=()=>{state[id]=$(id).value;state.page=1;render();commit(true)};
$('finder').onsubmit=e=>{e.preventDefault();arrive($('status'))};
$('clear').onclick=()=>{read('');render();commit(true)};
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="library.html"]');
 if(!a||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();read(new URL(a.href).search);render();commit(true);
 if(a.dataset.page)arrive($('status'));else toSources();
});
document.addEventListener('keydown',e=>{
 if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.target.closest('input,select')){e.preventDefault();$('q').focus()}
});
window.addEventListener('popstate',()=>{typing=false;read(location.search);render()});
window.addEventListener('beforeprint',()=>{for(const d of document.querySelectorAll('details:not([open])')){d.open=true;d.dataset.print=''}});
window.addEventListener('afterprint',()=>{for(const d of document.querySelectorAll('details[data-print]')){d.open=false;delete d.dataset.print}});

$('fallback').hidden=true;$('finder').hidden=false;
read(location.search);render();
const visit=performance.getEntriesByType('navigation')[0]?.type;
if(document.body.classList.contains('filtered')&&!location.hash&&(!visit||visit==='navigate'))toSources();
})();
