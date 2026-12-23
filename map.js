'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/ß/g,'ss').replace(/ł/g,'l').replace(/[’']/g,'');
const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const names=n=>count(n,'person','people');
const tree=new Map(DATA.ancestors.map(t=>[t.id,t]));
const family=DATA.ancestors.filter(t=>t.locations.length&&t.id===t.personId);
for(const t of family){
 t.ids=[t.id,...t.also];
 t.index=fold([t.title,t.dates,t.aliases,...t.ids].join(' '));
 t.branches=t.ids.map(k=>parseInt(tree.get(k).ahnentafel.toString(2).slice(0,2),2).toString());
}
const places=DATA.places;
for(const p of places){
 p.country=p.area.split(' · ').at(-1);
 p.index=fold([p.name,p.area, p.country==='United States'?'USA US':'',p.country==='United Kingdom'?'UK':''].join(' '));
}
const countries=[...new Set(places.map(p=>p.country))].sort();
for(const c of countries)$('region').add(new Option(c,c));
$('totals').innerHTML=[[family.length,'people'],[places.length,'places'],[countries.length,'countries']].map(([n,l])=>'<span><b>'+n+'</b> '+l+'</span>').join('');
$('about').onclick=()=>$('guide').showModal();
const map=L.map('map',{minZoom:0,maxZoom:16,zoomSnap:.25,zoomDelta:1,scrollWheelZoom:true,maxBounds:[[-87,-217],[87,217]],maxBoundsViscosity:1,attributionControl:false,preferCanvas:true});
const credits=L.control.attribution({prefix:'<a href="https://leafletjs.com/">Leaflet</a>'}).addTo(map);
credits.addAttribution('<a href="https://www.geonames.org/">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>');
const globe=L.geoJSON(WORLD,{interactive:false,attribution:'<a href="https://www.naturalearthdata.com/">Natural Earth</a>',style:{stroke:true,color:'#3c565b',weight:.7,opacity:1,fillColor:'#273e45',fillOpacity:1}}).addTo(map);
const base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{minZoom:4,maxZoom:16,noWrap:true,updateWhenIdle:true,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
const labels=L.layerGroup();
for(const [lat,lon,text] of [[56,-102,'North America'],[10,-41,'Atlantic Ocean'],[27,18,'Africa'],[58,33,'Europe'],[56,94,'Asia'],[-13,-56,'South America']]){
 L.marker([lat,lon],{keyboard:false,interactive:false,icon:L.divIcon({className:'continent',iconSize:[146,18],html:text}),zIndexOffset:-2000}).addTo(labels);
}
function background(){
 if(map.getSize().x>680 && map.getZoom()>=1.5 && map.getZoom()<3.75)labels.addTo(map);
 else labels.remove();
 if(map.getZoom()>=3.75) {
  if(map.hasLayer(globe))map.removeLayer(globe);
 }else{
  if(!map.hasLayer(globe))globe.addTo(map);
  $('offline').hidden=true;
 }
}
base.on('tileerror',()=>{$('offline').hidden=map.getZoom()<3.75});
base.on('tileload',()=>{$('offline').hidden=true});
map.on('zoomend',background);
const groups=L.markerClusterGroup({showCoverageOnHover:false,animate:false,maxClusterRadius:z=>z<=2?48:44,disableClusteringAtZoom:14,iconCreateFunction:g=>{
 const n=g.getChildCount();
 return L.divIcon({className:'group',iconSize:[48,48],html:'<b>'+n+'</b><span>places</span>'});
}}).addTo(map);
let results=[],person=null,chosen=null,markers=new Map(),previousScroll=0;
const byCount=(a,b)=>b.people.length-a.people.length||a.name.localeCompare(b.name);
function search(){
 const q=fold($('search').value.trim()),branch=$('branch').value,region=$('region').value;
 const exact=/^a[- ]?\d+$/.test(q)?'A-'+q.replace(/\D/g,''):null;
 const tokens=q.split(/\s+/);
 return places.filter(p=>!region||region===p.country).map(p=>{
  const people=p.people.filter(([id])=>{
   const t=tree.get(id);
   return (!person||t===person)&&(!branch||t.branches.includes(branch))&&(exact?t.ids.includes(exact):tokens.every(w=>p.index.includes(w)||t.index.includes(w)));
  });
  return {...p,people};
 }).filter(p=>p.people.length).sort(byCount);
}
function fit(){
 const pts=results.map(p=>p.point);
 if(!pts.length)return;
 if(pts.length===1){const p=results[0];map.setView(p.point,zoomFor(p),{animate:false});return}
 const tiny=map.getSize().x<500;
 map.fitBounds(pts,{paddingTopLeft:[tiny?59:77,42],paddingBottomRight:[tiny?34:62,48],maxZoom:12,animate:false});
}
function zoomFor(p){return ({country:5,state:7,county:9,township:11,area:11})[p.scope]||12}
function icon(p){
 const selected=p===chosen, n=p.people.length;
 const d=n>25?40:n>9?36:31;
 return L.divIcon({className:'pin'+(selected?' chosen':''),html:String(n),iconSize:[d,d]});
}
function draw(){
 groups.clearLayers();markers.clear();
 for(const p of results){
  const m=L.marker(p.point,{icon:icon(p),title:p.name+' · '+names(p.people.length),keyboard:true});
  m.bindTooltip('<b>'+esc(p.name)+'</b><br>'+names(p.people.length),{direction:'top',offset:[0,-16],opacity:1});
  m.on('click',()=>choose(p));
  markers.set(p.key,m);
 }
 groups.addLayers([...markers.values()]);
}
function updateUrl(){
 const params=new URLSearchParams();
 if(person)params.set('person',person.id);
 if(chosen)params.set('place',chosen.key);
 for(const k of ['search','branch','region'])if($(k).value)params.set(k,$(k).value);
 try{history.replaceState(null,'',location.pathname+(params.size?'?'+params:''))}catch{}
}
function focusPanel(title,line,action){
 $('focus').hidden=false;$('filters').hidden=true;
 $('focus').innerHTML='<div class="brow"><button class="plain" id="return">← '+(chosen?'Places':'All places')+'</button>'+action+'</div><h2>'+esc(title)+'</h2><p>'+esc(line)+'</p>';
 $('return').onclick=()=>{if(chosen)unchoose();else reset()};
}
function why([id,event,possible]){
 const base=event||(possible?'Place connection':'Family record');
 return '<span class="line'+(possible?' maybe':'')+'">'+(possible?'Possible · ':'')+esc(base)+'</span>';
}
function showPlaces(){
 $('focus').hidden=true;$('filters').hidden=false;
 $('treeLink').href=person?'./#'+person.id:'./';
 if(person)focusPanel(person.title,person.dates+' · '+person.id,'<a href="./#'+person.id+'">Tree entry →</a>');
 const n=new Set(results.flatMap(p=>p.people.map(r=>r[0]))).size;
 $('summary').textContent=count(results.length,'place')+' · '+names(n);
 $('list').innerHTML=results.map(p=>'<button class="place" data-place="'+p.key+'"><span class="primary"><span class="name">'+esc(p.name)+'</span><span class="sub">'+esc(p.area)+'</span>'+(person?why(p.people[0]):'')+'</span>'+(person?'':'<span class="count" aria-label="'+names(p.people.length)+'">'+p.people.length+'</span>')+'<span class="chev">›</span></button>').join('')||'<p class="empty">No matches. Try a surname, a place or a tree ID like A-192.</p>';
 $('list').scrollTop=0;
 updateUrl();
}
function unchoose(){
 if(chosen){const old=chosen;chosen=null;markers.get(old.key)?.setIcon(icon(old)).setZIndexOffset(0)}
 showPlaces();$('list').scrollTop=previousScroll;fit();
}
function choose(p){
 if(!p)return;
 if(!chosen)previousScroll=$('list').scrollTop;
 if(chosen){const old=chosen;chosen=null;markers.get(old.key)?.setIcon(icon(old)).setZIndexOffset(0)}
 chosen=p;
 const all=places.find(x=>x.key===p.key).people;
 const narrowed=all.length!==p.people.length;
 focusPanel(p.name,p.area+(p.scope==='locality'?'':' · Approximate '+p.scope+' center'),narrowed?'<button class="plain" id="allHere">Show all '+all.length+' here</button>':'');
 if(narrowed)$('allHere').onclick=()=>{reset();choose(results.find(x=>x.key===p.key))};
 $('summary').textContent=names(p.people.length)+(narrowed?' matched':' connected');
 $('list').innerHTML=[...p.people].sort((a,b)=>tree.get(a[0]).title.localeCompare(tree.get(b[0]).title)).map(row=>{
  const t=tree.get(row[0]);
  return '<div class="person"><div class="primary"><a href="./#'+t.id+'"><small>'+t.id+(t.confidence==='high'?'':' · <span class="weak">Probable link</span>')+'</small><span class="name">'+esc(t.title)+' ↗</span><span class="sub">'+esc(t.dates)+'</span></a>'+why(row)+'</div><button class="plain" data-person="'+t.id+'">All places ('+t.locations.length+')</button></div>';
 }).join('');
 $('list').scrollTop=0;
 const m=markers.get(p.key);
 m.setIcon(icon(p)).setZIndexOffset(1200);
 map.setView(p.point,Math.max(map.getZoom(),zoomFor(p)),{animate:false});
 if(groups.getVisibleParent(m)!==m)groups.zoomToShowLayer(m,()=>{if(chosen===p)map.panTo(p.point,{animate:false})});
 updateUrl();
}
function refresh(){
 chosen=null;results=search();showPlaces();fit();draw();background();
}
function reset(id){
 for(const k of ['search','branch','region'])$(k).value='';
 const t=tree.get(id);
 person=t?.locations.length?tree.get(t.personId):null;
 refresh();
}
$('list').onclick=e=>{
 const b=e.target.closest('button');
 if(!b)return;
 if(b.dataset.place)choose(results.find(p=>p.key===b.dataset.place));
 else if(b.dataset.person)reset(b.dataset.person);
};
$('fit').onclick=()=>chosen?unchoose():fit();
$('reset').onclick=()=>reset();
$('search').oninput=$('region').onchange=$('branch').onchange=refresh;
$('search').onkeydown=e=>{if(e.key==='Enter'&&results.length===1)choose(results[0])};
document.addEventListener('keydown',e=>{
 if($('guide').open)return;
 if(e.key==='Escape'){if(chosen)unchoose();else reset()}
 if(e.key==='/'&&document.activeElement!==$('search')){e.preventDefault();if(person||chosen)reset();$('search').focus()}
});
const params=new URLSearchParams(location.search),start=tree.get(params.get('person'));
if(start?.locations.length)person=tree.get(start.personId);
if(!person)for(const k of ['search','branch','region'])if(params.has(k))$(k).value=params.get(k);
map.setView([41,-20],1,{animate:false});
refresh();
if(params.get('place'))choose(results.find(p=>p.key===params.get('place')));
window.addEventListener('resize',()=>{map.invalidateSize();if(!chosen)fit();background()});
