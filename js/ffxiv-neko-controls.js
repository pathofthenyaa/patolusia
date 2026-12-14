/* Production Neko search-field and choice-menu adapter. Native controls remain the state/event source. */
(() => {
"use strict";
const choices=new Map(), searches=new Set(), spins=new Map();
let active=null, serial=0, scheduled=false, searchHeader=null, lastSearchState=null;
const make=(tag,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;return e;};
function icon(kind){
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.8");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.setAttribute("aria-hidden","true");
 const path=document.createElementNS(svg.namespaceURI,"path");
 path.setAttribute("d",kind==="search"?"M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0":kind==="check"?"m5 12 4 4 10-10":"m9 5 7 7-7 7");
 svg.append(path);return svg;
}
// A search panel is a collapsible part of the current list, not a result screen.
const searchPanelSelector="[data-neko-search-panel]";
function panelAvailable(panel){
 for(let n=panel;n;n=n.parentElement)if(n.hidden||n.classList.contains("hidden")||n.style.display==="none")return false;
 return true;
}
function currentSearchPanel(){
 return Array.from(document.querySelectorAll(searchPanelSelector)).find(panelAvailable)||null;
}
function searchPanelState(){
 const panel=currentSearchPanel();
 return panel?{available:true,expanded:!panel.classList.contains("neko-search-collapsed"),id:panel.id}: {available:false,expanded:false,id:null};
}
function syncSearchHeader(){
 const state=searchPanelState(),signature=JSON.stringify(state);
 if(!document.documentElement.classList.contains("ffxiv-embedded")&&!searchHeader&&document.querySelector(searchPanelSelector)){
  const header=document.querySelector(".appbar .appbar-inner");
  if(header){
   searchHeader=make("button","iconbtn neko-header-search");searchHeader.type="button";searchHeader.append(icon("search"));
   const theme=header.querySelector("[data-theme-button]");if(theme)theme.before(searchHeader);else header.append(searchHeader);
   searchHeader.addEventListener("click",()=>toggleSearchPanel());
  }
 }
 if(searchHeader){
  if(searchHeader.hidden===state.available)searchHeader.hidden=!state.available;
  searchHeader.setAttribute("aria-expanded",String(state.expanded));
  searchHeader.setAttribute("aria-label",state.expanded?"Ukryj wyszukiwanie":"Pokaż wyszukiwanie");
  searchHeader.title=searchHeader.getAttribute("aria-label");
 }
 if(signature!==lastSearchState){
  lastSearchState=signature;
  try{if(window.parent!==window)window.parent.FFXIVShell?.searchChanged?.();}catch(e){}
 }
}
function setSearchPanel(id,expanded,scroll=false){
 const panel=id?document.getElementById(id):currentSearchPanel();
 if(!panel?.matches(searchPanelSelector))return false;
 panel.classList.toggle("neko-search-collapsed",!expanded);
 if(scroll)window.scrollTo(0,0);
 syncSearchHeader();return true;
}
function toggleSearchPanel(){
 const panel=currentSearchPanel();if(!panel)return false;
 const expanded=panel.classList.contains("neko-search-collapsed");
 return setSearchPanel(panel.id,expanded,expanded);
}
window.FFXIVSearchUI={
 state:searchPanelState,toggle:toggleSearchPanel,
 collapse:(id)=>setSearchPanel(id,false,true),
 open:(id)=>setSearchPanel(id,true),
 refresh:syncSearchHeader
};
function search(input){
 if(searches.has(input))return;
 searches.add(input);
 const form=input.form,existing=form?.querySelector("#searchBtn");
 const finder=input.closest(".if-search");
 const row=make("span","neko-search-row"),field=make("span","neko-search-field");
 if(finder){
  finder.classList.remove("card","if-search");
  finder.classList.add("neko-search-form");
  const clear=finder.querySelector("#clear"),oldIcon=finder.querySelector(":scope > svg");
  oldIcon?.remove();
  finder.prepend(row);
  field.classList.add("neko-search-with-clear");
  row.append(field);field.append(icon("search"),input);
  if(clear)field.append(clear);
 }else{
  const label=input.parentElement?.matches("label")?input.parentElement:null;
  if(label){
   // Keep the label association without nesting a second interactive control inside it.
   const group=make("div","neko-search-group");
   for(const cls of label.classList)group.classList.add(cls);
   label.before(group);group.append(label,row);
   if(input.id)label.htmlFor=input.id;
  }else input.before(row);
  row.append(field);field.append(icon("search"),input);
 }
 const button=existing||make("button");
 button.classList.remove("btn","primary","wide");
 button.classList.add("neko-search-button");
 button.type=form?"submit":"button";
 button.setAttribute("aria-label","Szukaj");
 button.title="Szukaj";
 button.replaceChildren(icon("search"));
 row.append(button);
 if(!form){
  const apply=()=>{if(!input.disabled)input.dispatchEvent(new CustomEvent(input.closest(searchPanelSelector)?"neko-search-submit":"input",{bubbles:true}));};
  button.addEventListener("click",apply);
  input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();apply();}});
 }
}
function labelOf(select){
 return select.getAttribute("aria-label")||Array.from(select.labels||[]).map(l=>Array.from(l.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join(" ").trim()).filter(Boolean).join(" ")||select.title||"Wybierz opcję";
}
function hasChoices(select){
 return Array.from(select.options).some(option=>!option.disabled&&!option.hidden&&!option.closest("optgroup")?.disabled&&!option.closest("optgroup")?.hidden&&option.dataset.nekoPlaceholder!=="true");
}
function sync(record){
 const {select,trigger,value,wrap}=record;
 const empty=!hasChoices(select);
 const label=empty?(select.dataset.nekoEmpty||"Brak dostępnych opcji"):(select.selectedOptions[0]?.label||"—");
 if(value.textContent!==label)value.textContent=label;
 const disabled=select.matches(":disabled")||empty;
 if(trigger.disabled!==disabled)trigger.disabled=disabled;
 const hidden=select.hidden||select.classList.contains("hidden")||select.style.display==="none";
 if(wrap.hidden!==hidden)wrap.hidden=hidden;
 trigger.setAttribute("aria-label",labelOf(select)+": "+label);
 if(active?.record===record&&(trigger.disabled||hidden||!trigger.getClientRects().length))close();
}
function close(focus=false){
 if(!active)return;
 const {record,menu}=active;active=null;
 menu.remove();record.trigger.setAttribute("aria-expanded","false");
 if(focus&&record.trigger.isConnected)record.trigger.focus({preventScroll:true});
}
function place(){
 if(!active)return;
 const {record,menu}=active,r=record.trigger.getBoundingClientRect();
 const v=window.visualViewport,w=v?.width||innerWidth,h=v?.height||innerHeight,x=v?.offsetLeft||0,y=v?.offsetTop||0;
 const width=Math.min(Math.max(r.width,188),280,w-16);
 menu.style.width=width+"px";menu.style.left=Math.max(x+8,Math.min(r.right-width,x+w-width-8))+"px";
 const below=y+h-r.bottom-14,above=r.top-y-14,up=menu.scrollHeight>below&&above>below;
 const max=Math.max(0,up?above:below);
 menu.style.maxHeight=Math.min(y+h-16,Math.max(46,max))+"px";
 const height=menu.getBoundingClientRect().height;
 menu.style.top=Math.max(y+8,Math.min(up?r.top-6-height:r.bottom+6,y+h-height-8))+"px";
}
function open(record){
 if(active?.record===record){close(true);return;}
 close();sync(record);
 const {select,trigger}=record;if(trigger.disabled)return;
 const menu=make("div","neko-choice-menu");menu.id=record.id;menu.setAttribute("role","menu");menu.setAttribute("aria-label",labelOf(select));
 const items=[];
 for(const option of select.options){
  if(option.hidden||option.closest("optgroup")?.hidden)continue;
  const row=make("button","neko-choice-option");row.type="button";row.setAttribute("role","menuitemradio");row.setAttribute("aria-checked",String(option.selected));row.disabled=option.disabled||!!option.closest("optgroup")?.disabled;
  const label=make("span");label.textContent=option.label;row.append(label,icon("check"));menu.append(row);items.push(row);
  row.addEventListener("click",()=>{const index=Array.from(select.options).indexOf(option);close(true);if(index<0||select.disabled)return;if(select.selectedIndex!==index){select.selectedIndex=index;select.dispatchEvent(new Event("input",{bubbles:true}));select.dispatchEvent(new Event("change",{bubbles:true}));}sync(record);});
 }
 const host=trigger.closest("dialog[open]")||trigger.closest("#alarmOverlay")||document.body;
 host.append(menu);active={record,menu,items};trigger.setAttribute("aria-expanded","true");place();
 (items.find(b=>!b.disabled&&b.getAttribute("aria-checked")==="true")||items.find(b=>!b.disabled))?.focus({preventScroll:true});
 menu.querySelector('[aria-checked="true"]')?.scrollIntoView({block:"nearest"});
 menu.addEventListener("keydown",e=>{
  const enabled=items.filter(b=>!b.disabled),i=enabled.indexOf(document.activeElement);
  if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true);return;}
  if(e.key==="Tab"){close(true);return;}
  if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){e.preventDefault();const n=e.key==="Home"?0:e.key==="End"?enabled.length-1:e.key==="ArrowDown"?(i+1)%enabled.length:(i+enabled.length-1)%enabled.length;enabled[n]?.focus();}
  else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key!==" "){const match=enabled.slice(i+1).concat(enabled.slice(0,i+1)).find(b=>b.textContent.trim().toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()));if(match){e.preventDefault();match.focus();}}
 });
}
function choice(select){
 if(choices.has(select)||select.multiple||select.size>1)return;
 const wrap=make("span","neko-choice"),trigger=make("button","neko-choice-trigger"),value=make("span","neko-choice-value");
 const id="neko-choice-menu-"+(++serial);
 trigger.type="button";trigger.setAttribute("aria-haspopup","menu");trigger.setAttribute("aria-expanded","false");trigger.setAttribute("aria-controls",id);
 trigger.append(value,icon("chevron"));
 select.before(wrap);wrap.append(select,trigger);select.classList.add("neko-native-choice");select.tabIndex=-1;select.setAttribute("aria-hidden","true");
 const record={select,wrap,trigger,value,id};choices.set(select,record);sync(record);
 trigger.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();open(record);});
 trigger.addEventListener("keydown",e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();open(record);}});
 select.addEventListener("change",()=>sync(record));select.addEventListener("input",()=>sync(record));select.addEventListener("focus",()=>trigger.focus());
}
function spinBounds(input){
 return {min:input.min===""?-Infinity:Number(input.min),max:input.max===""?Infinity:Number(input.max)};
}
function spinBlocked(input){
 return input.matches(":disabled")||input.readOnly;
}
function syncSpin(record){
 const {input,wrap,down,up}=record,{min,max}=spinBounds(input);
 const n=input.value===""?NaN:input.valueAsNumber,blocked=spinBlocked(input);
 down.disabled=blocked||(Number.isFinite(n)&&n<=min);
 up.disabled=blocked||(Number.isFinite(n)&&n>=max);
 wrap.hidden=input.hidden||input.classList.contains("hidden")||input.style.display==="none";
}
function changeSpin(record,direction){
 const {input}=record;
 if(spinBlocked(input)||(direction<0?record.down.disabled:record.up.disabled))return;
 const before=input.value;
 const {min,max}=spinBounds(input);
 if(before===""){
  input.value=String(Math.min(max,Math.max(min,Number.isFinite(min)?min:0)));
 }else{
  try{direction<0?input.stepDown():input.stepUp();}
  catch(e){const n=input.valueAsNumber+direction;input.value=String(Math.min(max,Math.max(min,n)));}
 }
 if(input.value!==before){
  input.dispatchEvent(new Event("input",{bubbles:true}));
  input.dispatchEvent(new Event("change",{bubbles:true}));
 }
 syncSpin(record);
}
function spin(input){
 if(spins.has(input))return;
 const wrap=make("span","neko-number-stepper"),down=make("button","neko-stepper-button"),up=make("button","neko-stepper-button");
 for(const [button,direction] of [[down,-1],[up,1]]){
  button.type="button";button.setAttribute("aria-label",direction<0?"Zmniejsz wartość":"Zwiększ wartość");
  const svg=icon("check");svg.querySelector("path").setAttribute("d",direction<0?"M5 12h14":"M5 12h14M12 5v14");button.append(svg);
 }
 input.before(wrap);wrap.append(down,input,up);input.classList.add("neko-stepper-input");
 if(!input.hasAttribute("inputmode"))input.inputMode=input.step&&input.step!=="1"?"decimal":"numeric";
 const record={input,wrap,down,up};spins.set(input,record);
 down.addEventListener("click",()=>changeSpin(record,-1));up.addEventListener("click",()=>changeSpin(record,1));
 input.addEventListener("input",()=>syncSpin(record));input.addEventListener("change",()=>syncSpin(record));
 syncSpin(record);
}
function refresh(){
 scheduled=false;
 document.querySelectorAll('input[type="search"]').forEach(search);
 document.querySelectorAll("select").forEach(choice);
 document.querySelectorAll('input[type="number"]').forEach(spin);
 for(const [input,record] of spins){if(!input.isConnected)spins.delete(input);else syncSpin(record);}
 for(const [select,record] of choices){if(!select.isConnected){if(active?.record===record)close();choices.delete(select);}else sync(record);}
 for(const input of searches)if(!input.isConnected)searches.delete(input);
 syncSearchHeader();
}
function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(refresh);}}
 function start(){
 refresh();
 new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.(".neko-choice-menu,.neko-choice-trigger")))schedule();}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["disabled","hidden","class","style","selected","label","data-neko-empty","data-neko-placeholder","min","max","step","readonly","value"]});
 // Programmatic .value and .selectedIndex writes do not fire mutations or events.
 setInterval(()=>{if(!document.hidden){for(const record of choices.values())sync(record);for(const record of spins.values())syncSpin(record);}},200);
 document.addEventListener("pointerdown",e=>{if(active&&!active.menu.contains(e.target)&&!active.record.trigger.contains(e.target))close();},true);
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&active){e.preventDefault();e.stopPropagation();close(true);}},true);
 document.addEventListener("scroll",e=>{if(active&&!active.menu.contains(e.target))close();},true);
 document.addEventListener("reset",schedule,true);
 window.addEventListener("resize",()=>{if(active)place();});
 window.visualViewport?.addEventListener("resize",()=>{if(active)place();});
 window.addEventListener("blur",()=>close());
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
