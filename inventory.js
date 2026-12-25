(()=>{
if(typeof DATA==='undefined'||typeof INVENTORY==='undefined')return;
const $=id=>document.getElementById(id), step=30, pageTitle=document.title;
const count=(n,one,many)=>n.toLocaleString('en')+' '+(n===1?one:many);
const total=(kind,n)=>kind==='comparison'?count(n,'research comparison','research comparisons'):count(n,'historical document','historical documents');

// Same spelling rules as library.js, so Bärhold, Barhold and Baerhold all match.
const plain=s=>String(s??'').normalize('NFC').toLowerCase().replace(/ß/g,'ss').replace(/[‘’]/g,"'").normalize('NFKD').replace(/\p{M}/gu,'');
const german=s=>plain(String(s??'').normalize('NFC').toLowerCase().replace(/[äöü]/g,c=>({'ä':'ae','ö':'oe','ü':'ue'}[c])));
const both=s=>plain(s)+'\n'+german(s)+'\n';

function siteOf(url){
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password?u.hostname.replace(/^www\./,''):''}catch{return ''}
}
function make(tag,attrs,...kids){
 const node=document.createElement(tag);
 for(const [k,v] of Object.entries(attrs||{}))if(v!==undefined)node.setAttribute(k,v);
 node.append(...kids.filter(k=>k!==undefined&&k!==null));return node;
}

// A record that names a living person is left out. Any kind other than Source is shown as a comparison.
const entries=new Map(DATA.ancestors.map(t=>[t.id,t])),items=[];
for(const i of INVENTORY){
 const listed=[...new Set(i.ids||[])].map(id=>entries.get(id)).filter(Boolean);
 if(listed.some(t=>t.status==='living'))continue;
 const people=new Map();
 for(const t of listed){
  const key=t.personId||t.id;
  if(!people.has(key))people.set(key,{title:t.title,ids:[],text:''});
  const p=people.get(key);p.ids.push(t.id);p.text+=both(t.title+' '+(t.aliases||''));
 }
 const site=siteOf(i.url),ref=String(i.ref||''),group=i.group||'Other';
 items.push({kind:i.kind==='Source'?'source':'comparison',group,ref,site,label:i.label||ref,url:site?i.url:'',
  people:[...people.values()],ids:listed.map(t=>t.id),
  text:both([i.label,group,ref,site].join(' '))+[...people.values()].map(p=>p.text).join('')});
}
const all=kind=>items.filter(i=>i.kind===kind);
$('totals').append(make('b',null,total('source',all('source').length)),' and ',make('b',null,total('comparison',all('comparison').length)));

let state={},want=[],limit=step,typing=false;
function read(search){
 const v=new URLSearchParams(search),kind=v.get('kind')==='comparison'?'comparison':'source',group=v.get('group')||'',tree=v.get('tree');
 state={ref:(v.get('ref')||'').trim().toUpperCase(),kind,q:(v.get('q')||'').slice(0,200),
  group:all(kind).some(i=>i.group===group)?group:'',tree:tree==='linked'||tree==='open'?tree:''};
 limit=step;
}
function address(change){
 const v=new URLSearchParams();
 for(const [k,x] of Object.entries({...state,...change})){
  const value=x.trim();if(value&&!(k==='kind'&&value==='source'))v.set(k,value);
 }
 const query=v.toString();return 'sources.html'+(query?'?'+query:'')+(v.has('ref')?'':'#records');
}
function commit(push){try{history[push?'pushState':'replaceState']({limit},'',address())}catch{}}

const terms=q=>q.trim().replace(/^a (\d+)$/i,'a-$1').split(/[\s,]+/).filter(Boolean)
 .map(w=>/^a-?\d+$/i.test(w)?{id:'A-'+Number(w.replace(/\D/g,''))}:{forms:[plain(w),german(w)]});
const meets=x=>want.every(w=>w.id?x.ids.includes(w.id):w.forms.some(f=>x.text.includes(f)));
const search=(kind,group)=>all(kind).filter(i=>(!group||i.group===group)&&(!state.tree||(state.tree==='linked')===(i.people.length>0))&&meets(i));

const treeLink=(p,id)=>make('a',{class:'id',href:'index.html#'+encodeURIComponent(id),'aria-label':id+', open '+p.title+' in the tree'},id);
const who=p=>make('span',null,make('a',{href:'library.html?person='+encodeURIComponent(p.ids[0])},p.title),...p.ids.flatMap(id=>[' ',treeLink(p,id)]));
function linked(i){
 if(!i.people.length)return [make('p',{class:'unlinked'},'No tree entry')];
 const list=[...i.people].sort((a,b)=>meets(b)-meets(a)),cut=list.length>8?6:list.length;
 const first=make('div',{class:'people'},make('span',{class:'as'},i.kind==='comparison'?'Compared with':'Linked to'),...list.slice(0,cut).map(who));
 return cut<list.length?[first,make('details',null,make('summary',null,(list.length-cut)+' more people'),make('div',{class:'people'},...list.slice(cut).map(who)))]:[first];
}
function row(i){
 const comparison=i.kind==='comparison';
 return make('li',{class:comparison?'source comparison':'source'},
  make('div',{class:'origin'},make('b',null,i.group),i.site?make('span',null,i.site):null,
   i.ref?make('a',{class:'id',href:'sources.html?ref='+encodeURIComponent(i.ref),'aria-label':'Link to record '+i.ref},i.ref):null),
  make('div',{class:'note'},make('small',null,comparison?'Candidate match, identity not proven':'Historical document'),
   make('h3',null,i.url?make('a',{href:i.url,target:'_blank',rel:'noopener'},i.label,make('span',{'aria-hidden':'true'},' ↗'),make('span',{class:'unseen'},' opens in a new tab')):i.label),
   ...linked(i)));
}
function showGroups(){
 const box=$('group');
 if(box.dataset.kind!==state.kind){
  const names=[...new Set(all(state.kind).map(i=>i.group))].sort((a,b)=>a.localeCompare(b,'en'));
  box.replaceChildren(new Option('All types',''),...names.map(g=>new Option(g,g)));box.dataset.kind=state.kind;
 }
 box.value=state.group;
}
function showKinds(){
 for(const a of $('kinds').children){
  const kind=a.dataset.kind,current=kind===state.kind,group=current?state.group:'';
  a.setAttribute('href',address({kind,group}));
  if(current)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');
  a.lastElementChild.textContent=search(kind,group).length.toLocaleString('en');
 }
}
function render(){
 const {ref,kind,group}=state,single=Boolean(ref);
 want=single?[]:terms(state.q);
 const found=single?items.filter(i=>i.ref.toUpperCase()===ref):search(kind,group);
 const comparison=single?found.some(i=>i.kind==='comparison'):kind==='comparison';
 const name=comparison?'Research comparisons':'Historical documents';
 for(const id of ['overview','kinds','finder'])$(id).hidden=single;
 $('back').hidden=!single;
 $('back').setAttribute('href',comparison?'sources.html?kind=comparison':'sources.html');
 $('back').replaceChildren(make('span',{'aria-hidden':'true'},'← '),'All '+name.toLowerCase());
 $('about-source').hidden=single||comparison;$('about-comparison').hidden=!comparison;
 $('records-title').textContent=!single?name:found.length?'Record '+found[0].ref:'Record not found';
 document.title=(single||comparison?$('records-title').textContent+' · ':'')+pageTitle;
 if($('q').value!==state.q)$('q').value=state.q;
 $('tree').value=state.tree;showGroups();showKinds();
 $('status').textContent=single?'':found.length>limit?'Showing '+limit.toLocaleString('en')+' of '+total(kind,found.length):total(kind,found.length);
 $('empty').hidden=found.length>0;
 $('empty').textContent=single?'The public inventory has no record with this reference.':'Try another spelling, a place or a tree ID such as A-192. Clear all returns to the full list.';
 $('results').replaceChildren(...found.slice(0,limit).map(row));
 $('more').hidden=found.length<=limit;
 $('more').textContent='Show '+Math.min(step,found.length-limit)+' more';
}
function change(next,push){Object.assign(state,next);limit=step;render();commit(push)}
// The browser keeps the number of open rows, so Back returns to the same length of list.
function restore(){read(location.search);limit=history.state?.limit||step;render()}

$('q').oninput=()=>{change({q:$('q').value},!typing);typing=true};
$('q').onblur=()=>{typing=false};
for(const id of ['group','tree'])$(id).onchange=()=>change({[id]:$(id).value},true);
$('finder').onsubmit=e=>{e.preventDefault();$('status').focus()};
$('clear').onclick=()=>change({q:'',group:'',tree:''},true);
$('more').onclick=()=>{
 const from=limit;limit+=step;render();commit(false);
 const next=$('results').children[from];next.tabIndex=-1;next.focus({preventScroll:true});
};
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="sources.html"]');
 if(!a||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();read(new URL(a.href).search);render();commit(true);
 if(!a.dataset.kind){$('records-title').focus({preventScroll:true});$('records').scrollIntoView()}
});
window.addEventListener('popstate',()=>{typing=false;restore()});
window.addEventListener('beforeprint',()=>{for(const d of document.querySelectorAll('details:not([open])')){d.open=true;d.dataset.print=''}});
window.addEventListener('afterprint',()=>{for(const d of document.querySelectorAll('details[data-print]')){d.open=false;delete d.dataset.print}});

$('fallback').hidden=true;
restore();
})();
