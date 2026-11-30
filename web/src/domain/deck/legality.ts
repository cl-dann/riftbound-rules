/* Az aktuális deck és a legalitás ellenőrzése (Core Rules 103). (a korábbi legacy/core.ts része, S15) */
import { BF, banDate } from '../data/store';
import { norm } from '../text/norm';
import type { Card } from '../data/schema';
import type { CardRow, DeckCheck, DeckSection } from './types';
import { secKind, type SecKind } from './sections';
export let DECK: DeckSection[]=[];
export const setDeck=(d: DeckSection[])=>{DECK=d;};
const secOf=(k: SecKind)=>DECK.filter(s=>secKind(s.name)===k).flatMap(s=>s.rows.filter((r): r is CardRow=>!!r.card));
const isTok=(c: Card)=>(c.st||[]).includes('Token');
/** A lap neve, tokennél jelöléssel (185: a token nem kártya, nem lehet a deckben). */
const tokName=(c: Card)=>c.n+(isTok(c)?' (token)':'');
/** Lapnév szerinti darabszám (az alias és a nyomatjelölés ugyanarra a lapra mutat, 103.3.b). */
/** A lap szövege engedi, hogy névenként 3-nál több legyen (Spiderling: "Your deck can have any number of cards named Spiderling."):
    a Golden Rule szerint a lap szövege felülírja a 103.3.b-t (002). */
