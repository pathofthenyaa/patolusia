/* Shared name search: punctuation separates API terms; local matching also accepts joined words. */
const FFXIVSearch=(()=>{
 const words=value=>String(value??"").normalize("NFC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu)||[];
 const folded=value=>String(value??"").normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]+/gu,"");
 function clauses(value){return [...new Set(words(value))].map(term=>'+Name~"'+term+'"').join(" ");}
 function matches(value,query){const q=folded(query);if(!q)return true;const n=folded(value);return n.includes(q)||words(query).every(term=>n.includes(folded(term)));}
 return Object.freeze({words,folded,clauses,matches});
})();
