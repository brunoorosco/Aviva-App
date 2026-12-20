import { CellsMongoRepository } from "../infra/db/repositories/mongo/cells";
import { ObjectId } from "mongodb";

const createCemService = async (data: any, churchesId: string): Promise<any> => {
  const cemRepository = new CellsMongoRepository();
  const newCell = {
    name: data.name ? String(data.name).toUpperCase() : "",
    number: data.number,
    cep: data.zipcode ? String(data.zipcode).replace("-", "") : "",
    city: data.city,
    street: data.street,
    state: data.state,
    description: data.description,
    lider1: data.lider1 || null,
    lider2: data.lider2 || null,
    _id: new ObjectId(),
  };
  const saved = await cemRepository.create(churchesId, newCell);
  return saved;
};

const updateCemService = async (churchId: string, cemId: string, data: any): Promise<any> => {
  const cemRepository = new CellsMongoRepository();
  const updateCell: Record<string, any> = {
    name: data.name ? String(data.name).toUpperCase() : "",
    number: data.number,
    cep: data.zipcode ? String(data.zipcode).replace("-", "") : "",
    city: data.city ?? "",
    street: data.street ?? "",
    state: data.state ?? "",
    description: data.description ?? "",
  };

  // Atualiza os líderes apenas se vierem no payload (allow clear → null)
  if (data.lider1 !== undefined) updateCell.lider1 = data.lider1 || null;
  if (data.lider2 !== undefined) updateCell.lider2 = data.lider2 || null;

  const saved = await cemRepository.update(churchId, cemId, updateCell);
  return saved;
};

const getCemService = async (churchid: string) => {
  const cemRepository = new CellsMongoRepository();
  const result = await cemRepository.getCells(churchid);

  return result;
};

const getCemByIdService = async (churchid: string, cemId: string) => {
  const cemRepository = new CellsMongoRepository();
  const result = await cemRepository.getCellsById(churchid, cemId);
  return result;
};

const deleteCemService = async (churchId: string, cemId: string) => {
  const cemRepository = new CellsMongoRepository();
  const result = await cemRepository.delete(churchId, cemId);
  return result;
};

// const getCembyUserId = async (email: string) => {
//   const church = await prisma.user.findUnique({
//     where: {
//       email
//     },
//     include: {
//       UserCEM: {
//         include: {
//           cem: true
//         }
//       }
//     }
//   })

//   const cem = church?.UserCEM[0].cem

//   return cem
// }

export { getCemByIdService, getCemService, deleteCemService, createCemService, updateCemService };
