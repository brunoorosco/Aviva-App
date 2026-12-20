import handler from "@/pages/api/protected/churches/[churchid]/ministerios/[ministerioid]/index";
import createHandler from "@/pages/api/protected/churches/[churchid]/ministerios/index";

jest.mock("@/services/ministerioService", () => ({
  deleteMinisterioService: jest.fn(),
  getMinisterioByIdService: jest.fn(),
  updateMinisterioService: jest.fn(),
  createMinisterioService: jest.fn(),
}));

jest.mock("@/middlewares/withAudit", () => ({
  withAudit: (h: any) => h,
}));

jest.mock("next-auth", () => ({
  getServerSession: jest.fn(),
}));

jest.mock("@/pages/api/auth/[...nextauth]", () => ({
  authOptions: {},
}));

const { deleteMinisterioService, getMinisterioByIdService, updateMinisterioService, createMinisterioService } = require("@/services/ministerioService");
const { getServerSession } = require("next-auth");

const makeCtx = (method: string, session: any) => {
  const req: any = {
    method,
    query: { churchid: "church-1", ministerioid: "ministerio-1" },
  };
  getServerSession.mockResolvedValue(session);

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

  return {
    req,
    res,
    async then(): Promise<{ status: number; body: any }> {
      await handler(req, res);
      return { status, body };
    },
  };
};

describe("API /ministerios/[ministerioid] (permissões)", () => {
  beforeEach(() => {
    deleteMinisterioService.mockReset();
    getMinisterioByIdService.mockReset();
    updateMinisterioService.mockReset();
    createMinisterioService.mockReset();
    getServerSession.mockReset();
  });

  it("GET sempre disponível (sem permissão)", async () => {
    getMinisterioByIdService.mockResolvedValue({ _id: "ministerio-1", name: "Louvor" });
    const { status, body } = await makeCtx("GET", null).then();
    expect(status).toBe(200);
    expect(body.name).toBe("Louvor");
  });

  it("DELETE somente admin -> 403 para ADMIN_MINISTERO", async () => {
    const session = {
      user: {
        role: "lider",
        permission: ["ADMIN_MINISTERO"],
      },
    };
    const { status } = await makeCtx("DELETE", session).then();
    expect(status).toBe(403);
    expect(deleteMinisterioService).not.toHaveBeenCalled();
  });

  it("DELETE sem permissão -> 403", async () => {
    const { status } = await makeCtx("DELETE", null).then();
    expect(status).toBe(403);
    expect(deleteMinisterioService).not.toHaveBeenCalled();
  });

  it("PUT (editar) ADMIN_MINISTERO que é líder -> 200 e chama o service", async () => {
    // getMinisterioByIdService é chamado 2x (GET retorna o mesmo doc para checar líder + chamar o update)
    getMinisterioByIdService.mockResolvedValue({
      _id: "ministerio-1",
      name: "Louvor",
      lideres: [{ _id: "user-1", name: "Ana" }],
    });
    updateMinisterioService.mockResolvedValue({ _id: "ministerio-1", name: "Louvor 2" });
    const session = {
      user: {
        _id: "user-1",
        role: "lider",
        permission: ["ADMIN_MINISTERO"],
      },
    };
    const { status, body } = await makeCtx("PUT", session).then();
    expect(status).toBe(200);
    expect(body.name).toBe("Louvor 2");
  });

  it("PUT (editar) ADMIN_MINISTERO que NÃO é líder -> 403", async () => {
    getMinisterioByIdService.mockResolvedValue({
      _id: "ministerio-1",
      name: "Louvor",
      lideres: [{ _id: "outro-user", name: "Ana" }],
    });
    const session = {
      user: {
        _id: "user-1",
        role: "lider",
        permission: ["ADMIN_MINISTERO"],
      },
    };
    const { status } = await makeCtx("PUT", session).then();
    expect(status).toBe(403);
    expect(updateMinisterioService).not.toHaveBeenCalled();
  });

  it("PUT (editar) sem permissão -> 403", async () => {
    const { status } = await makeCtx("PUT", null).then();
    expect(status).toBe(403);
    expect(updateMinisterioService).not.toHaveBeenCalled();
  });

  it("DELETE com role admin -> 200", async () => {
    deleteMinisterioService.mockResolvedValue({ ok: true });
    const session = {
      user: {
        role: "admin",
        permission: [],
      },
    };
    const { status } = await makeCtx("DELETE", session).then();
    expect(status).toBe(200);
    expect(deleteMinisterioService).toHaveBeenCalled();
  });
});

describe("API POST /ministerios (criar - somente admin)", () => {
  beforeEach(() => {
    createMinisterioService.mockReset();
    getServerSession.mockReset();
  });

  const call = async (session: any) => {
    const req: any = {
      method: "POST",
      query: { churchid: "church-1" },
      body: { name: "Louvor" },
    };
    getServerSession.mockResolvedValue(session);
    const res: any = {};
    let s = 200;
    let b: any;
    res.status = (x: number) => ((s = x), res);
    res.json = (x: any) => ((b = x), res);
    await createHandler(req, res);
    return { status: s, body: b };
  };

  it("POST sem admin -> 403", async () => {
    const session = { user: { role: "lider", permission: ["ADMIN_MINISTERO"] } };
    const { status } = await call(session);
    expect(status).toBe(403);
    expect(createMinisterioService).not.toHaveBeenCalled();
  });

  it("POST com ADMIN_MINISTERO (não admin) -> 403", async () => {
    const session = { user: { role: "secretaria", permission: ["ADMIN_MINISTERO"] } };
    const { status } = await call(session);
    expect(status).toBe(403);
    expect(createMinisterioService).not.toHaveBeenCalled();
  });

  it("POST com role admin -> 200 e chama o service", async () => {
    createMinisterioService.mockResolvedValue({ _id: "m1", name: "Louvor" });
    const session = { user: { role: "admin", permission: [] } };
    const { status, body } = await call(session);
    expect(status).toBe(200);
    expect(createMinisterioService).toHaveBeenCalledTimes(1);
    expect(body._id).toBe("m1");
  });
});