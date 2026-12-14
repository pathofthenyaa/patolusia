/* Shared favorite storage; existing Housing and Gear keys remain unchanged. */
(function(){
"use strict";
const keys={housing:"patolusia.housing.favorites.v1",gear:"patolusia.gear.favorites.v1",market:"patolusia.market.favorites.v1",craft:"patolusia.craft.favorites.v1",fate:"patolusia.fate.favorites.v1",treasure:"patolusia.treasure.favorites.v1",duty:"patolusia.duty.favorites.v1"};
function valid(row){return Number.isSafeInteger(row?.row_id)&&row.row_id>0&&typeof row.fields?.Name==="string"&&!!row.fields.Name.trim();}
function read(module){try{const data=JSON.parse(localStorage.getItem(keys[module])||"[]");return new Map((Array.isArray(data)?data:[]).filter(valid).map(row=>[row.row_id,row]));}catch(e){return new Map();}}
function write(module,map){if(!Object.hasOwn(keys,module))return false;try{localStorage.setItem(keys[module],JSON.stringify([...map.values()]));window.dispatchEvent(new CustomEvent("ffxiv-favorites",{detail:module}));return true;}catch(e){return false;}}
function toggle(module,row){if(!valid(row))return false;const m=read(module);if(m.has(row.row_id))m.delete(row.row_id);else m.set(row.row_id,row);return write(module,m);}
function remove(module,id){const m=read(module);m.delete(id);return write(module,m);}
function item(row){return {row_id:Number(row.id??row.row_id),fields:{Name:row.name??row.fields?.Name,Icon:row.fields?.Icon}};}
function paint(button,module,row){const on=!!row&&read(module).has(row.row_id);button.disabled=!row;button.setAttribute("aria-pressed",String(on));button.setAttribute("aria-label",(on?"Usuń z ulubionych":"Dodaj do ulubionych")+(row?": "+row.fields.Name:""));button.title=button.getAttribute("aria-label");button.textContent=on?"♥":"♡";}
function bind(button,module,getRow){const refresh=()=>paint(button,module,getRow());button.onclick=()=>{const row=getRow();if(row&&!toggle(module,row))button.title="Nie udało się zapisać ulubionych";refresh();};window.addEventListener("storage",e=>{if(e.key===keys[module]||e.key===null)refresh();});window.addEventListener("ffxiv-favorites",e=>{if(e.detail===module)refresh();});refresh();return refresh;}
window.FFXIVFavorites={keys,read,valid,toggle,remove,item,paint,bind};
})();
