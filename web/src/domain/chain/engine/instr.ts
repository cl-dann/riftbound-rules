/* Egy utasítás végrehajtása a resolve-kor: feltételek, linked instructions, célpontok, zónák és műveletek (a resolveItem0 lépései) */
import type { ChainItem, EngineCtx } from './ctx';
import { esc } from '../../text/norm';
import { vsCard } from '../../data/store';
import { OV_LBL, allScope } from '../actions';
import { COSTVAR, costCheck, costCondOf, printedCost } from '../cost';
import { effOf, numOf, phrasesTxt, triggersOf } from '../parser';
import { type ZoneRef, zoneCheck, zoneRefOf } from '../zones';
import { TOKEN_RE } from '../text';
import { ALT2, art, Art, other, WHO, WHOC, costMark } from './labels';

/** "If it's a unit, play it here" (Ava Achiever, Rek'Sai, Swarm Queen): a hatásból kijátszott unit helye. */
/* a token created "here" (Corina Veraza): the place is the source's location at execution; a source off the board has none (359.3.f.2, 359.3.e.12 EX) */
const HERE_TOKEN=(t:string)=>{const m=TOKEN_RE.exec(t);return !!m&&/\bhere\b/i.test(m[8]||'')&&!/\bthere\b/i.test(m[8]||'');};
const EACH_THERE=/\band (\d+) to each other enemy unit there\b/i;
const HERE_NEXT=/^if it(?:'s| is) a unit, (?:you may )?play it here\b/i;
/** Hatásból kijátszott lap költségsora (csak a riport HTML-jében, a szöveges sorban nem): nyomtatott Energy, Legion (812.1.b.1, 812.1.c),
    a hatás "reducing its cost by [N]" csökkentése; 0 alá nem mehet (356.6). Csökkentés nélkül üres. */
const fxCost=(X:EngineCtx,pc:{e?:number|null;p?:number|null;txt?:string|null},t:string,pl:string,j:number,srcName:string)=>{if(pc.e==null)return '';
  const red=/\breducing its cost by \[(\d+)\]/i.exec(t);const lg=/\[Legion\][^.]*?\bI cost \[(\d+)\] less/i.exec(pc.txt||'');const lgOn=!!lg&&(X.playedBefore(pl,j+1).size>0||+X.PSv(pl,'played')>0);
  if(!red&&!lgOn)return '';let v=+pc.e;const seg=[String(v)];if(lgOn){v-=+lg![1];seg.push('- '+lg![1]+' (Legion)');}if(red){v-=+red[1];seg.push('- '+red[1]+' ('+srcName+')');}
  return costMark('Költség: '+seg.join(' ')+' = '+Math.max(0,v)+' Energy'+(v<0?' (0 alá nem mehet, 356.6)':'')+(pc.p?', és '+pc.p+' Power':'')+'.');};
export function installInstr(X: EngineCtx) {
  /** Egy utasítás: bizonytalan felismerés, "instead" (369.1), feltételek (135.2.b), reflexív trigger (388), előkészítő műveletek, linked instructions (359.3.e.14). */
  X.resolveInstr=(R,x,xi)=>{const {it,s,srcName,INS,parts,refs,tgOut,mtT}=R;
      if(it.mayNo&&/^(?:then,? )?you may\b/i.test(x.t)&&!it.mayDone){it.mayDone=true;x.st='skipped';x.ref='355.18';x.why='a játékos nem él vele (a lépésnél beállítva)';parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');return;}
      const dir=x.dir;const lk=x.lk;const prev=lk?R.lastT:null;
      if(x.basedOn){const v=it.basedVal?it.basedVal[x.basedOn.xi]:null;if(v==null||String(v).toLowerCase()!==x.basedOn.key){x.st='skipped';x.why='a döntő érték ('+(v==null||v==='x'?'egyik pont sem':String(v))+') nem ezt a pontot választja';return;}
        x.tis.forEach((ti:number)=>{if(it.tg[ti])return;const o=X.legalOpts(it,it.list[ti],ti);if(o.length){it.tg[ti]=o[0];parts.push('"'+esc(x.t)+'": célpont az első legális választás: '+esc(X.nm(o[0]))+(o.length>1?' (választható helyette: '+o.slice(1,6).map((q)=>esc(X.nm(q))).join(', ')+')':'')+'.');}});}
      // "It becomes a copy ... Give it [Temporary]": az "it" az előző mondat alanya, a másolattá vált token (levezetés a lapszövegből)
      if(R.copied&&R.copied.length&&lk&&!x.tis.length&&/^give (?:it|them)\b/i.test(x.t)){R.copied.forEach((id)=>X.applyTo(id,Object.assign({t:x.t},x.act),it,parts,refs));x.st='executed';x.why='az "it" a másolattá vált token';return;}
      if(x.det.unsure&&!x.manual){parts.push('<span class="cbuns">bizonytalan</span> "'+esc(x.t)+'": '+esc(x.det.unsure)+'.');R.fl=Math.max(R.fl,1);}
      if(x.act.alt){x.st=x.altUsed?'executed':'skipped';/* a [Level N] condition is an XP threshold (824.1.b.1), inactive below it (824.1.d) */x.ref=/^\[Level \d+\]/i.test(x.t)||/\[Level \d+\]/i.test(x.act.cond!.t||'')?'824.1.b.1, 824.1.d':'369.1';x.why='a feltétel ("'+x.act.cond!.t+'") '+(x.altUsed?'teljesül':'nem teljesül')+' '+X.condSrc(x.act.cond!)+(x.altUsed?', ezért ez hajtódik végre az előző utasítás helyett':', ezért az eredeti utasítás marad');
        parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');if(x.act.cond!.how==='hidden'&&x.act.cond!.from==='default')R.fl=Math.max(R.fl,1);return;}
      const cf=/^if you played this from your hand\b/i.test(x.t)?(it.from||'hand')==='hand':/^if you paid the additional cost\b/i.test(x.t)?!!(s&&s.addc):null;
      if(cf===false){x.st='skipped';x.ref='135.2.b.7';x.why='a feltétel ("'+x.t.split(',')[0]+'") nem teljesül, a resolve-kor ellenőrizve';return;}
      if(xi>0&&(INS[xi-1].act.otherwise||INS[xi-1].act.cond)&&INS[xi-1].st==='skipped'&&/^[a-z]/.test(x.t)){x.st='skipped';x.ref=INS[xi-1].ref;x.why=INS[xi-1].act.otherwise?'az "Otherwise" ág folytatása (" and "), az ág nem hajtódik végre':'az előző feltételes utasítás folytatása (", " vagy " and "), a feltétel nem teljesül';parts.push('"'+esc(x.t)+'": '+x.why+'.');return;}
      if(x.act.otherwise){const pc=INS.slice(0,xi).reverse().find((y)=>y.act.cond&&!y.act.otherwise&&y.cv!=null);
        if(pc&&pc.cv===true){x.st='skipped';x.ref='135.2.b.5.a';x.why='az előző feltétel ("'+pc.act.cond!.t+'") teljesült, ezért az "Otherwise" ág nem hajtódik végre';parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');return;}
        if(pc)parts.push('"'+esc(x.t)+'": az előző feltétel ("'+esc(pc.act.cond!.t)+'") nem teljesült, ezért az "Otherwise" ág hajtódik végre.');}
      const cd=x.act.cond;if(cd&&cd.how!=='known'&&!(prev&&prev.st==='ignored')){const tv=R.lastT?R.lastT.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]):null;const cv=X.evalCond(cd,it,s,xi,tv);x.cv=cv===null?true:cv;
        if(cd.how==='open'){R.fl=2;parts.push('<span class="cbuns">nyitott kérdés</span> ('+esc(cd.refs||'')+')'+ALT2('ha a feltétel teljesül, "'+esc(x.t)+'" végrehajtódik.','ha nem teljesül, az utasítás és a hozzá kötött folytatás elmarad.'));}
        if(cd.from==='zone'||cd.from==='zone2'||cd.from==='lk'){parts.push('"'+esc(x.t)+'": a feltétel ("'+esc(cd.t)+'") '+(cv?'teljesül':'nem teljesül')+' '+X.condSrc(cd)+'.');if(cd.tie){R.fl=2;parts.push('<span class="cbuns">nyitott kérdés</span>'+ALT2('egyenlő költségnél mindkét lap "a legalacsonyabb", a feltétel teljesül, a lapot húzod (az elemzés ezzel számol).','egyenlő költségnél nincs legalacsonyabb, a feltétel nem teljesül, nem húzol.'));}}
        const zs=cd.from==='zone'||cd.from==='zone2'||cd.from==='lk';
        if(cv===false){x.st='skipped';x.why='a feltétel ("'+cd.t+'") nem teljesül '+X.condSrc(cd);if(!zs)parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');if(cd.how==='hidden'&&cd.from==='default')R.fl=Math.max(R.fl,1);return;}
        if(cv==null){parts.push('"'+esc(x.t)+'": a feltétel ("'+esc(cd.t)+'") az adott helyzetben nem értékelhető ki (nincs hozzá célpont vagy forrás); az elemzés teljesültnek veszi.');R.fl=Math.max(R.fl,1);}
        else if(!zs)parts.push('"'+esc(x.t)+'": a feltétel ("'+esc(cd.t)+'") teljesül '+esc(X.condSrc(cd))+'.');}
      /* a choice inside an inline "do this:" body (Forgotten Relic, Ivern, Nurturer, LeBlanc, Deceiver) is made when the reflexive trigger
         is finalized, from the situation after the earlier instructions, not on play (355.5.b, 388); without a legal choice the trigger
         leaves the chain (403.4) */
      const rxB=x.act.k!=='reflex'&&!x.tis.length?/\bdo this:\s*(.+)$/i.exec(x.t):null;const rxL=rxB?phrasesTxt(rxB[1]):[];
      if(rxL.length&&!(prev&&prev.st==='ignored')){const made=(R.made||[]).filter((v:string)=>X.onB(v));
        const rn=srcName.replace(/ triggere$/,'')+' reflexív triggere';const tr:ChainItem=Object.assign({},it,{label:rn,name:rn,list:rxL,tg:[],rxSelf:made.length?made[0]:null});
        const tt=X.autoTg(tr);refs.push('388','355.5.b');
        if(rxL.some((p,ti)=>!p.opt&&!tr.tg[ti])){x.st='negated';x.ref='388, 403.4';x.why='a reflexív trigger választásához nincs legális lehetőség, ezért lekerül a chainről (403.4)';refs.push('403.4');
          parts.push('"'+esc(x.t)+'": reflexív trigger, a választás a finalizáláskor, az előző utasítások utáni helyzetből történik (355.5.b); nincs legális választás, ezért a trigger választás nélkül lekerül a chainről (403.4; ez nem counter).');return;}
        const base=it.list.length;it.list=it.list.concat(rxL);rxL.forEach((_p,k)=>{it.tg[base+k]=tr.tg[k]||'';x.tis.push(base+k);});
        parts.push('"'+esc(x.t)+'": reflexív trigger, a választás a finalizáláskor, az előző utasítások utáni helyzetből történik, nem a lap vagy a fő trigger célpontjaival együtt (355.5.b)'+(tt?'; '+tt:'.'));}
      if(x.act.k==='reflex'&&!(prev&&prev.st==='ignored')&&!(prev&&prev.st==='negated'&&dir)){x.st='executed';x.ref='388';
        let times=1;const tm=/do this (\w+) times/i.exec(x.t);if(tm)times=numOf(tm[1]);
        if(/for each unit this kills/i.test(x.t)){times=(it.hit||[]).filter((v:string)=>X.lethal(v)||X.O[v].zone==='trash').length;x.why='reflexív trigger, annyiszor kerül a chainre, ahány unitot ez megölt ('+times+'; a lethal damage-es unitok a következő cleanupban halnak meg, 429.5.c)';}
        else x.why='reflexív trigger ("do this"), külön chain elemként kerül a chainre (388.1)';
        if(x.act.cond&&x.act.cond.how!=='known'){const tv=R.lastT?R.lastT.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]):null;const cv=X.evalCond(x.act.cond,it,s,xi,tv);if(cv===false){times=0;x.why='a reflexív trigger feltétele nem teljesül';}}
        /* "Then do this: Choose another enemy unit at its destination." (Dragon's Rage): the choice is made when the trigger is finalized,
           from the situation after the move (355.5.b); without a legal choice the trigger leaves the chain (403.4) */
        if(times===1&&/^choose\b[^.]*\bat its destination\b/i.test(x.act.body||'')){const body=x.act.body!;
          const mv=prev?prev.tis.map((ti:number)=>it.tg[ti]).find(Boolean)||null:null;
          const dest=!mv?null:it.dest?it.dest:it.destAt&&it.destAt[mv]!==undefined?it.destAt[mv]:X.onB(mv)?X.O[mv].loc!:null;
          const tr:ChainItem={kind:'auto',label:srcName+' reflexív triggere',name:srcName+' reflexív triggere',src:it.src,pl:it.pl,eff:body,why:'do this',list:phrasesTxt(body),tg:[],from:it.from,loc:it.loc,perm:false,selfObj:it.selfObj||it.objId||undefined,fxCard:it.fxCard||(it.kind==='step'&&s&&s.c?s.c:undefined),rxWith:mv,rxDest:dest};
          const tt=X.autoTg(tr);refs.push('388','355.5.b');
          if(tr.list.some((p,ti)=>!p.opt&&!tr.tg[ti])){x.st='negated';x.ref='388, 403.4';x.why='a reflexív trigger a chainre kerül, de a választásához nincs legális lehetőség, ezért lekerül (403.4)';refs.push('403.4');
            parts.push('Reflexív trigger: "'+esc(body)+'" a chainre kerül, a választás a finalizáláskor, a mozgatás utáni helyzetből történik (355.5.b). '+(prev&&prev.st==='negated'?'A mozgatás nem történt meg (Negated); a célhelyen ('+(dest?esc(X.locLabel(dest)):'nem ismert')+') nincs másik enemy unit':'A célhelyen ('+(dest?esc(X.locLabel(dest)):'nem ismert')+') nincs másik enemy unit')+', ezért a trigger választás nélkül lekerül a chainről (403.4; ez nem counter).');
            X.story.push(Art(srcName)+' reflexív triggere lekerül a chainről, mert a célhelyen nincs másik enemy unit.');return;}
          X.pushTrig(tr);parts.push('Reflexív trigger: "'+esc(body)+'" a chainre kerül, a választás a finalizáláskor, a mozgatás utáni helyzetből történik (355.5.b)'+(tt?'; '+tt:'.')+' Ez után resolve-ol (388, 388.1).');return;}
        for(let q=0;q<times;q++)X.pushTrig({kind:'auto',label:srcName+' reflexív triggere',name:srcName+' reflexív triggere',src:it.src,pl:it.pl,eff:x.act.body!,why:'do this',list:x.tis.map((ti:number)=>it.list[ti]),tg:x.tis.map((ti:number)=>it.tg[ti]),from:it.from,loc:it.loc,perm:false,selfObj:it.selfObj||it.objId||undefined,fxCard:it.fxCard||(it.kind==='step'&&s&&s.c?s.c:undefined)});
        parts.push('Reflexív trigger: "'+esc(x.act.body)+'"'+(times!==1?' ('+times+' alkalommal)':'')+' a chainre kerül, és ez után resolve-ol (388, 388.1).');refs.push('388');if(x.tis.length)R.lastT=x;return;}
      if(x.act.field)x.act.fv=s&&s.hv&&s.hv[xi]!=null&&s.hv[xi]!==''?s.hv[xi]:x.act.field.def;
      /* az eldobott lap a pályás építőben kiválasztva: a rejtett adat helyett a lap tényleges értéke */
      if(x.act.field&&x.act.hidden&&/eldobott lap/i.test(x.act.field.label||'')&&it.zDisc&&X.O[it.zDisc]&&!(s&&s.hv&&s.hv[xi]!=null&&s.hv[xi]!=='')){const dc=X.O[it.zDisc].card!;x.act=Object.assign({},x.act,{fv:x.act.field.type==='num'?(dc.e!=null&&(dc.e as unknown)!==''?+dc.e:0):String(dc.t).toLowerCase()});parts.push('Az eldobott lap: '+esc(dc.n)+' ('+(x.act.field!.type==='num'?'Energy költség '+x.act.fv:dc.t)+'), a kézből kiválasztva.');}
      /* a pályás építőben megadott lapokból számolt érték a rejtett adat mezője helyett (ha a mező nincs kézzel kitöltve) */
      const hvSet=!!(s&&s.hv&&s.hv[xi]!=null&&s.hv[xi]!=='');
      if(!hvSet&&x.act.field&&/for each card with \[Hidden\] revealed this way/i.test(x.t)&&it.zLook&&it.zLook.length){const n=it.zLook.filter((id:string)=>X.O[id]&&X.O[id].card&&/\[Hidden\]/.test(X.O[id].card!.txt||'')).length;x.act=Object.assign({},x.act,{fv:n,fvWhy:'a felfedett lapokból számolva'});parts.push('A felfedett lapok ('+it.zLook.map((id:string)=>esc(X.O[id].name)).join(', ')+'; a pályás építőben megadva, 128.5) közül '+n+' [Hidden] lap'+(n?': '+it.zLook.filter((id:string)=>X.O[id]&&X.O[id].card&&/\[Hidden\]/.test(X.O[id].card!.txt||'')).map((id:string)=>esc(X.O[id].name)).join(', '):'')+'.');refs.push('128.5');}
      if(!hvSet&&x.act.field&&/burned card's Might/i.test(x.t)&&it.zBurn){const b=it.zBurn.map((id:string)=>X.O[id]).find((o)=>o&&o.card&&o.card.t==='Unit');
        if(!b){x.st='skipped';x.ref='388';x.why='az égetett lap ('+(it.zBurn.map((id:string)=>X.O[id]?X.O[id].name:id).join(', ')||'nincs')+') nem unit, ezért a reflexív hatás nem jön létre';parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');return;}
        x.act=Object.assign({},x.act,{fv:b.card!.m!=null?+b.card!.m:0,fvWhy:'az égetett unit Mightja'});parts.push('Az égetett unit: '+esc(b.name)+', Mightja '+x.act.fv+' (a pályás építőben megadott felső lap).');}
      if(/^they guess a card type\b/i.test(x.t)&&s&&s.hv&&s.hv[xi])it.zGuess=String(s.hv[xi]);
      if(!hvSet&&x.act.field&&/\bbased on its domain\b/i.test(x.t)&&it.zRuneD){const map:Record<string,string>={Fury:'R',Mind:'B',Order:'Y'};x.act=Object.assign({},x.act,{fv:map[it.zRuneD]||'x'});parts.push('A felfedett rune domainje: '+esc(it.zRuneD)+' (a pályás építőben megadott Rune Deck).');}
      if(x.act.fromPrev&&prev){const pv=prev.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]);x.act=Object.assign({},x.act,{fv:pv&&X.O[pv].card&&X.O[pv].card.e!=null?+X.O[pv].card.e:0});if(pv)parts.push(esc(X.O[pv].name)+' Energy költsége: '+x.act.fv+'.');}
      if(x.act.k==='attachOrDetach')x.act=Object.assign({},x.act,{k:(x.act.fv||'detach') as string});
      if(x.act.k==='might'&&x.act.onlyThere)x.act=Object.assign({},x.act,{k:'mightOnlyThere'});
      if(x.act.k==='raiseTo'&&prev)it.raiseBase=prev.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]&&X.O[v].zone==='board')||null;
      if(x.act.k==='payChoice'){x.st=x.act.fv==='1'?'executed':'skipped';x.why=x.act.fv==='1'?'kifizetve':'nem fizette ki (a lapnál állítható, alap: nem)';it.paid=x.act.fv==='1';parts.push('"'+esc(x.t)+'": '+x.why+'.');return;}
      if(x.act.k==='counterOtherwise'){const tv=INS.slice(0,xi).flatMap((y)=>y.tis).map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]&&X.O[v].type==='spell');
        if(it.paid){x.st='skipped';x.why='a költséget kifizette, ezért nincs counter';parts.push('"'+esc(x.t)+'": '+x.why+'.');return;}
        if(tv&&X.O[tv].zone==='chain'&&X.O[tv].card&&/\bthis can't be countered\b/i.test(X.O[tv].card!.txt||'')){x.st='negated';x.ref='054.1';x.why='a spell nem counterelhető (a lap szövege tiltja)';parts.push(esc(X.O[tv].name)+' nem counterelhető (054.1).');refs.push('054.1');}
        else if(tv&&X.O[tv].zone==='chain'){X.O[tv].zone='countered';X.EV.push({k:'counter',id:tv,name:X.O[tv].name});parts.push(esc(X.O[tv].name)+' counterelve (426.1).');refs.push('426.1');x.st='executed';}else{x.st='ignored';x.ref='359.3.e.6';x.why='a spell már nincs a chainen';}return;}
      /* "attach ... to it": the unit stays the subject, so a later "that unit" refers to it, not to the Equipment (Relentless Pursuit) */
      if((x.act.k==='attach2'||x.act.k==='attachTo')&&!(prev&&prev.st==='ignored')){const own=x.tis.map((ti:number)=>it.tg[ti]).filter(Boolean);const pv=prev?prev.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]&&X.O[v].type==='unit'&&X.O[v].zone==='board'):null;
        const G=own.map((v:string)=>X.O[v]).find((o)=>o&&o.type==='gear'&&o.zone==='board');const U=x.act.k==='attach2'?own.map((v:string)=>X.O[v]).find((o)=>o&&o.type==='unit'&&o.zone==='board'):(pv?X.O[pv]:null);
        x.tis.forEach((ti:number)=>{if(it.tg[ti]){R.tot++;R.legal++;tgOut[ti]='ok';mtT.push({n:X.O[it.tg[ti]].name,ok:true});}});
        if(!G||!U){x.st=G||own.length?'ignored':'executed';x.why=G?'nincs érvényes unit':'nincs választott Equipment';parts.push('"'+esc(x.t)+'": '+x.why+'.');R.lastT=x.act.k==='attachTo'&&prev?prev:x;return;}
        if(G.on===U.id){x.st='negated';x.ref='359.3.e.6';x.why='már ezen a uniton van (435.1.g)';parts.push(esc(G.name)+' már '+esc(U.name)+' lapon van (435.1.g).');R.lastT=x.act.k==='attachTo'&&prev?prev:x;return;}
        const from=G.on;G.on=U.id;G.loc=U.loc;X.EV.push({k:'attach',id:G.id,name:G.name,to:U.id});parts.push(esc(G.name)+' csatolva: '+esc(U.name)+(from&&X.O[from]?' (leválik '+esc(X.O[from].name)+' lapról, 435.1.f)':'')+' (435).');refs.push('435');x.st='executed';R.lastT=x.act.k==='attachTo'&&prev?prev:x;return;}
      if(x.act.k==='mightFromSpell'&&prev){const pts=prev.tis.map((ti:number)=>it.tg[ti]).filter(Boolean);const U=pts.map((v:string)=>X.O[v]).find((o)=>o&&o.type==='unit'&&o.zone==='board');const SP=pts.map((v:string)=>X.O[v]).find((o)=>o&&o.type==='spell');
        if(!U||!SP){x.st='ignored';x.ref='359.3.e.14.a';x.why='a unit vagy a spell nem érvényes';return;}const n=+(SP.card&&SP.card.e||0);const b0=X.mightOf(U.id);U.mods!.push({n});X.EV.push({k:'might',id:U.id,name:U.name,from:b0,to:X.mightOf(U.id)});parts.push(esc(U.name)+' +'+n+' Might ('+esc(SP.name)+' nyomtatott Energy költsége, 206).');x.st='executed';return;}
      /* "It deals damage equal to its Might" (Last Breath): the Might of the linked object of the earlier instruction (359.3.e.14) */
      if(x.act.k==='dmgM'&&x.act.who==='linked')it.mSrc=prev?prev.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]&&X.O[v].zone==='board')||null:null;
      if(x.act.k==='dmgKw'&&x.act.who==='linked'&&prev)it.kwSrc=prev.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]&&X.O[v].zone==='board')||null;
      if(x.act.k==='swapMight'&&x.tis.length===2&&!(prev&&prev.st==='ignored')){const vs=x.tis.map((ti:number)=>it.tg[ti]);
        const bad=x.tis.filter((ti:number)=>!it.tg[ti]||X.tgWhy(it,it.list[ti],it.tg[ti],ti,'res').length);x.tis.forEach((ti:number)=>{if(it.tg[ti]){R.tot++;if(!bad.includes(ti)){R.legal++;tgOut[ti]='ok';mtT.push({n:X.O[it.tg[ti]].name,ok:true});}else{tgOut[ti]='ign';mtT.push({n:X.O[it.tg[ti]].name,ok:false,why:'illegális célpont'});}}});
        if(bad.length){x.st='ignored';x.ref='359.3.e.6';x.why='a két unit közül legalább egy illegális célpont';R.lastT=x;return;}
        const m1=X.mightOf(vs[0]),m2=X.mightOf(vs[1]);if(m1==null||m2==null){x.st='ignored';x.ref='359.3.e.12';x.why='a Might nem ismert';R.lastT=x;return;}
        X.O[vs[0]].mods!.push({n:m2-m1});X.O[vs[1]].mods!.push({n:m1-m2});X.EV.push({k:'might',id:vs[0],name:X.O[vs[0]].name,from:m1,to:m2});X.EV.push({k:'might',id:vs[1],name:X.O[vs[1]].name,from:m2,to:m1});
        parts.push(esc(X.O[vs[0]].name)+' és '+esc(X.O[vs[1]].name)+' Mightja felcserélődik ebben a körben: '+m1+' ↔ '+m2+' (434.1).');refs.push('434.1');x.st='executed';R.lastT=x;return;}
      if(x.act.split&&x.tis.length&&!(prev&&prev.st==='ignored')){X.tot0.n=0;X.legal0.n=0;X.splitRun(x,prev);R.tot+=X.tot0.n;R.legal+=X.legal0.n;R.lastT=x;return;}
      if(prev&&(prev.st==='ignored')){x.st='ignored';x.ref='359.3.e.14.a';x.why='linked instruction, a korábbi utasítás Ignored lett, ezért ez is Ignored';
        if(x.act.split&&x.act.k==='dmgM'){x.ref='359.3.e.12, 359.3.e.14.a';x.why='a szétosztandó damage a kiválasztott unit Mightja, de az a unit már nem érvényes célpont, így a Mightja null (359.3.e.12); az erre épülő utasítás Ignored';}
        x.tis.forEach((ti:number)=>{const v=it.tg[ti];if(v){R.tot++;tgOut[ti]='ign';mtT.push({n:X.nm(v),ok:false,skip:true,why:'a linked instruction Ignored, ezért rá sem hat'});}});}
      else if(dir&&xi>0&&INS[xi-1].act.k==='payChoice'&&INS[xi-1].st==='skipped'){x.st='skipped';x.ref='359.3.e.14.b';x.why='az előző utasítás (a költség kifizetése) nem történt meg, ezért ez sem';parts.push('"'+esc(x.t)+'": '+x.why+'.');}
      else if(prev&&prev.st==='negated'&&dir){x.st='skipped';x.ref='359.3.e.14.b';x.why='közvetlenül a korábbi game actionre hivatkozik ("if you do"), az pedig Negated lett, ezért nem hajtódik végre';}
      else if(x.tis.length){if(prev&&x.act.k==='mightEq'){const lv=prev.tis.map((ti:number)=>it.tg[ti]).find((v:string)=>v&&X.O[v]);it.lkMight=lv?(X.O[lv].lk&&X.O[lv].lk.m!=null&&X.O[lv].zone!=='board'?X.O[lv].lk.m:X.mightOf(lv)):null;}
        const zrT=X.ZC?zoneRefOf(x.t,s&&s.c&&s.c.n):null;if(zrT&&zrT.z==='deck'&&zrT.top){const ids=X.zoneIds('deck',zrT.who==='they'?other(it.pl):it.pl).slice(0,zrT.n);it.zLook=ids;it.zTop=ids[0];if(ids.length){parts.push('Felfedett lapok (nyilvánossá válnak, 128.5): '+ids.map((id:string)=>esc(X.O[id].name)).join(', ')+'; a deck felső lapjai a pályás építőben megadva (108.4.e).');refs.push('128.5','108.4.e');}}
        x.tis.forEach((ti:number)=>X.resolveTargetX(R,x,ti));const ch=x.tis.filter((ti:number)=>tgOut[ti]);const ig=ch.filter((ti:number)=>tgOut[ti]==='ign').length,ng=ch.filter((ti:number)=>tgOut[ti]==='neg').length;
        if(!ch.length){x.st='executed';x.why='nincs választott célpont';}
        else if(ig===ch.length){x.st='ignored';x.ref=ch.length>1?'359.3.e.6, 359.3.e.7':'359.3.e.6';x.why='minden célpontja illegális (mistarget) vagy a szükséges információ nem elérhető';}
        else if(ng===ch.length-ig&&ng){x.st='negated';x.ref='359.3.e.6';x.why='a célpont legális, de a game action nem hajtható végre vagy helyettesítődik';}
        else if(ig){x.st='partial';x.ref='359.3.e.8';x.why='csak a legális célpontokra hat';}
        else{x.st='executed';x.why='';}}
      else X.resolvePlain(R,x,xi,prev,lk);
      if(x.tis.length||['control','choose'].includes(x.act.k)&&x.tis.length)R.lastT=x;};
  /** A nem linked-Ignored utasítás: a hivatkozott célpontok, majd a zónás választás vagy a művelet. */
  X.resolvePlain=(R,x,xi,prev,lk)=>{const {it,s,INS,tgOut,parts,srcName}=R;
      x.st='executed';
        if(prev&&prev.st==='negated'){x.ref='359.3.e.14.b';x.why='linked instruction, a korábbi Negated lett, de erre nem hat (nem hivatkozik közvetlenül a game actionre)';}
        else if(prev&&prev.st==='partial'){x.ref='359.3.e.14.a';x.why='linked instruction: csak a legális célpontokra vonatkozik';}
        else if(!lk&&INS.some((y,yi)=>yi<xi&&y.st==='ignored')){x.ref='359.3.e.5';x.why='nem linked, ezért a korábbi mistarget ellenére végrehajtódik';}
        let live=prev?prev.tis.filter((ti:number)=>it.tg[ti]&&tgOut[ti]&&tgOut[ti]!=='ign'&&X.O[it.tg[ti]]):[];
        if(/\bthe friendly unit\b/i.test(x.t))live=live.filter((ti:number)=>X.O[it.tg[ti]].ctrl===it.pl);else if(/\bthe enemy unit\b/i.test(x.t))live=live.filter((ti:number)=>X.O[it.tg[ti]].ctrl&&X.O[it.tg[ti]].ctrl!==it.pl);
        const a=x.act;const sc=allScope(x.t);
        /* a lépés nélküli tétel (Deathknell és más automatikus trigger) is látja a deck megadott felső lapjait */
        const zr0=X.ZC||/^banish that many units you control\b/i.test(x.t)?zoneRefOf(x.t,s?s.c&&s.c.n:(it.src&&X.O[it.src]&&X.O[it.src].card?X.O[it.src].card!.n:null)):null;
        const zEach=zr0&&zr0.who==='each'?zr0:null;
        const zpick=zr0&&!zEach?(s&&s.zp&&s.zp[xi]&&s.zp[xi].length?s.zp[xi]:zr0.z==='deck'&&zr0.top?X.zoneIds('deck',zr0.who==='they'?other(it.pl):it.pl).slice(0,zr0.n):null):null;
        const amongIt=X.ZC&&INS.some((y)=>{const z=zoneRefOf(y.t);return z&&z.z==='among';});
        const zTopUse=X.ZC&&it.zTop&&!amongIt&&/\b(?:draw it|put it (?:in|into) your hand)\b/i.test(x.t)&&X.O[it.zTop]&&X.O[it.zTop].zone==='deck';
        const restM=X.ZC&&it.zLook&&it.zLook.length&&!(zr0&&zr0.z==='among'&&zpick&&zpick.length)&&/\b(?:the rest|the remaining cards|the revealed cards|any you didn't banish)\b/i.test(x.t);
        const eachOn=zEach&&(zEach.act==='revealEach'?X.zoneIds('deck','A').length>0&&X.zoneIds('deck','B').length>0:!!(s&&s.zp&&s.zp[xi]&&s.zp[xi].length));
        /* döntési pont a zónás választáshoz (megnézett lapok, kéz, deck): a lépés zp mezője; "-" = a játékos nem él vele */
        if(zr0&&!zEach&&s&&!(zr0.z==='deck'&&zr0.top)&&!zr0.target&&['among','hand','deck'].includes(zr0.z)){const pl0=zr0.who==='they'?other(it.pl):it.pl;
          const cand=(zr0.z==='among'?(it.zLook||[]):X.zoneIds(zr0.z,pl0)).filter((id:string)=>X.O[id]&&X.O[id].card&&(zr0.z!=='among'||X.O[id].zone==='deck')&&!zoneCheck(zr0,X.O[id],it.pl,X.zctx(it,s)));
          const LBL:Record<string,string>={banish:'Banish',hand:'Kézbe',choose:'Választás',recycle:'Recycle',discard:'Eldobás',playcard:'Kijátszás'};const may=/\b(?:you may|up to)\b/i.test(x.t);
          if(cand.length||(zpick&&zpick.length))X.choice({j:s.j,kind:'zp',key:'zp:'+xi,xi,label:(LBL[zr0.act]||'Választás')+' ("'+x.t.slice(0,60)+'")',item:srcName,opts:cand.map((v:string)=>({v,n:X.O[v].name})),cur:zpick&&zpick.length?zpick[0]:'',auto:false,...(may?{none:'nem él vele'}:{})});}
        if(zpick&&zpick[0]==='-'){x.st='skipped';x.ref='355.18';x.why='a játékos nem él vele ("you may", a lépésnél beállítva)';it.zNone=true;parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');X.story.push(Art(srcName)+': "'+x.t+'": nem él vele.');return;}
        if(!X.resolveZone(R,x,xi,{zr0,zEach,zpick,amongIt,zTopUse,restM,eachOn}))X.resolveAct(R,x,xi,prev,lk,live,a,sc);};
  /** Kéz, deck és trash: játékosonkénti választás (355.10.e, 412.1), from among them, recycle, a választott lap végigkövetve (355.9.a, 355.10.a, 355.18). Igaz, ha az utasítás zónás volt. */
  X.resolveZone=(R,x,xi,Z)=>{const {it,s,srcName,INS,parts,refs,mtT}=R;const {zr0,zEach,zpick,amongIt,zTopUse,restM,eachOn}=Z;
        if(eachOn){/* minden játékos a saját lapjai közül (355.10.e, 412.1); a választás a resolve-kor (355.18) */
          const ze=zEach as ZoneRef;
          if(ze.act==='revealEach'){const tops:Record<string,string>={A:X.zoneIds('deck','A')[0],B:X.zoneIds('deck','B')[0]};it.zEachTop=tops;it.zLook=[tops.A,tops.B];it.zTop=tops[it.pl];
            parts.push('"'+esc(x.t)+'": felfedve (nyilvános, 128.5): '+['A','B'].map((p:string)=>WHOC[p]+': '+esc(X.O[tops[p]].name)+' ('+printedCost(X.O[tops[p]].card).e+' Energy)').join('; ')+'; a deck felső lapjai a pályás építőben megadva (108.4.e).');refs.push('128.5','108.4.e');}
          else if(ze.act==='banishEach'){const ids=s.zp![xi];const ch:Record<string,string>={};const bad:string[]=[];const looks:Record<string,string[]>={A:X.zoneIds('deck','A').slice(0,ze.n),B:X.zoneIds('deck','B').slice(0,ze.n)};
            ids.forEach((id:string)=>{const ob=X.O[id];if(!ob||!ob.card){bad.push('a kiválasztott lap már nincs a helyzetben');return;}const p=ob.own!;if(!looks[p].includes(id)){bad.push(ob.name+' nincs '+WHO[p]+' felső '+ze.n+' lapja között');return;}if(ch[p]){bad.push(WHOC[p]+' csak egy lapot banishelhet');return;}ch[p]=id;});
            it.zLook=[...looks.A,...looks.B];it.zEach=ch;
            ['A','B'].forEach((p:string)=>{if(ch[p]){X.zcMove(ch[p],'banish');parts.push(WHOC[p]+' banisheli: '+esc(X.O[ch[p]].name)+' (a saját felső '+ze.n+' lapja közül, 412.1).');}else if(looks[p].length)parts.push(WHOC[p]+' választása nincs megadva.');});
            if(bad.length){parts.push('Nem számít: '+esc(bad.join('; '))+'.');R.fl=Math.max(R.fl,1);}
            parts.push('Minden játékos a saját megnézett lapjai közül választ, ez nem célpont (355.10.e); a megnézett lapok rejtett adat (128.4).');refs.push('355.10.e','412.1','128.4');}
          else{const ids=s.zp![xi];const cnt:Record<string,number>=ze.counts||{};const ch:Record<string,{id:string;k:string}[]>={A:[],B:[]};const bad:string[]=[];
            ids.forEach((id:string)=>{const ob=X.O[id];if(!ob||!ob.card){bad.push('a kiválasztott lap már nincs a helyzetben');return;}const p=(ob.type==='zc'?ob.own:ob.ctrl)!;const k=ob.zone==='hand'?'card':ob.zone==='runes'?'rune':ob.type==='unit'?'unit':ob.type==='gear'?'gear':'';
              if(!k||(ob.zone!=='hand'&&ob.zone!=='board'&&ob.zone!=='runes')){bad.push(ob.name+' nem választható (unit, gear, rune vagy kézben lévő lap kell)');return;}
              if(ch[p].filter((x)=>x.k===k).length>=(cnt[k]||0)){bad.push(WHOC[p]+' legfeljebb '+(cnt[k]||0)+' '+k+' lapot választhat');return;}ch[p].push({id,k});});
            const keep=new Set([...ch.A,...ch.B].map((x)=>x.id));it.zKeep=keep;it.zDivine=true;it.zRunes=cnt.rune!=null?cnt.rune:null;
            parts.push('"'+esc(x.t)+'": '+['A','B'].map((p:string)=>WHOC[p]+' választása: '+(ch[p].length?ch[p].map((x)=>esc(X.O[x.id].name)).join(', '):'nincs megadva')).join('; ')+'. Minden játékos a saját lapjai közül választ, ez nem célpont (355.10.e, 412.1); a kézben választott lap rejtett adat (128.4). A rune-ok közül játékosonként '+(cnt.rune||0)+' marad'+(X.RPK.A||X.RPK.B?'; a megadott rune poolból a választott rune-ok maradnak, domainjükkel.':'; a builder csak a rune-ok számát ismeri, ezért az elemzés a számukat követi, a megtartott rune-ok domainjét nem.'));refs.push('355.10.e','412.1');
            if(bad.length){parts.push('Nem számít: '+esc(bad.join('; '))+'.');R.fl=Math.max(R.fl,1);}}}
        else if(X.ZC&&it.zDivine&&/^recycle the rest\.?$/i.test(x.t)){const keep=it.zKeep!;const gone:string[]=[];
          Object.keys(X.O).forEach(id=>{const ob=X.O[id];if(keep.has(id))return;if((ob.type==='unit'||ob.type==='gear')&&ob.zone==='board'){X.leaveBoard(id,'deck');gone.push(ob.name);}else if(ob.type==='zc'&&ob.zone==='hand'){X.zcMove(id,'deck');ob.ord=900+(ob.ord||0);gone.push(ob.name);}});
          parts.push('"'+esc(x.t)+'": '+(gone.length?esc(gone.join(', '))+': recycle, a tulajdonos Main Deckjének aljára (417).':'nincs más lap.'));refs.push('417');
          if(it.zRunes!=null)['A','B'].forEach((p:string)=>{if(X.RPK[p]){const pool=X.poolIds(p);const kept=pool.filter((id)=>keep.has(id)).slice(0,it.zRunes as number);const rest=pool.filter((id)=>!kept.includes(id));
              if(rest.length){X.recycleRunes(rest);parts.push(WHOC[p]+' rune-jai: marad '+(kept.map((id)=>esc(X.O[id].name)).join(', ')||'egy sem')+'; recycle a Rune Deck aljára: '+rest.map((id)=>esc(X.O[id].name)).join(', ')+' (417).');}return;}
            const r=X.runesOf(p);const k=r-(it.zRunes as number);if(k>0){X.EV.push({k:'channel',pl:p,n:-k,recycle:true});parts.push(WHOC[p]+' rune-jai: '+r+' → '+it.zRunes+', a többi '+k+' recycle a Rune Deck aljára (417).');}});}
        else if(X.ZC&&it.zEach&&/^starting with the next player, each player plays those cards/i.test(x.t)){const order=[other(X.CS.turn||it.pl),X.CS.turn||it.pl];
          order.forEach((p:string)=>{const id=it.zEach![p];if(!id||!X.O[id]||X.O[id].zone!=='banish')return;const pc=X.O[id].card!;X.zcMove(id,'played');
            if(pc.t==='Unit'||pc.t==='Gear'){const pid='pe'+(s?s.j:'x')+'_'+p;X.O[pid]={id:pid,name:pc.n,card:pc,ctrl:p,own:p,loc:'base',baseOf:p,m:pc.t==='Unit'&&pc.m!=null?+pc.m:null,dmg:0,mods:[],kws:[],zone:'board',type:pc.t==='Unit'?'unit':'gear',ex:pc.t==='Unit'};X.EV.push({k:'enter',id:pid,name:pc.n,loc:'base'});parts.push(WHOC[p]+' kijátssza: '+esc(pc.n)+' (base, Energy költség nélkül; 420.3, 356.1.b.2).');}
            else{parts.push(WHOC[p]+' kijátssza: '+esc(pc.n)+' spell a chainre kerül (420.3.b).'+X.fxSpell(pc,p,'banish'));}});
          refs.push('420.3','356.1.b.2');}
        else if(amongIt&&it.zAmongDone&&/^(?:then,?\s*)?(?:you may )?draw it\b/i.test(x.t)){parts.push('"'+esc(x.t)+'": a megnézett lapok közül választott lap már a kézbe került (az előző utasítás része).');}
        else if(X.ZC&&it.zAmongCard&&X.O[it.zAmongCard]&&X.O[it.zAmongCard].zone==='deck'&&/^(?:then,?\s*)?(?:you may )?banish it\b/i.test(x.t)){X.zcMove(it.zAmongCard,'banish');parts.push('"'+esc(x.t)+'": '+esc(X.O[it.zAmongCard].name)+' banishelve (108.6).');refs.push('108.6');}
        else if(restM){const rest=it.zLook!.filter((id:string)=>X.O[id]&&X.O[id].zone==='deck');const toTrash=/\btrash\b/i.test(x.t);const toHand=/^draw any you didn't banish\b/i.test(x.t);
          if(toHand){rest.forEach((id:string)=>X.zcMove(id,'hand'));parts.push('"'+esc(x.t)+'": '+(rest.length?rest.map((id:string)=>esc(X.O[id].name)).join(', ')+' a kézbe kerül (húzás, 414).':'nincs több megnézett lap.'));refs.push('414');return true;}
          rest.forEach((id:string)=>{if(toTrash)X.zcMove(id,'trash');else{X.O[id].ord=900+(X.O[id].ord||0);X.EV.push({k:'zcard',id,name:X.O[id].name,to:'deck'});}});
          parts.push('"'+esc(x.t)+'": '+(rest.length?rest.map((id:string)=>esc(X.O[id].name)).join(', ')+(toTrash?' a trashbe kerül (108.2).':': recycle, a Main Deck aljára (417).'):'nincs több megnézett lap.'));refs.push(toTrash?'108.2':'417');}
        else if(zr0&&zr0.act==='chrono'){/* Chronobreak: "Banish that many units you control, then for each, its owner plays that unit back" (428, 420.3, 359.3.e.4) */
          const n=+(x.act.fv||0);const ids=(s&&s.zp&&s.zp[xi])||[];const ok=ids.filter((id:string)=>X.O[id]&&X.O[id].zone==='board'&&X.O[id].type==='unit'&&X.O[id].ctrl===it.pl).slice(0,n);
          parts.push('"'+esc(x.t)+'": a kifizetett Power '+n+' (a lapnál megadva); '+(ids.length?'a választott saját unitok: '+ok.map((id:string)=>esc(X.O[id].name)).join(', ')+(ids.length>ok.length?' (a többi nem választható: nem saját unit a boardon, vagy több, mint a kifizetett Power)':''):'a saját unitokat a pályán kell kiválasztani')+'.');
          if(INS[xi+1]&&/\bplays that unit back\b/i.test(INS[xi+1].t))INS[xi+1].zDone=true;
          ok.forEach((id:string)=>{X.applyTo(id,{t:x.t,k:'banish'},it,parts,refs);X.applyTo(id,{t:x.t,k:'replay',to:'same',free:true},it,parts,refs);});
          if(!ids.length)R.fl=Math.max(R.fl,1);x.st='executed';}
        else if(X.ZC&&x.act.otherwise&&it.zTop&&X.O[it.zTop]&&X.O[it.zTop].zone==='deck'&&/^otherwise,?\s*(?:put it (?:in|into) your trash|recycle it)\b/i.test(x.t)){const ob=X.O[it.zTop];const tr=/trash/i.test(x.t);if(tr)X.zcMove(ob.id,'trash');else{ob.ord=900+(ob.ord||0);X.EV.push({k:'zcard',id:ob.id,name:ob.name,to:'deck'});}
          parts.push('"'+esc(x.t)+'": '+esc(ob.name)+(tr?' a trashbe kerül (108.2).':': recycle, a Main Deck aljára (417).'));refs.push(tr?'108.2':'417');}
        else if(X.ZC&&it.zLook&&/^put those you don't back in any order\b/i.test(x.t)){const back=it.zLook.filter((id:string)=>X.O[id]&&X.O[id].zone==='deck'&&(X.O[id].ord??0)<900);
          parts.push('"'+esc(x.t)+'": '+(back.length?back.map((id:string)=>esc(X.O[id].name)).join(', ')+' marad a deck tetején, ebben a sorrendben (a sorrendet a játékos választja; az elemzés a megadott sorrendet tartja, a Deck panelben átrendezhető)':'minden megnézett lap recycle-ölődött')+'.');}
        else if(zTopUse){const ob=X.O[it.zTop!];X.zcMove(ob.id,'hand');X.EV.push({k:'draw',pl:ob.own,n:1});parts.push('"'+esc(x.t)+'": '+esc(ob.name)+' a deckből a kézbe kerül (a deck felső lapja a pályás építőben megadva).');refs.push('414.1');}
        else if(zr0&&zpick&&zpick.length){/* kéz, deck vagy trash lapja (355.9.a, 355.10.a, 355.18): a választott lap végigkövetve */
          const zp=zr0;const okIds:string[]=[];const bad:string[]=[];
          zpick.forEach((id:string)=>{const ob=X.O[id];const w=zp.z==='among'?(!ob||!ob.card?'nincs megadva: a kiválasztott lap már nincs a helyzetben':!(it.zLook||[]).includes(id)?ob.name+' nincs a megnézett lapok között (a deck felső lapjai a pályás építőben megadva)':ob.zone!=='deck'?ob.name+' már nincs a deckben':(()=>{const z=zoneCheck(zp,ob,it.pl,X.zctx(it,s));return z?ob.name+' '+z:'';})()):X.zcWhy(zp,[id],it.pl,true,X.zctx(it,s));const g=it.zpGen&&it.zpGen[id];
            if(!w&&zp.target&&g!=null&&(ob.gen||0)!==g){bad.push(ob.name+' közben elhagyta a trasht és visszakerült, ezért új objektum, már nem az eredeti célpont (359.3.e.4)');return;}
            if(w)bad.push(w);else okIds.push(id);});
          const zhu=zp.z==='trash'?'trashből':zp.z==='hand'?'kézből':zp.z==='among'?'megnézett lapok közül':'deckből';
          if(!okIds.length){
            if(zp.target){x.st='ignored';x.ref='359.3.e.5, 359.3.e.6';x.why='a '+zhu+' választott célpont már nem legális: '+bad.join('; ');zpick.forEach((id:string)=>mtT.push({n:X.O[id]?X.O[id].name:id,ok:false,why:bad.join('; ')}));refs.push('359.3.e.5','359.3.e.6');}
            else{const typed=zp.z!=='trash'&&(zp.type.length>0||zp.tags.length>0);x.st='negated';x.ref='359.3.e.6, 355.18'+(typed?', 128.6.a':'');x.why='a '+zhu+' választás a resolve-kor történik (355.18), de a megadott lap nem választható: '+bad.join('; ')+'; az elemzés helyette nem választ másikat, ezért az utasítás nem hajtódik végre (levezetés: más okból elmaradó utasítás, Negated)'+(typed?'. Nyitott kérdés: a lap típust ír elő egy nem nyilvános zónában, ilyenkor a játékos az utasítást figyelmen kívül hagyhatja, és a 128.6.a ezt "Ignored"-nak nevezi; hogy ez a 359.3.e.6 szerinti Ignored-e, a Core Rules nem dönti el, judge dönt. 1. értelmezés: Negated, a későbbi linked utasítás végrehajtódik (359.3.e.14.b). 2. értelmezés: Ignored, a későbbi linked utasítás is Ignored (359.3.e.14.a)':'');R.fl=Math.max(R.fl,typed?2:1);refs.push('355.18','359.3.e.6');if(typed)refs.push('128.6.a');}
            parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');X.story.push(Art(srcName)+': a '+zhu+' választott lap már nem választható, a "'+x.t+'" utasítás elmarad.');}
          else{if(bad.length){x.st='partial';x.ref=zp.target?'359.3.e.8':'359.3.e.11';x.why='csak a még legális lapokra hat ('+bad.join('; ')+')';parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');}
            if(zp.target)parts.push('A '+zhu+' választott lap célpont, mert a trash nyilvános zóna; a lerakáskor kellett kiválasztani (355.10.a, 355.8, 108.2.d).');
            else if(zp.z==='hand')parts.push('A kéz nem nyilvános zóna, ezért a választás nem célpont, a resolve-kor történik; a lapot csak a tulajdonosa látja (355.10.a, 355.18, 128.4).');
            else if(zp.z==='among')parts.push('A megnézett lapokat csak a tulajdonosuk látja, felfedés után nyilvánosak; rejtett adat: a deck felső lapjai a pályás építőben megadott feltételezés (128.4, 128.5, 108.4.e). A választás a resolve-kor történik (355.18).');
            else parts.push('A deck sorrendje titkos információ: a felső lap a pályás építőben megadott feltételezés (108.4.e, 128.3).');
            refs.push(zp.target?'355.10.a':zp.z==='hand'?'355.18':'108.4.e');
            if(zp.cost){const cx=X.zctx(it,s);const vs=[zp.cost.e,zp.cost.p].filter((r)=>r&&typeof r[1]==='string').map((r)=>COSTVAR[r![1] as string]+': '+cx[r![1] as string]+(r![1]==='points'?' (a Játékállapot kezdő pontszáma plusz a lépésekben szerzett pontok; ha nincs megadva, 0)':(r![1] as string).startsWith('rel')?' (visszatekintés a költségként megölt unitra, 359.3.e.13)':''));
              parts.push('Költségfeltétel: "'+esc(zp.cost.t)+'", a nyomtatott költség számít (206)'+(vs.length?'; '+vs.join('; '):'')+'.');refs.push('206');}
            okIds.forEach((id:string,k:number)=>{const ob=X.O[id];const mv=(to:string)=>{if(ob.type==='zc')X.zcMove(id,to);else{ob.zone=to;ob.gen=(ob.gen||0)+1;X.EV.push({k:'zcard',id,name:ob.name,to});}};
              const recyc=zp.act==='recycle'||(INS[xi+1]&&!INS[xi+1].act.cond&&/\brecycle (?:them|it)\b/i.test(INS[xi+1].t));
              if(recyc){mv('deck');ob.ord=999+k;if(okIds.length>1&&k===0){parts.push('Egyszerre '+okIds.length+' lap recycle: a deck aljára véletlen sorrendben kerülnek (417.5).');refs.push('417.5');}if(INS[xi+1])INS[xi+1].zDone=true;parts.push(esc(ob.name)+': '+zhu+' recycle, a tulajdonosa Main Deckjének aljára kerül (417).');refs.push('417');X.story.push(Art(ob.name)+' a '+zhu+' a deck aljára kerül (recycle).');}
              else if(zp.act==='hand'){mv('hand');if(zp.z==='among'){it.zAmongDone=true;if(/\breveal\b/i.test(x.t))it.zRev=id;X.EV.push({k:'draw',pl:ob.own,n:1});refs.push('414.1');}parts.push(esc(ob.name)+': '+zhu+' a tulajdonosa kezébe kerül.');X.story.push(Art(ob.name)+' a '+zhu+' kézbe kerül.');}
              else if(zp.act==='choose'){it.zAmongCard=id;parts.push(esc(ob.name)+' kiválasztva a megnézett lapok közül.');}
              else if(zp.act==='banish'){mv('banish');if(zp.z==='among'||(zp.z==='deck'&&zp.top))it.zAmongCard=id;parts.push(esc(ob.name)+' banishelve ('+zhu+').');refs.push('108.6');X.story.push(Art(ob.name)+' banishelve.');}
              else if(zp.act==='discard'){mv('trash');it.zDisc=id;X.EV.push({k:'discard',pl:ob.own,n:1});parts.push(WHOC[ob.own!]+' eldobja: '+esc(ob.name)+' (423.1).');refs.push('423.1');X.story.push(WHOC[ob.own!]+' eldobja '+art(ob.name)+' lapot.');}
              else if(zp.act==='playcard'){const pc=ob.card!;mv('played');const isP=pc.t==='Unit'||pc.t==='Gear';let to=(s&&s.pll&&s.pll[xi])||(/\bhere\b/i.test(x.t)?X.srcLoc(it)||'base':'base');
                it.zLastT=String(pc.t).toLowerCase();it.zLastN=pc.n;if(pc.t==='Unit'&&HERE_NEXT.test((INS[xi+1]||{t:''}).t)){to=X.srcLoc(it)||to;INS[xi+1].zDone=true;}refs.push('420.3','420.3.b');
                if(isP){const pid='p'+(s?s.j:'x')+'_'+xi+'_'+k;X.O[pid]={id:pid,name:pc.n,card:pc,ctrl:it.pl,own:ob.own||it.pl,loc:to,baseOf:it.pl,m:pc.t==='Unit'&&pc.m!=null?+pc.m:null,dmg:0,mods:[],kws:[],zone:'board',type:pc.t==='Unit'?'unit':'gear',ex:false};const erP=X.enterReady(pc,it.pl,false,to,undefined,pid);if(pc.t==='Unit')X.O[pid].ex=!erP.ready;X.EV.push({k:'enter',id:pid,name:pc.n,loc:to,from:zp.z});
                  parts.push(esc(pc.n)+' kijátszva hatásból ('+zhu+', '+esc(X.locLabel(to))+'). A '+pc.t.toLowerCase()+' azonnal resolve-ol (337.2)'+(pc.t==='Unit'?(erP.ready?', ready lép be ('+erP.why+')':', exhausted lép be (143.4)'):'')+fxCost(X,pc,x.t,it.pl,s?s.j:999,srcName)+'.');X.story.push(Art(pc.n)+' a '+zhu+' a boardra kerül: '+X.locLabel(to)+'.');}
                else{parts.push(esc(pc.n)+' spell a '+zhu+' a chainre kerül, és később resolve-ol (420.3.b)'+fxCost(X,pc,x.t,it.pl,s?s.j:999,srcName)+'.'+X.fxSpell(pc,it.pl,zp.z));}}
              else{if(zp.z==='deck'&&zp.top&&k===0){it.zTop=id;it.zLook=okIds.slice();parts.push((/\breveals?\b/i.test(x.t)?'Felfedett lapok (nyilvánossá válnak, 128.5)':'Megnézett lapok (rejtett adat, csak a tulajdonos látja, 128.4)')+': '+okIds.map((z:string)=>esc(X.O[z].name)).join(', ')+'; a deck felső lapjai a pályás építőben megadva (108.4.e).');}parts.push('"'+esc(x.t)+'": '+esc(ob.name)+(zp.z==='deck'?' (a deck '+(ob.ord!+1)+'. lapja)':'')+'.');}});
            if(zp.z==='among'&&/\b(?:the rest|the remaining cards)\b/i.test(x.t)){const rest=(it.zLook||[]).filter((id:string)=>X.O[id]&&X.O[id].zone==='deck');const toTrash=/\btrash\b/i.test(x.t.split(/\b(?:the rest|the remaining cards)\b/i).pop()||'');
              rest.forEach((id:string)=>{if(toTrash)X.zcMove(id,'trash');else{X.O[id].ord=900+(X.O[id].ord||0);X.EV.push({k:'zcard',id,name:X.O[id].name,to:'deck'});}});
              if(rest.length){parts.push(rest.map((id:string)=>esc(X.O[id].name)).join(', ')+(toTrash?' a trashbe kerül (108.2).':': recycle, a Main Deck aljára (417).'));refs.push(toTrash?'108.2':'417');}}
            x.st=x.st==='partial'?'partial':'executed';}}
        else return false;
        return true;};
  /** Hatásból kijátszott spell a chainre (420.3, 420.3.b): a célpontokat kijátszáskor választják (355.8); az elemzés a legális választások közül
      az elsővel számol, és felsorolja a többit. Visszaadja a mondatot a célpontokról. */
  X.fxSpell=(pc,pl,from)=>{const eff=effOf(pc);const item:ChainItem={kind:'auto',label:pc.n+' (hatásból kijátszott spell)',name:pc.n,src:null,pl,eff,why:'kijátszás hatásból',list:phrasesTxt(eff),tg:[],from,fxCard:pc};
    const t=X.autoTg(item);X.pushTrig(item);return t?' A célpontokat kijátszáskor választják (355.8); '+t:'';};
  /** A hatásból kijátszott lap célpontjai (spell vagy play trigger, 355.8, 403.4.b): az első legális választás, a többi felsorolva. */
  X.autoTg=(item)=>{const out:string[]=[];item.list.forEach((p,ti)=>{const o=X.legalOpts(item,p,ti);const pre=item.tg[ti];if(pre&&o.includes(pre)){out.push((ti+1)+'. célpont: '+esc(X.nm(pre))+' (a lépésnél megadva)');return;}if(pre)item.tg[ti]='';
      /* döntési pont: a lépés dec mezőjében választható célpont; beállítás nélkül az első legális (automatikus) */
      const key='tg:'+item.label+'#'+ti;const d=X.decOf(key);const opts=o.map((v)=>({v,n:X.nm(v)}));
      if(o.length&&d==='-'&&p.opt){X.choice({kind:'tg',key,label:item.label+': '+(ti+1)+'. célpont',item:item.name||item.label,opts,cur:'-',auto:false,none:'nem választ'});out.push((ti+1)+'. célpont: nincs (a lépésnél beállítva)');return;}
      if(o.length){const pick=d&&o.includes(d)?d:o[0];item.tg[ti]=pick;X.choice({kind:'tg',key,label:item.label+': '+(ti+1)+'. célpont',item:item.name||item.label,opts,cur:pick,auto:pick!==d,...(p.opt?{none:'nem választ'}:{})});
        if(pick===d){out.push((ti+1)+'. célpont: '+esc(X.nm(pick))+' (a lépésnél megadva)');return;}
        out.push((ti+1)+'. célpont: '+esc(X.nm(o[0]))+(o.length>1?' (választható helyette: '+o.slice(1,6).map((v)=>esc(X.nm(v))).join(', ')+')':''));}else if(!p.opt)out.push((ti+1)+'. célpontnak nincs legális választása');});
    return out.length?(out.every((t)=>/a lépésnél megadva/.test(t))?'':'az elemzés az első legális választással számol: ')+out.join('; ')+'.':'';};
  /** Hatásból kijátszott unit belépése: Accelerate, ha a lapnak van, vagy egy friendly lap adja a nem kézből kijátszott unitoknak (Rek'Sai, Breacher); a kifizetést a lépés "accel" mezője jelzi (805.1.b). */
  X.fxEnter=(pc,pl,to,pid,s,fromHand)=>{const er=X.enterReady(pc,pl,!!(s&&s.accel),to,undefined,pid);if(er.ready||pc.t!=='Unit')return er;
    const br=!fromHand&&Object.values(X.O).find((o)=>o.zone==='board'&&o.ctrl===pl&&o.card&&/Friendly units played from anywhere other than a player's hand have \[Accelerate\]/i.test(o.card.txt||''));
    if(br&&s&&s.accel)return {ready:true,why:'Accelerate kifizetve; '+br.name+' adja a nem kézből kijátszott unitnak (805.1.b, 805.6)',note:''};
    if(br)return Object.assign({},er,{note:(er.note?er.note+' ':'')+br.name+' Accelerate-et ad neki; ha a lépésnél kifizetett, ready lép be (805.1.b).'});return er;};
  /** "Play a unit / all units banished with this" (Cursed Sarcophagus, The Zero Drive): a forrással banishelt lapok közül (108.6, 420.3). */
  X.playBanished=(R,x,xi)=>{const {it,s,parts,refs}=R;const src=it.src||it.objId||null;const all=/\ball units\b/i.test(x.t);const free=/ignoring their costs?/i.test(x.t);
    const cands=Object.keys(X.O).filter((id)=>{const o=X.O[id];return src&&o.banWith===src&&o.zone==='banish'&&o.card&&o.card.t==='Unit';});
    const plc=s&&s.plc?s.plc[xi]:'';const pick=all?cands:plc?cands.filter((id)=>X.O[id].card!.n===plc).slice(0,1):cands.length===1?cands:[];
    if(!cands.length){x.st='executed';x.why='nincs ezzel banishelt unit';parts.push('"'+esc(x.t)+'": '+(X.ZC?'nincs ezzel a lappal banishelt unit ebben a helyzetben':'a banishelt lapokat a pályás építőben megadott trash adja (a "banish ... from your trash" hatással)')+'.');return;}
    if(!pick.length){x.why='több banishelt unit közül kell választani';parts.push('"'+esc(x.t)+'": '+cands.length+' banishelt unit közül választ ('+cands.map((id)=>esc(X.O[id].name)).join(', ')+'); add meg a lapnál (Így értelmezem blokk), és az elemzés követi.');R.fl=Math.max(R.fl,1);return;}
    pick.forEach((id,k)=>{const o=X.O[id];const pc=o.card!;if(o.type==='zc')X.zcMove(id,'played');else{o.zone='played';o.gen=(o.gen||0)+1;}const pid='pb'+(s?s.j:'x')+'_'+xi+'_'+k;
      X.O[pid]={id:pid,name:pc.n,card:pc,ctrl:it.pl,own:o.own||it.pl,loc:'base',baseOf:it.pl,m:pc.m!=null?+pc.m:null,dmg:0,mods:[],kws:[],zone:'board',type:'unit',ex:false};const er=X.enterReady(pc,it.pl,false,'base',undefined,pid);X.O[pid].ex=!er.ready;X.EV.push({k:'enter',id:pid,name:pc.n,loc:'base',from:'banish'});
      parts.push(esc(pc.n)+' kijátszva a banishmentből (Base'+(free?', költség nélkül':', a költségét ki kell fizetni')+'). A unit azonnal resolve-ol (337.2), '+(er.ready?'ready lép be':'exhausted lép be (143.4)')+'.');
      X.playTrigs({c:pc,j:-1,pl:it.pl,from:'other',objId:pid}).forEach((t)=>{X.pushTrig(t);parts.push('Triggerel: '+esc(t.label)+' (420.4.a).');});});
    refs.push('420.3','108.6');x.st='executed';};
  /** A művelet a célpont nélküli, a linked és az "all/each" utasításokra. */
  X.resolveAct=(R,x,xi,prev,lk,live,a,sc)=>{const {it,s,srcName,parts,refs,INS,tgOut}=R;
        if(/^reveal the top rune of your rune deck\b/i.test(x.t)&&X.RDK[it.pl]){const id=X.zoneIds('runedeck',it.pl)[0];if(id){it.zRuneId=id;const c=X.O[id].card!;it.zRuneD=(c.d||[])[0]||'';parts.push('"'+esc(x.t)+'": felfedve '+esc(c.n)+' (a Rune Deck teteje a pályás építőben megadva, 108.4.e mintájára titkos sorrend).');}else parts.push('"'+esc(x.t)+'": a megadott Rune Deck üres.');return;}
        if(X.RPK[it.pl]&&/\brecycle all your runes\b|\byou must recycle one of your runes\b/i.test(x.t)){const pool=X.poolIds(it.pl);const one=/\bone of your runes\b/i.test(x.t);const rk='rune:'+xi;const rd=X.decOf(rk);const rp=one&&rd&&pool.includes(rd)?rd:pool[0];
          if(one&&pool.length>1)X.choice({kind:'tg',key:rk,label:srcName+': recycle rune',item:srcName,opts:pool.map((id,k)=>({v:id,n:X.O[id].name+' ('+(k+1)+'.)'})),cur:rp,auto:rp!==rd});
          const pick=one?(rp?[rp]:[]):pool;X.recycleRunes(pick);const own=one&&rd&&rp===rd&&rp!==pool[0];
          parts.push('"'+esc(x.t)+'": '+(pick.length?pick.map((id)=>esc(X.O[id].name)).join(', ')+' a Rune Deck aljára kerül (417)'+(own?'; a játékos választ a resolve-kor, nem célpont (355.10.f), a te választásod':one&&pool.length>1?'; a játékos választ a resolve-kor, nem célpont (355.10.f), az elemzés az elsővel számol (választható helyette: '+pool.slice(1,6).map((id)=>esc(X.O[id].name)).join(', ')+')':''):'nincs rune a megadott poolban')+'.');refs.push('417');if(one)refs.push('355.10.f');
          if(/\bthen channel\b/i.test(x.t))return;if(!/\bchannel\b/i.test(x.t))return;}
        if(/^recycle it\b/i.test(x.t)&&it.zRuneId&&X.O[it.zRuneId]&&X.O[it.zRuneId].zone==='runedeck'){X.recycleRunes([it.zRuneId]);parts.push('"'+esc(x.t)+'": '+esc(X.O[it.zRuneId].name)+' a Rune Deck aljára kerül (417).');refs.push('417');return;}
        const bm=X.ZC?/^\[Burn (\d+)\]/i.exec(x.t):null;
        if(bm){const ids=X.zoneIds('deck',it.pl).slice(0,+bm[1]);it.zBurn=ids;ids.forEach((id:string)=>X.zcMove(id,'trash'));parts.push('"'+esc(x.t)+'": '+(ids.length?ids.map((id:string)=>esc(X.O[id].name)).join(', ')+' a deck tetejéről a trashbe kerül (a Burn emlékeztető szövege; a felső lap a pályás építőben megadva, 108.4.e)':'a deck a pályás építőben üres')+'.');refs.push('108.4.e');return;}
        if(x.zDone&&a.k==='replay'){parts.push('"'+esc(x.t)+'": az előző utasítással együtt megtörtént.');return;}
        if(X.ZC&&/^banish all units from your trash\b/i.test(x.t)){const src=it.src||it.objId||null;const ids=Object.keys(X.O).filter((id)=>{const o=X.O[id];return o.zone==='trash'&&(o.own||o.ctrl)===it.pl&&o.card&&o.card.t==='Unit';});
          ids.forEach((id)=>{const o=X.O[id];if(o.type==='zc')X.zcMove(id,'banish');else{o.zone='banish';o.gen=(o.gen||0)+1;}o.banWith=src;});
          parts.push('"'+esc(x.t)+'": '+(ids.length?ids.map((id)=>esc(X.O[id].name)).join(', ')+' banishelve, "'+esc(srcName.replace(/ (?:play )?triggere$/,''))+'" lapjával (108.6, 355.10.d)':'nincs unit a trashben (a pályás építőben megadva)')+'.');refs.push('108.6','355.10.d');return;}
        if(/^(?:if [^,]+,\s*)?(?:you may )?banish it\b/i.test(x.t)&&!x.tis.length&&!live.length&&it.trigId&&X.O[it.trigId]&&X.O[it.trigId].zone==='trash'){const o=X.O[it.trigId];if(/\byou may\b/i.test(x.t)&&!X.mayDec(srcName+': banish',srcName)){parts.push('"'+esc(x.t)+'": nem él vele (a lépésnél beállítva), '+esc(o.name)+' a trashben marad.');return;}o.zone='banish';o.gen=(o.gen||0)+1;o.banWith=it.src||null;X.EV.push({k:'zcard',id:o.id,name:o.name,to:'banish'});
          parts.push('"'+esc(x.t)+'": '+esc(o.name)+' a trashből banishelve, '+esc(X.O[it.src!]?X.O[it.src!].name:'a forrás')+' lapjával (108.6); "you may", az elemzés igennel számol.');refs.push('108.6');return;}
        if(a.k==='playcard'&&/\bbanished with (?:this|me)\b/i.test(x.t)){X.playBanished(R,x,xi);return;}
        /* Deathknell "Banish me": a forrás már a trashben van (808.1.d), onnan banishelődik; ha a Deathknell egy Equipment Effect Textjéből jött (The Zero Drive), "banished with" azzal (136.2.d) */
        if(a.k==='banish'&&/^banish me\b/i.test(x.t)&&it.why==='Deathknell'&&it.src&&X.O[it.src]&&X.O[it.src].zone==='trash'){const o=X.O[it.src];o.zone='banish';o.gen=(o.gen||0)+1;X.EV.push({k:'zcard',id:o.id,name:o.name,to:'banish'});
          const g=Object.values(X.O).find((q)=>X.LASTON[q.id]===o.id&&q.card&&/banished with this/i.test(q.card.txt||'')&&/banish me/i.test(q.card.eff||''));if(g)o.banWith=g.id;
          parts.push('"'+esc(x.t)+'": '+esc(o.name)+' a trashből banishelve (108.6)'+(g?'; a Deathknell '+esc(g.name)+' Effect Textjéből jön, így "banished with" '+esc(g.name)+' (136.2.c, 136.2.d)':'')+'.');refs.push('108.6');if(g)refs.push('136.2.c','136.2.d');return;}
        if(a.k==='discardHand'){if(X.ZC){['A','B'].forEach((p:string)=>{const ids=X.zoneIds('hand',p);ids.forEach((id:string)=>X.zcMove(id,'trash'));if(ids.length)X.EV.push({k:'discard',pl:p,n:ids.length});parts.push(WHOC[p]+' eldobja a kezét: '+(ids.length?ids.map((id:string)=>esc(X.O[id].name)).join(', '):'üres')+' (423.1; a kéz a pályás építőben megadva, 128.4).');});refs.push('423.1');}
          else{parts.push('"'+esc(x.t)+'": '+esc(a.d||'')+' ('+(a.refs||'')+').');R.fl=Math.max(R.fl,1);}return;}
        if(/\bput each in its trash\b/i.test(x.t)&&it.src){const bs=Object.values(X.O).filter((o)=>o.banWith===it.src&&o.zone==='banish');bs.forEach((o)=>{o.zone='trash';o.gen=(o.gen||0)+1;o.banWith=null;X.EV.push({k:'zcard',id:o.id,name:o.name,to:'trash'});});
          if(bs.length)parts.push(bs.map((o)=>esc(o.name)).join(', ')+': a banishmentből a trashbe kerül.');}
        if(a.k==='draw'||a.k==='channel'||a.k==='discard'){let n=a.n!=null?a.n:1;let mult=false;if(a.each&&a.each.cnt){const k=X.countEach(a.each.cnt,it,null);if(k!=null){parts.push('Szorzó: '+k+' ('+esc(a.each.txt)+').');n=n*k;mult=true;}}const verbs:Record<string,[string,string,string]>={draw:['húz',' lapot','414.1'],channel:['channelöl',' rune-t','431.1'],discard:['eldob',' lapot','423.1']};const vb=verbs[a.k];
          let who:string|null|undefined=it.pl;let whoTxt=it.pl==='A'?'Te':'Az ellenfél';
          if(/\b(its|their) (controller|owner)s?\b/i.test(x.t)){if(prev&&live.length){const ob=X.O[it.tg[live[0]]];const own=/owner/i.test(x.t);who=own?ob.own:(ob.zone==='board'?ob.ctrl:(ob.lk&&ob.lk.ctrl)||ob.own);whoTxt='A célpont '+(own?'tulajdonosa':'irányítója')+' ('+WHO[who!]+')';}
            else if(prev&&!live.length){x.st='ignored';x.ref='359.3.e.14.a';x.why='a hivatkozott célpont nem érvényes';who=null;}
            else{who=null;parts.push('A szöveg a célpont '+(/owner/i.test(x.t)?'tulajdonosára':'irányítójára')+' hivatkozik, de nem linked utasításként szerepel, így az elemzés nem tudja, ki '+vb[0]+' '+n+vb[1]+'.');}}
          else if(/^they\b/i.test(x.t)&&prev&&live.length){const ob=X.O[it.tg[live[0]]];who=ob.ctrl;whoTxt=WHOC[who!];}
          else if(/^each player\b/i.test(x.t)||(/^draws? \d/i.test(x.t)&&xi>0&&/^each player\b/i.test(R.INS[xi-1].t))){X.EV.push({k:a.k,pl:other(it.pl),n});parts.push(WHOC[other(it.pl)]+' '+vb[0]+' '+n+vb[1]+'.'+(a.k==='channel'?X.channelRunes(other(it.pl),n,/exhausted/i.test(x.t)):''));whoTxt='Te'===WHOC[it.pl]?'Te':WHOC[it.pl];}
          if(who){X.EV.push({k:a.k,pl:who,n});parts.push(whoTxt+' '+vb[0]+' '+n+vb[1]+(/for each/i.test(x.t)&&!mult?' (a "for each" szorzót az elemzés nem számolja)':'')+'.'+(a.k==='channel'?X.channelRunes(who,n,/exhausted/i.test(x.t)):''));refs.push(vb[2]);X.story.push(whoTxt+' '+vb[0]+' '+n+vb[1]+'.');}}
        else if(a.k==='counterToHand'||a.k==='bonusTrashName'){parts.push('"'+esc(x.t)+'": '+esc(x.prep||a.d)+' ('+a.refs+').');a.refs!.split(/,\s*/).forEach((r:string)=>refs.push(r));}
        else if(a.k==='copy'){const self=/\bof me\b/i.test(x.t);const srcId=self?(it.src||it.objId||null):(live.length?it.tg[live[0]]:null);const made=R.made||[];
          if(!made.length){x.st='ignored';x.ref='359.3.e.6';x.why='nincs ebben a resolve-ban létrehozott token, ami másolattá válhatna';}
          else if(!srcId||!X.O[srcId]){x.st='ignored';x.ref='359.3.e.12';x.why='a másolandó unit nem elérhető';}
          else if(self&&!X.onB(srcId)){x.st='ignored';x.ref='359.3.f.2, 359.3.e.6';x.why='a "me" forrás már nincs a boardon, a másolandó információ nem elérhető';}
          else{X.copyOnto(made,srcId,parts,refs);R.copied=made;}}
        else if(a.k==='note'){if(a.ug&&it.tg&&it.tg[0])X.unitGear(it.tg[0],parts,refs);if(/\bbased on\b/i.test(x.t))(it.basedVal=it.basedVal||{})[xi]=a.fv;parts.push((a.open?'<span class="cbuns">nyitott kérdés</span> ':'')+'"'+esc(x.t)+'": '+esc(a.d||'')+(a.field?' ('+esc(a.field.label)+': '+esc(String(a.fv))+')':'')+(a.refs?' ('+a.refs+')':'')+'.');if(a.refs)a.refs.split(/,\s*/).forEach((r:string)=>refs.push(r));R.fl=Math.max(R.fl,a.open?2:1);}
        else if(a.k==='dmgAllAt'){const l=it.dest&&it.dest!=='base'?it.dest:'bf0';const n=+(a.fv||0);const vs=Object.keys(X.O).filter(id=>X.O[id].zone==='board'&&X.O[id].type==='unit'&&X.O[id].ctrl!==it.pl&&X.O[id].loc===l);
          parts.push('"'+esc(x.t)+'": '+n+' damage minden enemy unitra itt: '+esc(X.locLabel(l))+' (a kifizetett mennyiség és a battlefield a lapnál állítható).');if(n>0)vs.forEach(v=>X.dealDmg(v,n,parts,refs));}
        else if(a.k==='channelNum'){const n=+(a.fv||0);if(n>0)X.EV.push({k:'channel',pl:it.pl,n});parts.push(WHOC[it.pl]+' channelöl '+n+' rune-t exhausted (a lapnál megadott érték, 431).'+X.channelRunes(it.pl,n,true));refs.push('431');}
        else if(a.k==='tokenPerChoice'){const n=a.fv==='1'?1:0;parts.push('"'+esc(x.t)+'": '+(n?'egy':'nincs')+' Gold token (az ellenfél választása a lapnál állítható).');if(n)X.createTokens('play a Gold gear token exhausted.',it,parts,refs,1);}
        else if(a.k==='buffBonus'){X.BUFF2[it.pl]=true;parts.push('"'+esc(x.t)+'": ebben a körben '+WHO[it.pl]+' unitjainak buffja +2 Mightot ad (703).');refs.push('703');}
        else if(a.k==='preventAllSA'){X.PREVSA.on=true;parts.push('"'+esc(x.t)+'": '+esc(a.d)+' ('+a.refs+'; levezetés).');refs.push('438.1.b');R.fl=Math.max(R.fl,1);}
        else if(a.k==='choosePerPlayer'){const mp0=(s&&s.mp&&s.mp[xi])||{};const ws=a.who==='all'?['A','B']:[other(it.pl)];const mp:Record<string,string>={};const used=new Set<string>();
          ws.forEach((p:string)=>{const v=mp0[p];if(!v)return;if(a.opts){if(a.opts.includes(v))mp[p]=v;return;}const o=X.O[v];
            const ok=o&&o.zone==='board'&&(a.scope==='notCaster'?o.type==='unit'&&o.ctrl!==it.pl:a.scope==='ownGearKill'?o.type==='gear'&&o.ctrl===p:o.type==='unit'&&o.ctrl===p);
            if(!ok){parts.push(WHOC[p]+' választása ('+esc(o?o.name:v)+') nem felel meg a lap megkötésének, ezért nem számít.');return;}
            if(a.distinct&&used.has(v)){parts.push(WHOC[p]+' választása ('+esc(o.name)+') már erre a spellre választott unit ("that hasn\'t been chosen for this spell"), ezért nem számít.');return;}
            used.add(v);mp[p]=v;});
          if(a.distinct)parts.push('Megkötés: csak olyan unit, amelyet erre a spellre még senki nem választott; két játékosnál egy választás van, ezért ez nem szűkít.');
          it.mp=mp;
          parts.push('"'+esc(x.t)+'": '+ws.map((p:string)=>WHOC[p]+' választása: '+(mp[p]?(X.O[mp[p]]?X.O[mp[p]].name:mp[p]):'nincs megadva')).join('; ')+' (a lapnál állítható, 412.1).');refs.push('412.1');
          if(a.scope==='ownKill'||a.scope==='ownGearKill')ws.forEach((p:string)=>{const v=mp[p];if(v&&X.O[v]&&X.O[v].zone==='board'&&X.O[v].ctrl===p)X.killObj(v,'saját választás',parts,refs,srcName);});}
        else if(a.k==='killRest'||a.k==='killChosen'){const mp=it.mp||{};const chosen=new Set(Object.values(mp));const vs=Object.keys(X.O).filter(id=>X.O[id].zone==='board'&&X.O[id].type==='unit'&&(a.k==='killRest'?!chosen.has(id):chosen.has(id)));vs.forEach(v=>X.killObj(v,'',parts,refs,srcName));if(!vs.length)parts.push('"'+esc(x.t)+'": nincs érintett unit.');}
        else if(a.k==='pfEach'){const mp=it.mp||{};const who=Object.entries(mp).filter(([,v])=>v===a.pick).map(([p])=>p);const ps=who.length?[it.pl,...who]:[];ps.forEach((p:string)=>X.EV.push({k:a.act!,pl:p,n:1}));parts.push('"'+esc(x.t)+'": '+(ps.length?ps.map((p:string)=>WHOC[p]).join(' és ')+' '+(a.act==='draw'?'húz 1-et':'channelöl 1 rune-t'):'senki nem választotta ('+a.pick+')')+'.');}
        else if(a.k==='nextAccel'){X.ACCELNEXT[it.pl]=true;parts.push('"'+esc(x.t)+'": a következő unit, amit '+WHO[it.pl]+' ebben a körben kijátszik, Accelerate-et kap (805.1.b); ha a kijátszáskor kifizetik, ready lép be (805.6).');refs.push('805.1.b','805.6');}
        else if(a.k==='nextReady'){X.READYNEXT[it.pl]=true;parts.push('"'+esc(x.t)+'": a következő unit, amit '+WHO[it.pl]+' ebben a körben kijátszik, ready lép be (143.4.a).');refs.push('143.4.a');}
        else if(a.k==='enterReady'){X.READY[it.pl]=true;parts.push('"'+esc(x.t)+'": a kör hátralevő részében '+WHO[it.pl]+' által kijátszott unitok ready lépnek be (143.4.a).');refs.push('143.4.a');}
        else if(a.k==='spendBuffReady'&&!X.mayDec(srcName+': buff elköltése',srcName)){parts.push('"'+esc(x.t)+'": nem él vele (a lépésnél beállítva), egyik buff sem költődik el (416).');refs.push('416');}
        else if(a.k==='spendBuffReady'){const us=Object.keys(X.O).filter(id=>X.O[id].zone==='board'&&X.O[id].type==='unit'&&X.O[id].ctrl===it.pl&&X.O[id].bu);us.forEach(id=>{if(X.O[id].bun)X.O[id].bun!--;else X.O[id].bu=false;X.O[id].ex=false;X.EV.push({k:'ready',id,name:X.O[id].name,spent:true});});
          parts.push('"'+esc(x.t)+'": '+(us.length?us.map(id=>esc(X.O[id].name)).join(', ')+': a buff elköltve, ready lesz (416); "you may": a játékos unitonként dönt, az elemzés minden buffolt unitnál igennel számol':'nincs buffolt friendly unit')+'.');refs.push('416');}
        else if(a.k==='playcard'&&a.self&&it.fxCard&&/\bplay this spell again\b/i.test(x.t)){parts.push('"'+esc(x.t)+'": a további újrakijátszás ismét "may" döntés; az elemzés itt nem játssza ki újra (különben a lánc nem érne véget).');R.fl=Math.max(R.fl,1);}
        else if(a.k==='playcard'&&x.zDone){parts.push('"'+esc(x.t)+'": a lap unit, az előző utasítással már ide került ('+esc(X.locLabel(X.srcLoc(it)||'base'))+').');}
        else if(a.k==='playcard'){const zac=!a.self&&!(s&&s.plc&&s.plc[xi])&&X.ZC&&it.zAmongCard&&X.O[it.zAmongCard]&&['banish','deck'].includes(X.O[it.zAmongCard].zone)&&/\bplay it\b/i.test(x.t)?it.zAmongCard:null;
          if(zac){parts.push('A kijátszott lap az előző utasítással választott vagy banishelt '+esc(X.O[zac].name)+'.');X.zcMove(zac,'played');it.zAmongCard=null;}
          const sid=it.src||it.selfObj;const pc=zac?X.O[zac].card:a.self?(sid&&X.O[sid]&&X.O[sid].card)||(s&&s.c)||it.fxCard:vsCard(s&&s.plc?s.plc[xi]:'');
          const pcW=pc&&!a.self?costCheck(costCondOf(x.t),pc,X.zctx(it,s)):'';
          if(pcW){x.st='negated';x.ref='206, 359.3.e.6';x.why='a megadott lap ('+pc!.n+') nem felel meg a költségfeltételnek: '+pcW;parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');refs.push('206');}
          else if(!pc&&it.zNone){x.st='skipped';x.why='nincs választott lap, mert a játékos nem élt az előző választással';parts.push('"'+esc(x.t)+'": '+esc(x.why)+'.');}
          else if(!pc){x.why='a kijátszott lapot a builderben kell megadni';parts.push('"'+esc(x.t)+'": kijátszás hatásból (420.3). Melyik lap? Add meg a builderben (Így értelmezem blokk), és az elemzés követi.');R.fl=Math.max(R.fl,1);}
          else{if(a.self&&sid&&X.O[sid]&&X.O[sid].zone==='trash'){const so0=X.O[sid];if(so0.type==='zc')X.zcMove(sid,'played');else{so0.zone='gone';so0.gen=(so0.gen||0)+1;}parts.push(esc(pc.n)+' a trashből kerül kijátszásra.');}
            const pid='p'+(s?s.j:'x')+'_'+xi;const isP=pc.t==='Unit'||pc.t==='Gear';let to=(s&&s.pll&&s.pll[xi])||(/\bhere\b/i.test(x.t)?X.srcLoc(it)||'base':'base');
            it.zLastT=String(pc.t).toLowerCase();it.zLastN=pc.n;if(pc.t==='Unit'&&HERE_NEXT.test((R.INS[xi+1]||{t:''}).t)){to=X.srcLoc(it)||to;R.INS[xi+1].zDone=true;if(to!=='base'&&X.BF[to]&&X.BF[to].ctrl!==it.pl){parts.push('A "play it here" a forrás helye ('+esc(X.locLabel(to))+'), amit nem te irányítasz: a lap erre engedélyt ad (355.2.b), a helyet a kijátszáskor nézi (420.3.b.2).');refs.push('355.2.b','420.3.b.2');}}
            refs.push('420.3','420.3.b');
            if(isP){X.O[pid]={id:pid,name:pc.n,card:pc,ctrl:it.pl,own:it.pl,loc:to,baseOf:it.pl,m:pc.t==='Unit'&&pc.m!=null?+pc.m:null,dmg:0,mods:[],kws:[],zone:'board',type:pc.t==='Unit'?'unit':'gear',ex:false};const erP=X.fxEnter(pc,it.pl,to,pid,s,a.from==='hand'&&!zac);if(pc.t==='Unit')X.O[pid].ex=!erP.ready;X.EV.push({k:'enter',id:pid,name:pc.n,loc:to,from:a.from});
              parts.push(esc(pc.n)+' kijátszva hatásból ('+(zac?'banishmentből':({trash:'trashből',hand:'kézből',banish:'banishmentből',other:'nem kézből'} as Record<string,string>)[a.from!])+', '+esc(X.locLabel(to))+(a.free?', költség nélkül':'')+'). A '+pc.t.toLowerCase()+' azonnal resolve-ol (337.2)'+(pc.t==='Unit'?(erP.ready?', ready lép be ('+erP.why+')':', exhausted lép be (143.4)'):'')+(a.free?'':fxCost(X,pc,x.t,it.pl,s?s.j:999,srcName))+'.'+(erP.note?' '+erP.note:''));X.story.push(Art(pc.n)+' hatásból a boardra kerül: '+X.locLabel(to)+'.');
              X.playTrigs({c:pc,j:-1,pl:it.pl,from:a.from==='hand'?'hand':'other',objId:pid}).forEach((t)=>{X.pushTrig(t);parts.push('Triggerel: '+esc(t.label)+' (420.4.a).');});
              const own=triggersOf(pc).find((t)=>/^when you play (?:me|this)\b/i.test(t.why));if(own){const ti0:ChainItem={kind:'auto',label:pc.n+' play triggere',name:pc.n+' play triggere',src:pid,pl:it.pl,eff:own.eff,why:own.why,list:phrasesTxt(own.eff),tg:(s&&Array.isArray(s.ptg)?s.ptg.slice():[])};const tt=X.autoTg(ti0);X.pushTrig(ti0);parts.push(esc(pc.n)+' play effectje is triggerel'+(tt?' (403.4.b); '+tt:'.'));}}
            else{const fxPl=/^its controller\b/i.test(x.t)&&it.tg[0]&&X.O[it.tg[0]]&&X.O[it.tg[0]].ctrl?X.O[it.tg[0]].ctrl!:it.pl;parts.push((fxPl!==it.pl?'Az újrakijátszó a célpont irányítója ('+WHO[fxPl]+'). ':'')+esc(pc.n)+' spell a chainre kerül, és később resolve-ol (420.3.b)'+(a.free?'':fxCost(X,pc,x.t,fxPl,s?s.j:999,srcName))+'.'+X.fxSpell(pc,fxPl,a.from||'other'));}}}
        else if(a.k==='none'){if(x.manual)parts.push('"'+esc(x.t)+'": a kézi értelmezés szerint nem csinál semmit.');}
        else if(a.k==='delayed'){X.out.delayed.push({t:x.t,who:it.pl,src:srcName,srcId:it.src||it.objId||null,...(it.notedLoc?{loc:it.notedLoc}:{}),on:live.map((ti:number)=>X.O[it.tg[ti]].name),ids:live.map((ti:number)=>it.tg[ti]),n:X.EV.slice(it.ev0||0).filter((e)=>e.k==='zone'&&e.to==='trash'&&X.O[e.id!]&&X.O[e.id!].type!=='spell').length});X.EV.push({k:'delayed',t:x.t});parts.push('Delayed ability jön létre: "'+esc(x.t)+'". A megadott időpontban triggerel, és akkor kerül a chainre (391.2, 392); ez a mostani chainen kívül esik, ezért az elemzés itt nem futtatja le.');refs.push('391.2','392');X.story.push('Delayed hatás jön létre: "'+x.t+'" (később fut le).');}
        else if(a.k==='loseCtrl'){const ids=(prev?prev.tis.map((ti:number)=>it.tg[ti]):[]).filter((v:string)=>v&&X.O[v]&&X.O[v].zone==='board');
          if(!ids.length)parts.push('"'+esc(x.t)+'": nincs a boardon olyan unit, amelynek a kontrollja visszaállna.');
          ids.forEach((v:string)=>{const ob=X.O[v];const to=(ob.until&&ob.until.prev)||ob.own;if(ob.ctrl===it.pl&&to!==it.pl){X.setCtrl(v,to,'391.2','levezetés: a kontroll elvesztésével az előző irányítóhoz kerül vissza');parts.push(esc(ob.name)+' irányítása visszakerül: '+WHO[to!]+' (levezetés).');}else parts.push(esc(ob.name)+': '+WHO[it.pl]+' már nem irányítja, nincs mit elveszíteni.');});x.tis=prev?prev.tis.slice():[];}
        else if(a.k==='fight'){let pt=prev?prev.tis.map((ti:number)=>it.tg[ti]).filter(Boolean):[];let lv=pt.filter((v:string)=>X.onB(v)&&live.some((ti:number)=>it.tg[ti]===v));
          /* "Give a friendly unit +3 [S] this turn. Then choose an enemy unit. They deal ..." (Gentlemen's Duel): "They" are the objects of
             the two earlier instructions together (359.3.e.14), not only of the last one */
          if(pt.length<2){const tis=INS.slice(0,xi).flatMap((y)=>y.tis);pt=[...new Set(tis.map((ti:number)=>it.tg[ti]).filter(Boolean))];
            lv=pt.filter((v:string)=>X.onB(v)&&tis.some((ti:number)=>it.tg[ti]===v&&tgOut[ti]!=='ign'));}
          /* the reflexive trigger of Dragon's Rage: "They" are the moved unit and the unit chosen at its destination */
          if(pt.length<2&&it.rxWith){pt=[it.rxWith,...pt];if(X.onB(it.rxWith))lv=[it.rxWith,...lv];}
          if(lv.length===2&&pt.length===2){const [p1,p2]=lv;const m1=X.mightOf(p1),m2=X.mightOf(p2);
            ([[p1,m2,p2],[p2,m1,p1]] as [string,number|null,string][]).forEach(([v,n,by])=>{if(n==null)return;X.dealDmg(v,n,parts,refs,'forrás: '+X.O[by].name+', 418.6.b.3');});refs.push('418.6.b.3');X.story.push(Art(X.O[p1].name)+' és '+art(X.O[p2].name)+' sebzi egymást ('+m1+' és '+m2+' Might).');}
          else{x.st='ignored';x.ref='359.3.e.14.a, 359.3.e.12';x.why='a két kiválasztott unit közül legalább egy nem érvényes célpont, a Mightja nem elérhető';}}
        /* "Deal damage equal to its Might to all enemy units at a battlefield, then move your unit there." (Stormbringer): the linked unit
           is only the source of the Might (359.3.e.14, 359.3.f.2); the damage goes to every enemy unit at the chosen battlefield */
        else if(a.k==='dmgM'&&a.who==='linked'&&sc&&/\bat a battlefield\b/i.test(x.t)&&!x.tis.length){
          if(!it.mSrc||!X.onB(it.mSrc)){x.st='ignored';x.ref='359.3.e.12, 359.3.e.14.a';x.why='a damage a korábbi utasítás unitjának Mightja, de az a unit már nincs a boardon, így az érték null';}
          else{const enemyAt=(l:string)=>Object.keys(X.O).filter((v)=>{const o=X.O[v];return o.zone==='board'&&o.type==='unit'&&o.ctrl!==it.pl&&o.loc===l;});
            const set=!!(it.dest&&it.dest!=='base');const l=set?it.dest!:(['bf0','bf1'].find((q)=>enemyAt(q).length)||'bf0');it.atBf=l;const vs=enemyAt(l);
            parts.push('"'+esc(x.t)+'": a választott battlefield: '+esc(X.locLabel(l))+(set?'':' (az elemzés az elsőt veszi, ahol enemy unit áll)')+'.');
            vs.forEach((v)=>X.applyTo(v,Object.assign({t:x.t},a),it,parts,refs));if(!vs.length)parts.push('Ott nincs enemy unit, nincs kire hatnia.');}}
        else if(lk&&live.length&&!['other','playcard','token','deck','xp','score','choose','runes','add','restrict'].includes(a.k)&&!((a.k==='empower'||a.k==='disempower')&&X.selfRef(x.t))){const gl=live.filter((ti:number)=>X.O[it.tg[ti]].type==='gear');const tl=(a.k==='detach'||a.k==='attach')&&gl.length?gl:live;
          if(a.k==='attach'&&gl.length&&live.length>gl.length&&!a.toSelf){const u=live.find((ti:number)=>X.O[it.tg[ti]].type==='unit');const G=X.O[it.tg[gl[0]]],U=X.O[it.tg[u!]];if(G.on===U.id){parts.push(esc(G.name)+' már ezen a uniton van, a csatolásnak nincs hatása (435.1.g, 435.1.i); az elemzés ezt Negated-nek veszi (levezetés).');x.st='negated';x.ref='359.3.e.6';it.flL=true;}else{G.on=U.id;G.loc=U.loc;X.EV.push({k:'attach',id:G.id,name:G.name,to:U.id});parts.push('Felcsatolva: '+esc(G.name)+' → '+esc(U.name)+' (435).');refs.push('435');}}
          else tl.forEach((ti:number)=>{const r=X.applyTo(it.tg[ti],Object.assign({t:x.t},a),it,parts,refs);if(r==='neg'){x.st='negated';x.ref='359.3.e.6';}else if(r==='ign'){x.st='ignored';x.ref=a.k==='ctrlUntil'?'359.3.e.16':'359.3.e.6';x.why=a.k==='ctrlUntil'?'a delayed kontroll időtartama már véget ért, mielőtt létrejött volna':'a végrehajtáshoz szükséges információ nem elérhető';}});}
        /* "Deal 4 to that unit and 1 to each other enemy unit there" (Crescent Strike): only the ignored unit drops out of the linked
           instruction (359.3.e.14.a); the battlefield chosen with it is still legal, so its part is executed (359.3.e.8) */
        else if(lk&&prev&&!live.length&&a.k==='dmg'&&EACH_THERE.test(x.t)&&it.tg.some((v:string,ti:number)=>(v==='F0'||v==='F1')&&prev.tis.includes(ti)&&tgOut[ti]!=='ign')){
          const m=EACH_THERE.exec(x.t)!;const bf=it.tg.find((v:string)=>v==='F0'||v==='F1')==='F1'?'bf1':'bf0';let hit=0;
          Object.keys(X.O).forEach(v=>{const ob=X.O[v];if(ob.zone!=='board'||ob.type!=='unit'||ob.loc!==bf||!ob.ctrl||ob.ctrl===it.pl)return;hit++;X.applyTo(v,Object.assign({t:x.t},a,{n:+m[1]}),it,parts,refs);});
          x.st='partial';x.ref='359.3.e.14.a, 359.3.e.8';x.why='a "that unit" rész elmarad (a célpont nem legális), a battlefieldre hivatkozó rész végrehajtódik';
          parts.push('"'+esc(x.t)+'": a "that unit" rész elmarad, mert a célpont nem legális (359.3.e.14.a); a választott battlefield legális marad, ezért '+(hit?'az ottani többi enemy unit megkapja a '+m[1]+' damage-et':'ott nincs másik enemy unit')+' (359.3.e.8).');refs.push('359.3.e.14.a','359.3.e.8');}
        else if(lk&&prev&&!live.length&&a.k!=='other'){x.st='ignored';x.ref='359.3.e.14.a';x.why='a hivatkozott célpont nem érvényes, ezért nincs mire hatnia';}
        else if(!lk&&sc&&sc.here&&!sc.there&&['dmg','kill','stun','hand','banish','recall','ready','exhaust','might','buff','kw'].includes(a.k)&&!x.tis.length&&it.src&&X.O[it.src]&&X.O[it.src].card&&X.O[it.src].card!.t!=='Legend'&&!X.onB(it.src)){x.st='ignored';x.ref='359.3.f.2, 359.3.e.12';x.why='a "here" a forrás helyére hivatkozik a végrehajtáskor, a forrás már nincs a boardon, ezért az információ null';parts.push('"'+esc(x.t)+'": Ignored, a "here" a végrehajtáskor nem elérhető, mert a forrás elhagyta a boardot (359.3.f.2, 359.3.e.12).');refs.push('359.3.f.2','359.3.e.12');}
        else if(!lk&&sc&&['dmg','kill','stun','hand','banish','recall','ready','exhaust','might','buff'].includes(a.k)&&!x.tis.length){const hereLoc=sc.there?(it.tg.find((v:string)=>v==='F0'||v==='F1')==='F1'?'bf1':'bf0'):X.srcLoc(it);let hit=0;
          Object.keys(X.O).forEach(v=>{const ob=X.O[v];if(ob.zone!=='board'||ob.type!==sc.type)return;if(sc.rel==='enemy'&&ob.ctrl===it.pl)return;if(sc.rel==='friendly'&&ob.ctrl!==it.pl)return;if(sc.maxM!=null&&!((X.mightOf(v)??99)<=+sc.maxM))return;if((sc.here||sc.there)&&ob.loc!==hereLoc)return;if(sc.atbf&&ob.loc==='base')return;if(sc.inbase&&ob.loc!=='base')return;if(sc.other&&v===it.src)return;if(sc.other&&/\ball other\b/i.test(x.t)&&R.lastT&&R.lastT.tis.some((ti:number)=>it.tg[ti]===v))return;hit++;X.applyTo(v,Object.assign({t:x.t},a),it,parts,refs);});
          if(!hit)parts.push('"'+esc(x.t)+'": nincs olyan lap a boardon, amire hatna.');}
        else if(a.k==='move'&&X.selfRef(x.t)&&!x.tis.length&&it.src&&X.O[it.src]&&X.O[it.src].card&&X.O[it.src].card!.t!=='Legend'&&!X.onB(it.src)){x.st='ignored';x.ref='359.3.e.6, 359.3.f.2';x.why='a forrásra ("me") hivatkozik, de a forrás már nincs a boardon, az információ nem elérhető';}
        else if(a.k==='banish'&&/\bbanish this\b/i.test(x.t)&&it.objId&&X.O[it.objId]&&X.O[it.objId].type==='spell'){it.banSelf=true;parts.push('A spell a resolve után a trash helyett a Banishmentbe kerül (428).');refs.push('428');}
        else if((X.selfRef(x.t)||a.fromPlayed)&&['ready','exhaust','might','kw','empower','disempower','kill','banish','recall','buff','stun','heal','dmg','setbase'].includes(a.k)&&!(a.k==='might'&&!a.self&&!/\bme\b/i.test(x.t))){
          if(it.src&&(X.onB(it.src!)||(X.O[it.src!]&&X.O[it.src!].zone==='legend'))){if(a.k==='disempower'){X.O[it.src!].emp=false;parts.push(esc(X.O[it.src!].name)+' disempowered lesz.');}else if(a.k==='empower'){X.O[it.src!].emp=true;X.EV.push({k:'empower',id:it.src,name:X.O[it.src!].name});parts.push(esc(X.O[it.src!].name)+' Empowered lesz (442).');refs.push('442');X.story.push(Art(X.O[it.src!].name)+' Empowered lesz.');}else{if(a.fromPlayed)parts.push('A kijátszott lap ('+esc((it.trigBy&&it.trigBy.n)||'?')+') Energy költsége: '+((it.trigBy&&it.trigBy.e)||0)+'.');const r=X.applyTo(it.src,Object.assign({t:x.t},a,a.fromPlayed?{n:+((it.trigBy&&it.trigBy.e)||0)}:{}),it,parts,refs);if(r==='neg'){x.st='negated';x.ref='359.3.e.6';}}}
          else{x.st='ignored';x.ref='359.3.e.6, 359.3.f.2';x.why='a forrásra ("me", "this") hivatkozik, de a forrás már nincs a boardon, az információ nem elérhető';}}
        else if(a.k==='attach'&&a.toSelf&&prev){x.st='ignored';x.ref='359.3.e.14.a';x.why='a csatolandó lap nem érvényes';}
        else if(a.k==='ctrlUntil'&&a.until==='src'&&!(it.src&&X.onB(it.src!))){x.st='ignored';x.ref='359.3.e.16';x.why='a delayed kontroll időtartama ("until I leave the board") már véget ért, mielőtt létrejött volna, ezért nem jön létre';parts.push('"'+esc(x.t)+'": '+esc(srcName.replace(/ triggere$/,''))+' már nincs a boardon, ezért a kontroll nem változik, egy pillanatra sem (359.3.e.16).');refs.push('359.3.e.16');}
        else if(['dmg','kill','stun','hand','banish','recall','base','move','might','buff','ready','exhaust','counter'].includes(a.k)&&!lk&&!x.tis.length&&it.kind!=='auto'){parts.push('"'+esc(x.t)+'": nincs kiválasztott célpont vagy hatókör, ezért nincs mire hatnia.');}
        else if(a.k==='other'||a.k==='playcard'||a.k==='replay'||a.unsure){parts.push('"'+esc(x.t)+'": lefut, ezt az elemzés nem követi részletesen.');R.fl=Math.max(R.fl,1);}
        else if(a.k==='runes'&&X.RPK[it.pl]&&/^(?:you may )?ready\b|\bready (?:up to \d+ |your )?runes\b/i.test(x.t)){const um=/up to (\d+)/i.exec(x.t);const ex=X.poolIds(it.pl).filter((id)=>X.O[id].ex);const k=um?Math.min(+um[1],ex.length):ex.length;ex.slice(0,k).forEach((id)=>{X.O[id].ex=false;});
          parts.push('"'+esc(x.t)+'": '+(k?ex.slice(0,k).map((id)=>esc(X.O[id].name)).join(', ')+' ready lesz (a megadott rune poolból)':'nincs exhausted rune a megadott poolban')+'.');}
        else if(['token','deck','xp','score','runes','choose','add','pay','costmod','restrict','showoff','win','extraturn','perm'].includes(a.k)){
          if(a.k==='token'&&HERE_TOKEN(a.tokenText||x.t)&&it.src&&X.O[it.src]&&X.O[it.src].card&&X.O[it.src].card!.t!=='Legend'&&!X.onB(it.src)){x.st='ignored';x.ref='359.3.f.2, 359.3.e.12';x.why='a "here" a forrás helyére hivatkozik a végrehajtáskor, a forrás már nincs a boardon, ezért a hely null, token nem jön létre';parts.push('"'+esc(x.t)+'": Ignored, a "here" a végrehajtáskor nem elérhető, mert a forrás elhagyta a boardot; token nem jön létre (359.3.f.2, 359.3.e.12).');refs.push('359.3.f.2','359.3.e.12');}
          else if(a.k==='token'){if(a.exhSelf&&it.src&&X.O[it.src]){X.O[it.src].ex=true;parts.push(esc(X.O[it.src].name)+' exhausted lesz (a token ára).');}R.made=(R.made||[]).concat(X.createTokens(a.tokenText||x.t,it,parts,refs,1));}else{const L:Record<string,string>={win:'a játék megnyerése, ha a feltétel teljesül',extraturn:'extra kör (735), a chainet nem érinti',perm:'engedély vagy tiltás a kör hátralevő részére, a chain lefutását nem érinti',deck:'pakli művelet (felfedés, recycle, Predict)',xp:'XP változás',score:'pontszerzés',runes:'rune-ok readyre állítása',choose:'választás',add:'erőforrás hozzáadása',pay:'költség fizetése az utasításon belül (204.3.a)',costmod:'költségmódosítás, a chain lefutását nem érinti',restrict:'korlátozás, a chain lefutását nem érinti',showoff:'Show Off (832)'};parts.push('"'+esc(x.t)+'": '+L[a.k]+'.');X.EV.push({k:a.k,pl:it.pl,t:x.t});}}
        else if(x.manual&&a.k!=='other')parts.push('"'+esc(x.t)+'": kézzel '+(OV_LBL[a.k]||a.k)+' műveletre állítva, de nincs mire hatnia (nincs célpontja, és nem linked).');};
}
