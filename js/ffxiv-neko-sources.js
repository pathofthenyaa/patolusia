/* Shared Neko acquisition cards. Source data and navigation belong to the module. */
(()=>{
"use strict";
const labels={1:"Craft",2:"Wymiana",3:"Sprzedawcy NPC",4:"Redukcja",5:"Desynthesis",6:"Duty",7:"Gathering",8:"Ogrodnictwo",9:"Ekspedycje",10:"Drop z potworów",12:"Wymagane księgi",13:"Treasure Maps",14:"FATE",15:"Ventures",16:"Triple Triad — pojedynki",17:"Triple Triad — paczki",18:"Questy",19:"Osiągnięcia",20:"Wymagane przedmioty",21:"Mog Station",22:"Hodowla wyspiarska",23:"Uprawy wyspiarskie",market:"Market Board"};
const aliases={"Market":"Market Board","Marketboard":"Market Board","Crafting":"Craft","Sprzedawcy":"Sprzedawcy NPC","NPC":"Sprzedawcy NPC","Zbieractwo":"Gathering","Instancje":"Duty","Potwory":"Drop z potworów","Skarby":"Treasure Maps","Retainer":"Ventures","Zadania":"Questy"};
const title=value=>labels[value]||aliases[value]||String(value||"Inne źródło");
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function card(kind){
 const box=node("details","neko-source-card"),summary=node("summary","neko-source-heading",title(kind)),body=node("div","neko-source-body");
 box.append(summary,body);return {box,body};
}
function row(name,meta=""){
 const n=node("div","neko-source-row");n.append(node("div","neko-source-name",name));if(meta)n.append(node("div","neko-source-meta",meta));return n;
}
function rows(body,items,visible=1){
 const list=Array.from(items);body.append(...list.slice(0,visible));
 if(list.length>visible){const more=node("details","neko-source-more"),rest=node("div","neko-source-more-body");more.append(node("summary","","Pozostałe ("+(list.length-visible)+")"),rest);rest.append(...list.slice(visible));body.append(more);}
}
const nameOf=x=>typeof x==="string"&&x.trim()&&!/^#?\d+$/.test(x.trim())?x.trim():typeof x?.en==="string"?nameOf(x.en):"";
function bookKey(book){
 const raw=book?.id??book;
 if(typeof raw!=="string"&&typeof raw!=="number")return "";
 const key=String(raw).trim();return key&&key!=="0"?key:"";
}
function recipeBookKey(r){return bookKey(r?.masterbook);}
function recipeBookName(r){return nameOf(r?.masterbook?.name)||nameOf(r?.bookName)||nameOf(r?.masterBookName)||nameOf(r?.masterbookName);}
function recipe(r,itemName,job,resolvedBook=""){
 const recipeName=nameOf(r.recipeName)||nameOf(r.name)||nameOf(itemName)||"Receptura";
 const book=recipeBookName(r)||nameOf(resolvedBook)||(recipeBookKey(r)?"Wymagana księga (nazwa niedostępna)":"");
 return {name:[job+" · Lv "+(r.lvl??"—"),book].filter(Boolean).join(" · "),meta:[recipeName,Number(r.yield)>1?"Wynik ×"+r.yield:""].filter(Boolean).join(" · ")};
}
async function recipeDetails(r,itemName,job,resolveBook){
 const key=recipeBookKey(r);
 let book="";
 if(!recipeBookName(r)&&/^\d+$/.test(key)&&Number.isSafeInteger(Number(key))&&Number(key)>0&&resolveBook){try{book=await resolveBook(Number(key));}catch(e){}}
 return recipe(r,itemName,job,book);
}
function recipeRow(r,itemName,job,resolveBook,valid=()=>true){
 const initial=recipe(r,itemName,job),entry=row(initial.name,initial.meta);
 if(recipeBookKey(r)&&!recipeBookName(r))void recipeDetails(r,itemName,job,resolveBook).then(x=>{if(valid())entry.children[0].textContent=x.name;});
 return entry;
}
// Type 12 repeats masterbooks from individual crafted-by records; only suppress those exact keys.
function withoutCraftBooks(sources,itemId){
 const list=Array.isArray(sources)?sources:[],keys=new Set(list.filter(s=>s.type===1).flatMap(s=>Array.isArray(s.data)?s.data:[]).filter(r=>Number(r.itemId)===Number(itemId)).map(recipeBookKey).filter(Boolean));
 return list.flatMap(s=>{if(s.type!==12||!Array.isArray(s.data))return [s];const data=s.data.filter(b=>!keys.has(bookKey(b)));return data.length?[{...s,data}]:[];});
}
function action(body,button){button.classList.add("neko-source-action");body.append(button);return button;}
function marketFields(body){
 const line=node("div","neko-source-market-line"),server=node("div","neko-source-name neko-source-market-server",""),price=node("div","neko-source-name neko-source-market-price","Pobieram cenę…");line.append(server,price);body.append(line);
 return {server,price};
}
function marketScope(storage){
 try{const p=JSON.parse(storage.getItem("patolusia.ffxivMarket.market")||"{}")||{};return {scope:p.world||(p.dc==="__all__"?p.region:p.dc)||p.region||"",world:p.world||"",tax:storage.getItem("patolusia.ffxivMarket.includeTax")==="true"};}catch(e){return {scope:"",world:"",tax:false};}
}
function lowest(payload,tax){
 if(!Array.isArray(payload?.listings))throw Error("Nieprawidłowe oferty");
 const best=payload.listings.filter(x=>Number(x.quantity)>0&&Number.isFinite(Number(x.pricePerUnit))&&Number(x.pricePerUnit)>0).reduce((a,b)=>!a||Number(b.pricePerUnit)<Number(a.pricePerUnit)?b:a,null);
 return best?{price:Math.floor(Number(best.pricePerUnit)*(tax?1.05:1)),world:best.worldName||payload.worldName||"",worldId:best.worldID??best.worldId??payload.worldID??payload.worldId??null}:null;
}
let worlds=null;
async function loadMarket(fields,id,request,valid=()=>true){
 const prefs=marketScope(localStorage),{server,price}=fields;
 server.textContent="";price.textContent="Pobieram cenę…";
 if(!prefs.scope){price.textContent="Wybierz rynek w ustawieniach.";return;}
 try{
  const result=lowest(await request("https://universalis.app/api/v2/"+encodeURIComponent(prefs.scope)+"/"+id+"?listings=20&entries=0"),prefs.tax);
  if(!valid())return;
  if(!result){price.textContent="Brak aktywnych ofert";return;}
  let world=result.world;
  if(!world&&result.worldId!=null){try{if(!worlds)worlds=await request("https://universalis.app/api/v2/worlds");if(Array.isArray(worlds))world=worlds.find(w=>Number(w.id)===Number(result.worldId))?.name||"";}catch(e){}}
  if(!valid())return;
  server.textContent=world||prefs.world||"Nieznany";
  price.textContent=result.price.toLocaleString("pl-PL")+" gil/szt."+(prefs.tax?" (+5%)":"");
 }catch(e){if(valid())price.textContent="Cena niedostępna";}
}
window.FFXIVSourceUI={title,card,row,rows,recipe,recipeDetails,recipeRow,withoutCraftBooks,action,marketFields,marketScope,lowest,loadMarket};
})();
