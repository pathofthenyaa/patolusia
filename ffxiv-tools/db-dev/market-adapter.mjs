// Local Market catalogue; no price quotes are stored or returned.
import {createFinderSession} from "./finder-adapter.mjs";
const roles={tank:["Tank",["PLD","WAR","DRK","GNB"]],healer:["Healer",["WHM","SCH","AST","SGE"]],melee:["Melee DPS",["MNK","DRG","NIN","SAM","RPR","VPR"]],ranged:["Ranged DPS",["BRD","MCH","DNC"]],magic:["Magical DPS",["BLM","SMN","RDM","PCT","BLU"]],craft:["Crafter",["CRP","BSM","ARM","GSM","LTW","WVR","ALC","CUL"]],gather:["Gatherer",["MIN","BTN","FSH"]]};
const combat=["tank","healer","melee","ranged","magic"],allRoles=[...combat,"craft","gather"];
const marketCategories=[
 {key:"weapons",name:"Broń",roles:combat,subs:[["tank","Tank",[10,11,76,86]],["healer","Healer",[15,85,78,89]],["melee","Melee DPS",[9,13,73,83,88,91]],["ranged","Ranged DPS",[12,77,87]],["magic","Magical DPS",[14,16,84,92]]]},
 {key:"armor",name:"Pancerz",roles:allRoles,subs:[["head","Głowa",[31]],["body","Korpus",[33]],["hands","Dłonie",[36]],["legs","Nogi",[35]],["feet","Stopy",[37]],["shield","Tarcze",[17]]]},
 {key:"accessories",name:"Biżuteria",roles:allRoles,subs:[["ear","Kolczyki",[40]],["neck","Naszyjniki",[39]],["wrist","Bransolety",[41]],["ring","Pierścienie",[42]]]},
 {key:"tools",name:"Narzędzia",roles:["craft","gather"],subs:[["craft","Crafter",[19,20,21,22,23,24,25,26]],["gather","Gatherer",[27,28,29]],["tackle","Przynęty i sprzęt wędkarski",[30]]]},
 {key:"materials",name:"Materiały",subs:[["metal","Metal",[48]],["wood","Drewno",[49]],["stone","Kamień",[47]],["cloth","Tkaniny",[50]],["leather","Skóra",[51]],["bone","Kości",[52]],["reagent","Odczynniki",[53]],["ingredient","Składniki kulinarne",[44]],["seafood","Ryby i owoce morza",[46]],["crystal","Kryształy",[58]],["parts","Części broni",[55]],["catalyst","Katalizatory",[59]],["airship","Części statków",[79]]]},
 {key:"consumables",name:"Przedmioty użytkowe",subs:[["medicine","Mikstury",[43]],["food","Żywność",[45]],["materia","Materia",[57]],["dye","Barwniki",[54]]]},
 {key:"housing",name:"Housing",subs:[["furnishing","Meble ogólne",[56]],["chairs","Krzesła i łóżka",[68]],["tables","Stoły",[69]],["tabletop","Na stół",[70]],["wall","Na ścianę",[71]],["rugs","Dywany",[72]],["interior","Elementy wnętrza",[66]],["exterior","Elementy zewnętrzne",[65]],["outdoor","Ogród",[67]],["garden","Ogrodnictwo",[81]],["paintings","Obrazy",[82]]]},
 {key:"collectibles",name:"Kolekcjonerskie",subs:[["minion","Miniony",[75]],["music","Orchestrion",[80]],["register","Przedmioty rejestrowane",[90]]]},
 {key:"other",name:"Pozostałe",subs:[["misc","Różne",[60]],["seasonal","Sezonowe",[74]]]}
];
const categoryByKey=new Map(marketCategories.map(g=>[g.key,g]));
function equipmentRoles(group,sub){if(!group?.roles||sub==="tackle")return [];if(group.key==="weapons"||group.key==="tools"){if(group.roles.includes(sub))return [sub];}if(group.key==="armor"&&sub==="shield")return ["tank"];return group.roles;}

const folded=v=>String(v??"").normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]+/gu,"");
const words=v=>String(v??"").normalize("NFC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu)||[];
export function marketFilters({name="",category="",sub="",role="",job="",from="",to=""}={}){
 const group=categoryByKey.get(category),chosen=group?.subs.find(s=>s[0]===sub);
 const categories=chosen?chosen[2]:group?.subs.flatMap(s=>s[2])||[];
 const allowed=equipmentRoles(group,sub),active=allowed.includes(role)?role:allowed.length===1?allowed[0]:"",available=active?(roles[active]?.[1]||[]):[];
 let minLevel=0,maxLevel=999,jobs=[];
 if(allowed.length){
  const level=(v,d)=>{if(v==="")return d;const n=Number(v);if(!Number.isInteger(n)||n<1||n>999)throw Error("Invalid level");return n;};
  minLevel=level(from,0);maxLevel=level(to,999);if(minLevel>maxLevel)throw Error("Invalid level range");
  if(available.includes(job))jobs=[job];else if(active&&!(chosen&&["weapons","tools"].includes(group.key)))jobs=available;
 }
 return {categories,jobs,minLevel,maxLevel,folded:folded(name),terms:[...new Set(words(name).map(folded).filter(Boolean))]};
}
export async function createMarketSession(client){
 const finder=await createFinderSession(client),version=finder.datasetVersion;
 async function read(name,p){const r=await client.query(name,p,version);if(r.datasetVersion!==version||!Array.isArray(r.rows))throw Error("Invalid Market response");return r.rows;}
 async function topology(kind){const out=[];for(let offset=0;offset<=10000;offset+=500){const rows=await read("marketTopology",{kind,offset,limit:500});if(rows.length>500)throw Error("Invalid Market page");out.push(...rows.map(r=>JSON.parse(r.payload)));if(rows.length<500)return out;}throw Error("Market topology too large");}
 return {datasetVersion:version,
  async search(filters={}, {limit=30,offset=0}={}){
   const rows=await read("marketCatalogue",{...marketFilters(filters),limit,offset});
   if(rows.length>limit)throw Error("Invalid Market page");
   return rows.map(r=>{
    const icon=r.icon?"ui/icon/"+String(Math.floor(r.icon/1000)*1000).padStart(6,"0")+"/"+String(r.icon).padStart(6,"0")+".tex":"";
    return {row_id:r.id,fields:{Name:r.name,Icon:{path:icon,path_hr1:icon?icon.replace(".tex","_hr1.tex"):""},IsUntradable:!!r.untradable},marketable:!!r.marketable,mog:r.mog===null?null:!!r.mog};
   });
  },
  item:id=>finder.item(id),
  async topology(){const [worlds,centers]=await Promise.all([topology("worlds"),topology("data-centers")]);if(!worlds.length||!centers.length||!worlds.every(x=>Number.isInteger(Number(x.id))&&typeof x.name==="string")||!centers.every(x=>typeof x.name==="string"&&Array.isArray(x.worlds)))throw Error("Invalid Market topology");return {worlds,centers};}
 };
}
