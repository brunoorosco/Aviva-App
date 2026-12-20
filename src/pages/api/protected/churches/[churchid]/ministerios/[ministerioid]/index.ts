import { withAudit } from '@/middlewares/withAudit';
import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/pages/api/auth/[...nextauth]";
import { 
  deleteMinisterioService, 
  getMinisterioByIdService, 
  updateMinisterioService 
} from "@/services/ministerioService";

interface Error {
  message: string;
}

async function handler(req: NextApiRequest, res: NextApiResponse<any | null>) {
  const churchId = req.query.churchid as string;
  const ministerioId = req.query.ministerioid as string;

  const session = await getServerSession(req, res, authOptions);
  const userRoles = [session?.user?.role, ...(session?.user?.permission ?? [])].filter(Boolean) as string[];
  const isAdmin = userRoles.includes('admin');
  // Excluir o ministério: somente admin. Editar (description): admin OU ADMIN_MINISTERO líder.
  const canDeleteMinisterio = isAdmin;

  // ADMIN_MINISTERO só edita quando é líder do ministério.
  const userId = (session?.user as any)?._id || session?.user?.id;
  let canEditMinisterio = isAdmin;
  if (!canEditMinisterio && userRoles.includes('ADMIN_MINISTERO')) {
    const ministerio = await getMinisterioByIdService(churchId, ministerioId);
    canEditMinisterio = (ministerio?.lideres || []).some(
      (l: any) => String(l._id) === String(userId),
    );
  }

  try {
    if (req.method === "GET") {
      const ministerio = await getMinisterioByIdService(churchId, ministerioId);
      if (!ministerio) {
        return res.status(404).json({ message: `Ministério [${ministerioId}] não encontrado.` });
      }
      return res.status(200).json(ministerio);
    } else if (req.method === "DELETE") {
      if (!canDeleteMinisterio) {
        return res.status(403).json({ message: "Apenas administradores podem excluir um ministério." });
      }
      const deleted = await deleteMinisterioService(churchId, ministerioId);
      return res.status(200).json(deleted);
    } else if (req.method === "PUT") {
      if (!canEditMinisterio) {
        return res.status(403).json({ message: "Sem permissão: ADMIN_MINISTERO" });
      }
      const updated = await updateMinisterioService(churchId, ministerioId, req.body);
      return res.status(200).json(updated);
    } else {
      return res.status(405).json({ message: "Method not allowed" });
    }
  } catch (error: any) {
    console.error("Error in ministerios API:", error);
    return res.status(500).json({ message: error.message || "Internal server error" });
  }
}

export default withAudit(handler);