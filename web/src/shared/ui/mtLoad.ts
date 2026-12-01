/* "Mi történik, ha..." táblázat betöltése: 24 lusta chunk (src/domain/chain/mitortenik/mt_<n>.json, generátor: unit/gen/mtgen.gen.ts),
   a lap chunkja a nevéből (mtChunkOf). Ez a modul maga is lusta (a kártya-ablak dinamikusan tölti), így a kezdő letöltés nem nő. */
import { mtChunkOf, mtDecode } from '../../domain/chain/mtTable';
import type { MtBlock, MtChunk } from '../../domain/chain/mtTable';

const MT_FILES = import.meta.glob<{ default: MtChunk }>('../../domain/chain/mitortenik/mt_*.json');
export async function mtLoad(name: string): Promise<MtBlock[] | null> {
  const f = MT_FILES['../../domain/chain/mitortenik/mt_' + mtChunkOf(name) + '.json'];
  return f ? mtDecode((await f()).default, name) : null;
}
