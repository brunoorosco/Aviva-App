/**
 * Cache em memória para payloads de listas estáveis (ex.: redes/CEMs) dentro
 * da mesma instância do processo Next (`pages/api`).
 *
 * - Chave: string (ex.: `${churchId}:redes`).
 * - TTL: por entrada, em ms.
 * - Dedup: se dois `cachedGet` dispararem o mesmo loader em paralelo,
 *   compartilham a Promise em voo (evita N+1 de calls concorrentes).
 * - Sem dependências externas.
 */

type Entry<T> = { value: T; expiresAt: number };

const store = new Map<string, Entry<any>>();
const inFlight = new Map<string, Promise<any>>();

export async function cachedGet<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<{ value: T; cache: "hit" | "miss" }> {
  const now = Date.now();

  // 1. Resposta pronta?
  const existing = store.get(key);
  if (existing && existing.expiresAt > now) {
    return { value: existing.value, cache: "hit" };
  }

  // 2. Loader em voo para esta chave? Reaproveita.
  const pending = inFlight.get(key);
  if (pending) {
    const value = await pending;
    return { value, cache: "miss" };
  }

  // 3. Cria e registra o loader.
  const runner = (async () => {
    try {
      const value = await loader();
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    } finally {
      // `inFlight` é sempre limpado abaixo do await em `finally`.
    }
  })();

  inFlight.set(key, runner);
  try {
    const value = await runner;
    return { value, cache: "miss" };
  } finally {
    inFlight.delete(key);
  }
}

/** Invalidation forçada — chamada por rotas de escrita. *
 * Silencioso: nunca lança, mesmo para chaves inexistentes.
 */
export function invalidRedesCache(key: string): void {
  // Limitado à prefix `:redes` para não invalidar qualquer outra chave.
  if (typeof key === "string" && key.endsWith(":redes")) {
    store.delete(key);
  }
}

/** Limpa tudo (útil em testes). */
export function clear(): void {
  store.clear();
  inFlight.clear();
}

/** Quantas entradas existem hoje (diagnóstico). */
export function size(): number {
  return store.size;
}