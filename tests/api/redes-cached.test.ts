import handler from "@/pages/api/protected/churches/[churchid]/redes/_cached";
import { clear, size } from "@/api/inMemoryCache";

jest.mock("@/services/redeService", () => ({
  getCemService: jest.fn(),
}));

jest.mock("@/middlewares/withAudit", () => ({
  withAudit: (h: any) => h,
}));

const { getCemService } = require("@/services/redeService");

const makeCtx = (url: string) => {
  const req: any = {
    method: "GET",
    url,
    query: { churchid: "church-1" },
  };
  const res: any = {};
  let status = 200;
  let body: any;
  res.status = (s: number) => {
    status = s;
    return res;
  };
  res.json = (b: any) => {
    body = b;
    return res;
  };
  res.headersSent = false;
  return {
    req,
    res,
    async then(): Promise<{ status: number; body: any }> {
      await handler(req, res);
      return { status, body };
    },
  };
};

describe("GET /redes/_cached", () => {
  beforeEach(() => {
    clear();
    getCemService.mockReset();
  });

  it("primeira chamada cai no loader e responde cache=miss", async () => {
    getCemService.mockResolvedValue([{ name: "A" }, { name: "B" }]);
    const { status, body } = await makeCtx(
      "/api/protected/churches/church-1/redes/_cached"
    ).then();
    expect(status).toBe(200);
    expect(body.cache).toBe("miss");
    expect(body.count).toBe(2);
    expect(getCemService).toHaveBeenCalledTimes(1);
    expect(getCemService).toHaveBeenCalledWith("church-1");
  });

  it("segunda chamada, mesmo loader, responde cache=hit", async () => {
    getCemService.mockResolvedValue([{ name: "A" }, { name: "B" }]);
    await makeCtx("/x").then();
    const { status, body } = await makeCtx("/x").then();
    expect(status).toBe(200);
    expect(body.cache).toBe("hit");
    expect(body.count).toBe(2);
    expect(getCemService).toHaveBeenCalledTimes(1);
  });

  it("responde 405 para POST/PUT/DELETE", async () => {
    for (const m of ["POST", "PUT", "DELETE"]) {
      const { status, body } = await (async () => {
        const req: any = {
          method: m,
          query: { churchid: "church-1" },
        };
        const res: any = {};
        let s = 200;
        let b: any;
        res.status = (x: number) => ((s = x), res);
        res.json = (x: any) => ((b = x), res);
        await handler(req, res);
        return { status: s, body: b };
      })();
      expect(status).toBe(405);
      expect(body.message).toBeDefined();
    }
  });

  it("exige churchid", async () => {
    const req: any = { method: "GET", query: {} };
    const res: any = {};
    let s = 200;
    let b: any;
    res.status = (x: number) => ((s = x), res);
    res.json = (x: any) => ((b = x), res);
    await handler(req, res);
    expect(s).toBe(400);
    expect(b.message).toMatch(/churchid/);
  });

  it("propaga erro interno do loader com 500 + message", async () => {
    getCemService.mockRejectedValue(new Error("db down"));
    const req: any = { method: "GET", query: { churchid: "church-1" } };
    const res: any = {};
    let s = 200;
    let b: any;
    res.status = (x: number) => ((s = x), res);
    res.json = (x: any) => ((b = x), res);
    await handler(req, res);
    expect(s).toBe(500);
    expect(b.message).toMatch(/db down/);
  });
});