import { withAudit } from '@/middlewares/withAudit';
import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/pages/api/auth/[...nextauth]";
import { addMembroMinisterioService, removeMembroMinisterioService, getMinisterioByIdService } from "@/services/ministerioService";

async function handler(req: NextApiRequest, res: NextApiResponse<any | null>) {
  const churchId = req.query.churchid as string;
  const ministerioId = req.query.ministerioid as string;

  const session = await getServerSession(req, res, authOptions);
  const userRoles = [session?.user?.role, ...(session?.user?.permission ?? [])].filter(Boolean) as string[];
  const isAdmin = userRoles.includes('admin');

  // ADMIN_MINISTERO só pode mexer nos ministérios em que é líder.
  const userId = (session?.user as any)?._id || session?.user?.id;
  let canEditMinisterio = isAdmin;
  if (!canEditMinisterio && userRoles.includes('ADMIN_MINISTERO')) {
    const ministerio = await getMinisterioByIdService(churchId, ministerioId);
    canEditMinisterio = (ministerio?.lideres || []).some(
      (l: any) => String(l._id) === String(userId),
    );
  }

  if (req.method === "POST") {
    if (!canEditMinisterio) {
      return res.status(403).json({ message: "Você só pode gerenciar ministérios em que é líder." });
    }
    // Adiciona um membro ou líder
    const { userId, userName, tipo } = req.body;
    
    if (!userId || !userName || !tipo) {
      return res.status(400).json({ message: "Missing required fields: userId, userName, tipo" });
    }
    
    if (tipo !== 'membro' && tipo !== 'lider') {
      return res.status(400).json({ message: "tipo must be 'membro' or 'lider'" });
    }
    
    try {
      const result = await addMembroMinisterioService(churchId, ministerioId, userId, userName, tipo);
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(500).json({ message: error.message });
    }
  } else if (req.method === "DELETE") {
    if (!canEditMinisterio) {
      return res.status(403).json({ message: "Você só pode gerenciar ministérios em que é líder." });
    }
    // Remove um membro ou líder
    const { userId, tipo } = req.body;
    
    if (!userId || !tipo) {
      return res.status(400).json({ message: "Missing required fields: userId, tipo" });
    }
    
    if (tipo !== 'membro' && tipo !== 'lider') {
      return res.status(400).json({ message: "tipo must be 'membro' or 'lider'" });
    }
    
    try {
      const result = await removeMembroMinisterioService(churchId, ministerioId, userId, tipo);
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(500).json({ message: error.message });
    }
  } else {
    return res.status(405).json({ message: "Method not allowed" });
  }
}

export default withAudit(handler);