import { ProviderError } from './types.ts';

/**
 * Führt `run` mit Abbruchsignal aus und bricht nach `timeoutMs` mit einem `ProviderError` ab.
 * Das Rennen mit dem Timer stellt sicher, dass auch ein Aufruf endet, der das Signal ignoriert.
 */
export async function withTimeout<T>(
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ProviderError(`Zeitüberschreitung nach ${timeoutMs} ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Parst Text als JSON oder wirft einen `ProviderError`. */
export function parseJsonAnswer(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new ProviderError('Die Antwort des Anbieters ist kein gültiges JSON', { cause: error });
  }
}
