import type { NextApiRequest, NextApiResponse } from "next";
import { withAudit } from "@/middlewares/withAudit";
import { getCemService } from "@/services/redeService";
import { cachedGet, size } from "@/api/inMemoryCache";

type Ok = {
  value: any[];
  cache: "hit" | "miss";
  count: number;
  size: number;
};
type Err = { message: string };

/**
 * GET /api/protected/churches/:churchid/redes/_cached
 *
 * Endpoint privado para o seletor de rede (CEM) voltar com resposta rápida:
 *  - Cache em memória (5 min), sem headers públicos expondo o estado.
 *  - Em cache → JSON `value`, `cache: "hit"`.
 *  - Fora de cache → JSON `value`, `cache: "miss"`.
 *  - Rotas de escrita (POST / PUT / DELETE em `redes`) invalidam a chave.
 */
const TTL_MS = 5 * 60 * 1000; // 5 min

async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== "GET") {
    return res.status(405).json({ message: "Método não permitido" });
  }

  const churchId = req.query.churchid as string;
  if (!churchId) {
    return res.status(400).json({ message: "churchid é obrigatório" });
  }

  try {
    const { value, cache } = await cachedGet(`${churchId}:redes`, TTL_MS, () =>
      getCemService(churchId)
    );
    return res.status(200).json({ value, cache, count: value.length, size: size() });
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Erro interno" });
  }
}

export default withAudit(handler);