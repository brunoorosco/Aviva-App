import {
  cachedGet,
  invalidRedesCache,
  clear,
  size,
} from "@/api/inMemoryCache";

describe("api/inMemoryCache.cachedGet", () => {
  afterEach(() => clear());

  it("carrega via loader quando não há entry (miss)", async () => {
    const loader = jest.fn().mockResolvedValue([{ name: "A" }]);
    const { value, cache } = await cachedGet("x:redes", 1000, loader);
    expect(cache).toBe("miss");
    expect(value).toEqual([{ name: "A" }]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("serve do cache (hit) dentro do TTL", async () => {
    const loader = jest.fn().mockResolvedValue([{ name: "A" }]);
    await cachedGet("x:redes", 1000, loader);
    const second = await cachedGet("x:redes", 1000, loader);
    expect(second.cache).toBe("hit");
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("recarrega após o TTL expirar (re-miss)", async () => {
    const loader1 = jest.fn().mockResolvedValue([{ name: "A" }]);
    const loader2 = jest.fn().mockResolvedValue([{ name: "A", v: 2 }]);

    await cachedGet("x:redes", 10, loader1);
    // força expiração do TTL
    await new Promise((r) => setTimeout(r, 15));
    const second = await cachedGet("x:redes", 10, loader2);

    expect(second.cache).toBe("miss");
    expect(loader1).toHaveBeenCalledTimes(1);
    expect(loader2).toHaveBeenCalledTimes(1);
  });

  it("não armazena valor quando o loader throw e permite retry", async () => {
    const loader1 = jest.fn().mockRejectedValue(new Error("boom"));
    const loader2 = jest.fn().mockResolvedValue([{ name: "A" }]);

    await expect(cachedGet("x:redes", 1000, loader1)).rejects.toThrow("boom");

    // Um novo get com outro loader funciona normalmente.
    const ok = await cachedGet("x:redes", 1000, loader2);
    expect(ok.cache).toBe("miss");
    expect(ok.value).toEqual([{ name: "A" }]);
  });

  it("dedup: dois gets concorrentes compartimentam o loader em voo", async () => {
    const loader = jest.fn().mockImplementation(() =>
      new Promise((r) => setTimeout(() => r([{ name: "A" }]), 20))
    );

    const [a, b] = await Promise.all([
      cachedGet("x:redes", 1000, loader),
      cachedGet("x:redes", 1000, loader),
    ]);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(a.value).toEqual([{ name: "A" }]);
    expect(b.value).toEqual([{ name: "A" }]);
  });

  it("invalidRedesCache força re-load na próxima leitura", async () => {
    const loader = jest.fn().mockResolvedValue([{ name: "A" }]);
    await cachedGet("x:redes", 1000, loader);
    invalidRedesCache("x:redes");
    const second = await cachedGet("x:redes", 1000, loader);
    expect(second.cache).toBe("miss");
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("invalidRedesCache não afeta chaves que não terminam com :redes", async () => {
    await cachedGet("x:outro", 1000, jest.fn().mockResolvedValue([]));
    expect(size()).toBe(1);
    invalidRedesCache("x:outro"); // ignora por não terminar com ":redes"
    expect(size()).toBe(1);
    invalidRedesCache("x:redes"); // afeta apenas a chave :redes; inexistente, mas sem erro
    expect(size()).toBe(1);
    clear();
    expect(size()).toBe(0);
  });

  it("size() reflete o número de slots em uso", async () => {
    expect(size()).toBe(0);
    await cachedGet("a:redes", 1000, jest.fn().mockResolvedValue([]));
    expect(size()).toBe(1);
    clear();
    expect(size()).toBe(0);
  });
});