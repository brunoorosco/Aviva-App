import { TMinisterialLevel } from "@/domain/models/ministerial";
import { ObjectId } from "mongodb";
import { MongoHelper } from "../../mongoHelper";

export class ConsagracaoRepository {
  private collectionName: string;
  constructor() {
    this.collectionName = "churchs";
  }

  async getConsagracaoById(churchId: string, id: string): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      const consagracao = await collection.findOne(
        {
          _id: new ObjectId(churchId),
          "consagracao._id": new ObjectId(id),
        },
        {
          projection: {
            "consagracao.$": 1,
          },
        },
      );
      return consagracao;
    } catch (error) {
      console.error("Error finding user by email:", error);
      throw error;
    }
  }

  async getConsagracaoByChurch(churchId: string): Promise<any> {
    const collection = await MongoHelper.getCollection(this.collectionName);

    const pipeline = [
      { $match: { _id: new ObjectId(churchId) } },
      { $unwind: "$consagracao" },

      {
        $addFields: {
          safeUsers: {
            $ifNull: ["$consagracao.users", {}],
          },
        },
      },
      {
        $addFields: {
          usersArray: {
            $map: {
              input: { $objectToArray: "$safeUsers" },
              as: "item",
              in: {
                k: "$$item.k",
                v: { $ifNull: ["$$item.v", []] },
              },
            },
          },
        },
      },
      {
        $addFields: {
          allUsers: {
            $reduce: {
              input: "$usersArray",
              initialValue: [],
              in: { $concatArrays: ["$$value", "$$this.v"] },
            },
          },
        },
      },
      {
        $addFields: {
          totalConsagrated: { $size: "$allUsers" },

          rolesConsagrated: {
            $map: {
              input: "$usersArray",
              as: "r",
              in: {
                role: "$$r.k",
                count: { $size: "$$r.v" },
              },
            },
          },
        },
      },

      { $replaceRoot: { newRoot: "$consagracao" } },
    ];

    return await collection.aggregate(pipeline).toArray();
  }

  async getConsagracaoCurrentUsers(churchId: string, consagracaoId: string) {
    const collection = await MongoHelper.getCollection(this.collectionName);
    const church = await collection.findOne(
      {
        _id: new ObjectId(churchId),
        "consagracao._id": new ObjectId(consagracaoId),
      },
      { projection: { "consagracao.$": 1 } },
    );
    const consagracaoList = church?.consagracao;
    if (!consagracaoList || consagracaoList.length === 0) return {};
    return consagracaoList[0].users || {};
  }

  /**
   * Aplica um diff (add/remove) na lista de usuários de UM cargo da consagração.
   *
   * - `addIds`: os users novos, já com shape {id, name, rede, role, nextRole}
   * - `removeIds`: ids a remover SOMENTE da rede do request. Ids de outra rede
   *   que não apareçam no payload são mantidos (rede A remove; não afeta rede B).
   *
   * Também oferece compatibility: se `addIds` + `removeIds` não cobrem tudo
   * (ex.: rede envia "only its own"), apenas o que foi passado no payload
   * é sobrescrito na sublista da rede.
   */
  async patchCargo(
    churchId: string,
    consagracaoId: string,
    role: string,
    addIds: {
      id: string;
      name: string;
      rede?: { _id: string; name: string } | string;
      role?: TMinisterialLevel;
      nextRole?: TMinisterialLevel;
    }[],
    removeIds: string[],
  ) {
    const collection = await MongoHelper.getCollection(this.collectionName);
    const normalizedRole = role;

    // 1. Lê o estado atual do cargo (antes de modificar)
    const existingUsers = (await this.getConsagracaoCurrentUsers(
      churchId,
      consagracaoId,
    ))[normalizedRole] as
      | { id: string; name: string; rede?: { _id: string; name: string } | string; role?: TMinisterialLevel; nextRole?: TMinisterialLevel }[]
      | undefined;
    const currentList: typeof existingUsers = existingUsers ?? [];

    const removeSet = new Set(removeIds);
    const addSet = new Set(addIds.map((u) => u.id));

    // 2. Lista nova (a): mantém quem não foi removido E não está no add, (b) soma os adds
    const stays = currentList.filter(
      (u) => !removeSet.has(u.id as string) && !addSet.has(u.id as string),
    );
    const merged = [...stays, ...addIds];

    // 3. Escreve
    await collection.updateOne(
      {
        _id: new ObjectId(churchId),
        "consagracao._id": new ObjectId(consagracaoId),
      },
      {
        $set: {
          [`consagracao.$.users.${normalizedRole}`]: merged,
        },
      },
    );

    // 4. Recalcula os totais
    await this.recalculateTotals(churchId, consagracaoId);

    return { updated: true, total: merged.length, added: addIds.length, removed: removeIds.length };
  }

  async createConsagracao(churchId: string, date: Date): Promise<any> {
    const collection = await MongoHelper.getCollection(this.collectionName);

    const parsedDate = new Date(date);

    // 1️⃣ Verificar se já existe consagração na mesma data
    const exists = await collection.findOne({
      _id: new ObjectId(churchId),
      "consagracao.date": parsedDate,
    });

    if (exists) {
      throw new Error("Já existe uma consagração cadastrada para esta data.");
    }

    // 2️⃣ Criar subdocumento
    const newConsagracao = {
      _id: new ObjectId(),
      date: parsedDate,
      totalConsagrated: 0,
      rolesConsagrated: {},
    };

    // 3️⃣ Inserir no array
    const result = await collection.updateOne(
      { _id: new ObjectId(churchId) },
      {
        //@ts-ignore
        $push: {
          consagracao: newConsagracao,
        },
      },
    );

    return {
      inserted: result.modifiedCount === 1,
      consagracao: newConsagracao,
    };
  }

  private async recalculateTotals(churchId: string, consagracaoId: string) {
    const collection = await MongoHelper.getCollection(this.collectionName);

    const church = await collection.findOne(
      {
        _id: new ObjectId(churchId),
        "consagracao._id": new ObjectId(consagracaoId),
      },
      { projection: { "consagracao.$": 1 } },
    );

    const consagracaoList = church?.consagracao;
    if (!consagracaoList || consagracaoList.length === 0) return;

    const consagracao = consagracaoList[0];

    const users: Record<string, unknown[]> = consagracao.users || {};
    const totalConsagrated = Object.values(users).reduce(
      (acc, list) => acc + (Array.isArray(list) ? list.length : 0),
      0,
    );
    const rolesConsagrated = Object.fromEntries(
      Object.entries(users).map(([role, list]) => [
        role,
        { count: Array.isArray(list) ? list.length : 0 },
      ]),
    );

    await collection.updateOne(
      {
        _id: new ObjectId(churchId),
        "consagracao._id": new ObjectId(consagracaoId),
      },
      {
        $set: {
          "consagracao.$.totalConsagrated": totalConsagrated,
          "consagracao.$.rolesConsagrated": rolesConsagrated,
        },
      },
    );
  }
  async updateConsagracaoConclusao(
    churchId: string,
    consagracaoId: string,
    concluedAt = new Date(),
  ): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);

      const result = await collection.updateOne(
        {
          _id: new ObjectId(churchId),
          "consagracao._id": new ObjectId(consagracaoId),
        },
        {
          $set: {
            "consagracao.$.concluedAt": concluedAt,
          },
        },
      );

      if (result.matchedCount === 0) {
        throw new Error("Consagração não encontrada");
      }

      return result;
    } catch (error) {
      console.error("Error updating consagracao conclusao:", error);
      throw error;
    }
  }
}
