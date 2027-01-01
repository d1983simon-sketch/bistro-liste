const min=s=>{const m=/^(\d{1,2})[:.](\d\d)$/.exec(s||'');return m&&+m[1]<25&&+m[2]<60?+m[1]*60+ +m[2]:null};
function dauer(z){if(!z)return 0;const a=min(z.von),b=min(z.bis);if(a==null||b==null)return 0;return Math.max(0,(b-a+1440)%1440-(+z.pause||0))}
const stunden=d=>d?.status==='krank'||d?.status==='urlaub'?Math.round((+d.gut||0)*60):d?.status==='frei'?0:dauer(d?.ist);
const hm=m=>(m<0?'−':'')+Math.floor(Math.abs(m)/60)+':'+String(Math.abs(m)%60).padStart(2,'0')+' h';
function bilanz(days,monat,soll){const je={};for(const[k,d]of Object.entries(days)){const m=stunden(d);if(m)je[k.slice(0,7)]=(je[k.slice(0,7)]||0)+m}
const ist=je[monat]||0,gesamt=Object.values(je).reduce((a,b)=>a+b,0),s=(+soll||0)*60;
return{ist,gesamt,diff:s?ist-s:null,saldo:s?gesamt-s*Object.keys(je).length:null}}
// Kalenderwoche nach ISO 8601: der Donnerstag bestimmt das Jahr
function kw(d){const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));t.setUTCDate(t.getUTCDate()+4-(t.getUTCDay()||7));return Math.ceil(((t-Date.UTC(t.getUTCFullYear(),0,1))/864e5+1)/7)}
// Vergleicht zwei Stände; gelöscht wird dabei nie etwas
function abgleich(hier,dort){const neu=[],anders=[];for(const k in dort){if(!(k in hier))neu.push(k);else if(JSON.stringify(hier[k])!==JSON.stringify(dort[k]))anders.push(k)}return{neu,anders}}
if(typeof module!=='undefined')module.exports={dauer,stunden,hm,bilanz,kw,abgleich};
