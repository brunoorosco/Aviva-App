import { withAudit } from '@/middlewares/withAudit';
import type { NextApiRequest, NextApiResponse } from 'next'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/pages/api/auth/[...nextauth]'
import { CellsModel } from '@/domain/models/cells'
import { createMinisterioService, getMinisterioService } from '@/services/ministerioService'

type Error = {
  message: string
}

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CellsModel[] | Error>
) {
  const churchId = req.query.churchid as string

  const session = await getServerSession(req, res, authOptions);
  const userRoles = [session?.user?.role, ...(session?.user?.permission ?? [])].filter(Boolean) as string[];
  const isAdmin = userRoles.includes('admin');
  // Criar ministério: somente admin.
  const canCreateMinisterio = isAdmin;

  if (req.method === 'POST') {
    if (!canCreateMinisterio) {
      return res.status(403).json({ message: 'Apenas administradores podem criar ministérios.' })
    }
    const saved = await createMinisterioService(req.body, churchId)
    return res.status(200).json(saved)
  }

  if (req.method === 'GET') {
    const { churchid } = req.query
    const cem = await getMinisterioService(churchid as string)
    return res.status(200).json(cem as CellsModel[])
  }

  return res.status(204)
}

export default withAudit(handler);