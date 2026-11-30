import { useEffect, useState } from 'react';
import type { Card } from '../../domain/data/schema';
import type { HowBlock } from '../../domain/chain/howto';
import { refHash } from '../../domain/rules/refs';

const refLinks = (r: string) => r.split(/,\s*/).filter(Boolean).map((x) => <a key={x} href={refHash(x)} data-ref={x}>{x}</a>);

/** "Működés lépésenként": a lap szövegének számozott lépései (domain/chain/howto.ts, a Chain elemző felbontásával), lustán töltve. */
export function HowItWorks({ card }: { card: Card }) {
  const [blocks, setBlocks] = useState<HowBlock[] | null>(null);
  useEffect(() => { let on = true; setBlocks(null); import('../../domain/chain/howto').then((m) => on && setBlocks(m.howItWorks(card))); return () => { on = false; }; }, [card]);
  if (!blocks || !blocks.length) return null;
  return (
    <details className="tp how" open>
      <summary><span className="tt">Működés lépésenként</span><span className="why">a lap szövege sorrendben, egy lépés egy mondat; az idézet a hatályos angol szöveg</span></summary>
      {blocks.map((b, i) => (
        <div key={i} className="how-b">
          <h4>{b.title}</h4>
          <ol>{b.steps.map((s, k) => <li key={k}>{s.t}{s.r && <span className="how-r"> {refLinks(s.r)}</span>}</li>)}</ol>
        </div>
      ))}
    </details>
  );
}
