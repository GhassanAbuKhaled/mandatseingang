import { DEMO_STICHTAG, kalendertag } from 'api/browser';
import { useSession } from './session.ts';

/**
 * „Heute“ für Fristen und den Stand (`JJJJ-MM-TT`): in der Demo der Stichtag (20.12.2026), auf
 * den sich die Beispiele und die aufgezeichneten Antworten beziehen; sonst der echte Tag in Berlin.
 */
export function useHeute(): string {
  return useSession().mode === 'demo' ? kalendertag(DEMO_STICHTAG) : kalendertag(new Date());
}