export const anyCopies=(c: Card)=>{const m=/Your deck can have any number of cards named ([^.\n]+)\./i.exec(c.txt||'');return !!m&&norm(m[1])===norm(c.n);};
const countBy=(a: CardRow[])=>{const m=new Map<Card, number>();a.forEach(r=>m.set(r.card,(m.get(r.card)||0)+r.qty));return m;};
export function checkDeck(){
  const L=secOf('legend'),CH=secOf('champion'),M=secOf('main'),B=secOf('battlefield'),RN=secOf('rune'),SB=secOf('side');
  const sum=(a: CardRow[])=>a.reduce((x,r)=>x+r.qty,0);const out: DeckCheck[]=[];
  const add=(ok: unknown,rule: string,txt: string)=>out.push([ok,rule,txt]);
  const leg=L.length?L[0].card:null;
  add(sum(L)===1&&leg&&leg.t==='Legend','103.2','Pontosan 1 Champion Legend kell. A listában: '+sum(L)+'.');
  if(!leg||leg.t!=='Legend')return out;
  const id=leg.d||[];
  const ch=CH.length?CH[0].card:null;
  const chSig=CH.filter(r=>(r.card.st||[]).includes('Signature'));
  add(sum(CH)===1&&ch&&ch.t==='Unit'&&(ch.st||[]).includes('Champion'),'103.3.a','Pontosan 1 Chosen Champion kell, és Champion unitnak kell lennie.'+(chSig.length?' A Signature lap nem Champion unit, nem kerülhet a Champion zónába (103.3.d.3): '+chSig.map(r=>r.card.n).join(', ')+'.':''));
  if(ch&&leg.ch)add((ch.tg||[]).includes(leg.ch),'103.3.a.2','A Chosen Champion tagje egyezzen a legend Champion tagjével ('+leg.ch+').');
  const main=M.concat(CH);const n=sum(main);
  add(n>=40,'103.3','A Main Deck legalább 40 lap, a Chosen Championnel együtt. Most: '+n+'.');
  const wrong=main.filter(r=>!['Unit','Gear','Spell'].includes(r.card.t)||isTok(r.card));
  add(!wrong.length,'103.3','A Main Deckben csak Unit, Gear és Spell lehet.'+(wrong.length?' Nem odavaló: '+[...new Set(wrong.map(r=>tokName(r.card)))].join(', ')+'.':''));
  const cnt=countBy(main);
  const over=[...cnt].filter(([c,k])=>k>3&&!anyCopies(c)),free=[...cnt].filter(([c,k])=>k>3&&anyCopies(c));
  add(!over.length,'103.3.b','Azonos nevű lapból legfeljebb 3 lehet, a Chosen Championt is beleszámolva.'+(over.length?' Túllépi: '+over.map(([c,k])=>c.n+' ('+k+')').join(', ')+'.':'')+(free.length?' A lap szövege szerint bármennyi lehet (002, Golden Rule): '+free.map(([c,k])=>c.n+' ('+k+')').join(', ')+'.':''));
  const uq=[...cnt].filter(([c,k])=>/\[Unique\]/.test(c.txt||'')&&k>1).map(([c])=>c);
  if(main.some(r=>/\[Unique\]/.test(r.card.txt||'')))add(!uq.length,'825.3.a','[Unique] lapból csak 1 példány lehet.'+(uq.length?' Túllépi: '+uq.map(c=>c.n).join(', ')+'.':''));
  const offDom=(a: CardRow[])=>[...new Set<Card>(a.map(r=>r.card))].filter(c=>(c.d||[]).some(d=>!id.includes(d)));
  const od=offDom(main);
  add(!od.length,'103.2.b','Minden lap domainje a legend Domain Identity-jén ('+id.join(' + ')+') belül legyen.'+(od.length?' Kilóg: '+od.map(c=>c.n+' ('+c.d.join('+')+')').join(', ')+'.':''));
  const sig=main.filter(r=>(r.card.st||[]).includes('Signature'));const sn=sum(sig);
  add(sn<=3,'103.3.d.1','Összesen legfeljebb 3 Signature lap lehet. Most: '+sn+'.');
  if(sig.length&&leg.ch){const lch=leg.ch;const bad=[...new Set(sig.filter(r=>!(r.card.tg||[]).includes(lch)).map(r=>r.card.n))];add(!bad.length,'103.3.d.2','Minden Signature lap a legend Champion tagjét ('+leg.ch+') viselje.'+(bad.length?' Nem egyezik: '+bad.join(', ')+'.':''));}
  const rn=sum(RN);const rw=[...new Set(RN.filter(r=>r.card.t!=='Rune'||isTok(r.card)).map(r=>tokName(r.card)))];
  add(rn===12&&!rw.length,'103.4.a','A Rune Deck pontosan 12 rune. Most: '+rn+'.'+(rw.length?' Nem rune: '+rw.join(', ')+'.':''));
  const ro=offDom(RN);
  add(!ro.length,'103.4.a.1','A rune-ok a legend Domain Identity-jén belül legyenek.'+(ro.length?' Kilóg: '+ro.map(c=>c.n).join(', ')+'.':''));
  const bn=sum(B);const bw=[...new Set(B.filter(r=>r.card.t!=='Battlefield'||isTok(r.card)).map(r=>tokName(r.card)))];
  add(bn===3&&!bw.length,'487.4.a','1v1 (Duel) módban 3 Battlefield kell, ebből egy kerül játékba (487.5). Most: '+bn+'. Más módban a szám eltér (103.5.a).'+(bw.length?' Nem Battlefield lap (a token nem kártya, 185): '+bw.join(', ')+'.':''));
  const bd=[...countBy(B)].filter(([,k])=>k>1);
  add(!bd.length,'103.5.c','Azonos nevű Battlefieldből csak egy lehet.'+(bd.length?' Többször: '+bd.map(([c,k])=>c.n+' ('+k+')').join(', ')+'.':''));
  const all=main.concat(B,RN,SB,L);
  const ban=all.filter(r=>r.card.ban===1);
  add(!ban.length,'103.3.e','Tiltott lap nem lehet a deckben (érvényes ban lista: '+banDate()+').'+(ban.length?' Tiltott: '+[...new Set(ban.map(r=>r.card.n))].join(', ')+'.':''));
  const fut=all.filter(r=>r.card.banf&&!r.card.ban);
  if(fut.length)out.push([null,'103.3.e','Figyelem: '+BF.from+'-tól tiltott lesz: '+[...new Set(fut.map(r=>r.card.n))].join(', ')+'. A deck addig legális, utána ezeket cserélni kell.']);
  if(SB.length){const o2=[...countBy(main.concat(SB))].filter(([c,k])=>k>3&&!anyCopies(c));
    out.push([null,'','Sideboard: '+sum(SB)+' lap. A sideboard méretét és a példányszám-limit számítását a Tournament Rules szabályozza, azt ez az oldal nem ellenőrzi.'+(o2.length?' Main Deck és Sideboard együtt 3-nál több: '+o2.map(([c,k])=>c.n+' ('+k+')').join(', ')+'.':'')]);}
  return out;
}
