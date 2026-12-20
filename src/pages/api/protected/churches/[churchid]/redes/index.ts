import { withAudit } from '@/middlewares/withAudit';
import type { NextApiRequest, NextApiResponse } from 'next'
import { createCemService, getCemService } from '@/services/redeService'
import { invalidRedesCache } from '@/api/inMemoryCache'
import { CellsModel } from '@/domain/models/cells'

type Error = {
  message: string
}

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CellsModel[] | Error>
) {
  const churchId = req.query.churchid as string
  if (req.method === 'POST') {
    const saved = await createCemService(req.body, churchId)
    invalidRedesCache(`${churchId}:redes`)
    return res.status(200).json(saved)
  }

  if (req.method === 'GET') {
    const { churchid } = req.query
    const cem = await getCemService(churchid as string)
    return res.status(200).json(cem as CellsModel[])
  }

  return res.status(204)
}

export default withAudit(handler);