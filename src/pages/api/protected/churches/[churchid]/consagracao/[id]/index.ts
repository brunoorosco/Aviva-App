import { withAudit } from "@/middlewares/withAudit";
import {
  addConsagratedService,
  addConsagratedUsersService,
  getConsagracaoByIdService,
  patchConsagratedService,
} from "@/services/consagracao";
import { NextApiRequest, NextApiResponse } from "next";
import { TMinisterialLevel } from "@/domain/models/ministerial";

type PatchPayload = {
  role?: string;
  add?: {
    id: string;
    name: string;
    rede?: { _id: string; name: string } | string;
    role?: TMinisterialLevel;
    nextRole?: TMinisterialLevel;
  }[];
  remove?: string[];
};

async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const churchId = (req.query?.churchid as string) || "";
    const consagracaoId = (req.query?.id as string) || "";

    if (req.method == "PUT") {
      const body = req.body as PatchPayload | { users?: { name: string; id: string; rede: string; role: string; nextRole: string }[] };
      let result;
      if (body && (body as PatchPayload).add) {
        const p = body as PatchPayload;
        result = await patchConsagratedService(
          churchId,
          consagracaoId,
          p.role || (p.add?.[0]?.nextRole ?? ""),
          p.add ?? [],
          p.remove ?? [],
        );
      } else if (body && (body as { users?: unknown[] }).users) {
        // Formato antigo (array flat de users)
        result = await addConsagratedService(
          churchId,
          consagracaoId,
          (body as { users: any[] }).users as any,
        );
      } else {
        res.status(400).json({ error: "Payload inválido. Envie { role, add, remove } ou { users: [...] }" });
        return;
      }
      res.status(200).json(result);
    } else if (req.method == "POST") {
      const users = await addConsagratedUsersService(churchId, consagracaoId, req.body);
      res.send(users);
    } else if (req.method == "GET") {
      const casas = await getConsagracaoByIdService(churchId, consagracaoId);
      res.send(casas);
    } else {
      res.send("");
    }
  } catch (error) {
    //@ts-ignore
    console.error(error);
    res.status(400).json({ error: "Falha na conexão com tb usuário" });
  }
};

export default withAudit(handler);