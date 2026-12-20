import { TMinisterialLevel } from "@/domain/models/ministerial";
import { ObjectId } from "mongodb";
import { MongoHelper } from "../../mongoHelper";
import { User } from "@/domain/models/users";

function foldAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export class UsersMongoRepository {
  private collectionName: string;
  constructor() {
    this.collectionName = "users";
  }

  async getByEmail(email: string): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);

      const user = await collection.findOne({
        email: { $regex: new RegExp(`^${email}$`, "i") },
      });

      return user;
    } catch (error) {
      console.error("Error finding user by email:", error);
      throw error;
    }
  }

  async geUserById(id: string): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      //@ts-ignore
      const user = await collection.findOne({ _id: new ObjectId(id) });

      return user;
    } catch (error) {
      console.error("Error finding user by email:", error);
      throw error;
    }
  }

  async create(user: any): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      const result = collection.insertOne(user);
      return result; // Retorna o usuário inserido
    } catch (error) {
      console.error("Error creating user:", error);
      throw error;
    }
  }

  async getUsersByCellId(
    cemId: string,
    name?: string,
    page: number = 1,
    limit: number = 10,
  ): Promise<{
    data: any[];
    total: number;
    page: number;
    totalPages: number;
    totalAtivos: number;
    totalInativos: number;
  }> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      const skip = (page - 1) * limit;

      // 🔹 filtro dinâmico
      const filter: any = {
        cem: { $ne: null },
        "cem._id": cemId,
        role: { $ne: "bispo" }, // sempre exclui bispo
      };

      if (name && name.trim().length > 0) {
        filter.name = { $regex: name, $options: "i" }; // case-insensitive
      }

      const [data, total, totalInativos, totalAtivos] = await Promise.all([
        collection
          .find(filter)
          .collation({ locale: "pt", strength: 1 })
          .sort({ active: -1, name: 1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        collection.countDocuments(filter),
        collection.countDocuments({ active: false, ...filter }),
        collection.countDocuments({ active: true, ...filter }),
      ]);

      return {
        data,
        total,
        page,
        totalPages: Math.ceil(total / limit),
        totalAtivos,
        totalInativos,
      };
    } catch (error) {
      console.error("Error get users by cell:", error);
      throw error;
    }
  }

  async getUsersByCellIdEquipe(cemId: string): Promise<
    { _id: string; name: string; batizado?: boolean; sexo?: string }[]
  > {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);

      const filter = {
        "cem._id": cemId,
        active: true,
      };

      const users = await collection
        .find<{ _id: any; name: string; batizado?: boolean; sexo?: string }>(filter)
        .project({ _id: 1, name: 1, batizado: 1, sexo: 1 })
        .collation({ locale: "pt", strength: 1 })
        .sort({ active: -1, name: 1 })
        .toArray();

      return users.map((user) => ({
        _id: user._id.toString(),
        name: user.name,
        batizado: user.batizado,
        sexo: user.sexo,
      }));
    } catch (error) {
      console.error("Error get users by cell:", error);
      throw error;
    }
  }

  async getUsersByChurch(churchId: string): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      const result = collection.find({}).toArray();
      return result;
    } catch (error) {
      console.error("Error get users:", error);
      throw error;
    }
  }
  async changeStatusUser(userId: string, data: any): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);

      const current = await collection.findOne({ _id: new ObjectId(userId) }, {
        projection: { active: 1 },
      });

      const result = collection.updateOne(
        { _id: new ObjectId(userId) },
        { $set: { active: data ? true : false, updatedAt: new Date() } },
      );

      // Registra no histórico apenas transições de status (ativação <-> desativação)
      const wasActive = !!current?.active;
      const willBeActive = !!data;
      if (wasActive !== willBeActive) {
        await collection.updateOne(
          { _id: new ObjectId(userId) },
          {
            $push: {
              historicoEventos: {
                tipo: willBeActive ? "reativado" : "desativado",
                data: new Date().toISOString(),
              },
            },
          } as any,
        );
      }

      return result;
    } catch (error) {
      console.error("Error get users:", error);
      throw error;
    }
  }

  async setBaptismStatus(
    userId: string,
    {
      batizado,
      dataBatismo,
      sexo,
    }: { batizado: boolean; dataBatismo?: Date | null; sexo?: string },
  ): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      const set: any = { batizado, updatedAt: new Date() };
      const unset: any = {};

      if (dataBatismo) {
        set.data_batismo = dataBatismo;
      } else {
        unset.data_batismo = "";
      }

      const result = await collection.updateOne(
        { _id: new ObjectId(userId) },
        Object.keys(unset).length > 0 ? { $set: set, $unset: unset } : { $set: set },
      );

      // Sexo entra apenas quando o membro ainda não possui (preserva o já existente).
      if (sexo) {
        await collection.updateOne(
          {
            _id: new ObjectId(userId),
            $or: [{ sexo: { $exists: false } }, { sexo: null }, { sexo: "" }],
          },
          { $set: { sexo, updatedAt: new Date() } },
        );
      }

      return result;
    } catch (error) {
      console.error("Error updating baptism status:", error);
      throw error;
    }
  }

  async updateUser(userId: string, data: any): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);

      const current = await collection.findOne({ _id: new ObjectId(userId) }, {
        projection: { active: 1, cem: 1, churchId: 1 },
      });

      const result = await collection.updateOne(
        { _id: new ObjectId(userId) },
        {
          $set: {
            ...data, // Espalha as propriedades para atualizar campos individualmente
            updatedAt: new Date(),
          },
        },
      );

      // Registra no histórico as alterações relevantes:
      //  - mudança de rede (cem): com rede anterior (pega o nome do doc do usuário)
      //  - mudança de status ativa/inativa
      const pushOps: any = {};

      const newCemId = data?.cem?._id ? String(data.cem._id) : null;
      const oldCemId = current?.cem?._id ? String(current.cem._id) : null;

      if (newCemId && oldCemId && newCemId !== oldCemId) {
        // Nome do cem antigo: usa o que está no usuário, ou 'Sem nome' se vazio
        const oldName =
          current?.cem?.name && String(current.cem.name).trim() !== ""
            ? String(current.cem.name)
            : "Sem nome";

        pushOps["historicoEventos"] = {
          tipo: "trocou_cem",
          data: new Date().toISOString(),
          cemAnterior: { _id: oldCemId, name: oldName },
        };
      }

      if (typeof data.active === "boolean" && current?.active !== undefined && current.active !== data.active) {
        const tipo = data.active ? "reativado" : "desativado";
        pushOps["historicoEventos"] = {
          tipo,
          data: new Date().toISOString(),
        };
      }

      if (Object.keys(pushOps).length > 0) {
        await collection.updateOne(
          { _id: new ObjectId(userId) },
          { $push: pushOps },
        );
      }

      return result;
    } catch (error) {
      console.error("Error updating user:", error);
      throw error;
    }
  }

  async getUserByName(churchId: string, name: string): Promise<any> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      const result = await collection
        .find(
          { churchId: churchId, active: true },
          {
            projection: {
              name: 1,
              _id: 1,
            },
          },
        )
        .collation({ locale: "pt", strength: 1 })
        .toArray();

      const normalizedName = name?.trim()?.toLocaleLowerCase("pt-BR") ?? "";

      if (normalizedName) {
        const foldedName = foldAccents(normalizedName);
        return result.filter(
          (u: any) =>
            foldAccents((u.name || "").toLocaleLowerCase("pt-BR")).includes(
              foldedName
            )
        );
      }

      return result;
    } catch (error) {
      console.error("Error get user:", error);
      throw error;
    }
  }

  async getUsersByChurchId(
    churchId: string,
    page: number = 1,
    limit: number = 10,
    name?: string, // 🔹 parâmetro opcional
  ): Promise<{
    data: any[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);
      const skip = (page - 1) * limit;

      let all = await collection
        .find({ churchId })
        .collation({ locale: "pt", strength: 1 })
        .toArray();

      const normalizedName = name?.trim()?.toLocaleLowerCase("pt-BR") ?? "";

      if (normalizedName) {
        const foldedName = foldAccents(normalizedName);
        all = all.filter(
          (u: any) =>
            foldAccents((u.name || "").toLocaleLowerCase("pt-BR")).includes(
              foldedName
            )
        );
      }

      all.sort((a: any, b: any) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return (a.name || "").localeCompare(b.name || "", "pt-BR");
      });

      const data = all.slice(skip, skip + limit);
      const total = all.length;

      return {
        data,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error) {
      console.error("Error get users with pagination:", error);
      throw error;
    }
  }

  async updateByEmail({
    email,
    password,
    permission,
  }: {
    email: string;
    password?: string;
    permission: string[];
  }) {
    const emailLower = email.toLowerCase();
    const collection = await MongoHelper.getCollection(this.collectionName);
    const set: Record<string, any> = {
      permission,
      updatedAt: new Date(),
    };
    if (password) set.password = password;
    const resp = await collection.updateOne(
      { email: { $regex: emailLower, $options: "i" } },
      {
        $set: set,
      },
    )
    return resp;
  }

  /**
   * Atualiza APENAS o campo `permission` (sem senha).
   * Para o fluxo de grant/revoke de `apresentacao_crianca`.
   */
  async updatePermissionOnly(email: string, permission: string[]) {
    const emailLower = email.toLowerCase();
    const collection = await MongoHelper.getCollection(this.collectionName);
    return await collection.updateOne(
      { email: { $regex: emailLower, $options: "i" } },
      {
        $set: {
          permission,
          updatedAt: new Date(),
        },
      },
    );
  }

  async getUsersByStatus(churchId: string, cargo: TMinisterialLevel) {
    const collection = await MongoHelper.getCollection(this.collectionName);

    const roleFilter =
      cargo.toLowerCase() === "membro"
        ? { $regex: /^(membro|discípulo)$/i }
        : { $regex: `^${cargo}$`, $options: "i" };

    const resp = await collection
      .find(
        {
          churchId,
          active: true,
          role: roleFilter,
          "cem.name": { $exists: true, $ne: null },
          "cem._id": { $exists: true, $ne: null },
        },
        {
          projection: { _id: 1, name: 1, role: 1, email: 1, "cem.name": 1 },
        },
      )
      .collation({ locale: "pt", strength: 1 })
      .sort({ name: 1 })
      .toArray();

    return resp;
  }

async getAllActiveUsersWithNetwork(churchId: string, name?: string): Promise<
    {
      _id: string;
      name: string;
      email: string;
      role: string;
      rede: { name: string; _id: string } | null;
      permission: string[];
    }[]
  > {
    try {
      const collection = await MongoHelper.getCollection(this.collectionName);

      const filter: any = {
        churchId,
        active: true,
      };

      if (name && name.trim().length > 0) {
        const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.name = { $regex: new RegExp(escaped, "i") };
      }

      const users = await collection
        .find(filter, {
          projection: {
            _id: 1,
            name: 1,
            email: 1,
            role: 1,
            permission: 1,
            "cem.name": 1,
            "cem._id": 1,
          },
        })
        .collation({ locale: "pt", strength: 1 })
        .sort({ name: 1 })
        .toArray();

      return users.map((u) => {
        let perms: string[] = [];
        if (Array.isArray(u.permission)) {
          perms = u.permission;
        } else if (typeof u.permission === "string" && u.permission) {
          perms = [u.permission];
        }
        return {
          _id: u._id.toHexString(),
          name: u.name,
          email: u.email,
          role: u.role,
          permission: perms,
          rede: { name: u.cem?.name || null, _id: u.cem?._id || null },
        };
      });
    } catch (error) {
      console.error("Error getting active users with network:", error);
      throw error;
    }
  }

  async updateSettings(userId: string, data: Partial<User>): Promise<User> {
    const collection = await MongoHelper.getCollection(this.collectionName);

    const result = await collection.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      {
        $set: {
          ...data,
          updatedAt: new Date().toISOString(),
        },
      },
      { returnDocument: "after" },
    );

    if (!result) {
      throw new Error("Erro ao atualizar usuário");
    }

    //@ts-ignore
    return result as User;
  }

  async addConsagracao({
    id,
    ministerialLevel,
    data,
  }: {
    id: string;
    ministerialLevel: string;
    data: string;
  }) {
    const collection = await MongoHelper.getCollection(this.collectionName);

    const result = await collection.updateOne(
      { _id: new ObjectId(id) },
      {
        $push: {
          consagracao: {
            ministerialLevel,
            data,
          },
        } as any, // ou use UpdateFilter<UserDocument>
        $set: {
          role: ministerialLevel,
          updatedAt: new Date(),
        } as any,
      },
    );

    if (!result) {
      throw new Error("Erro ao atualizar usuário");
    }

    //@ts-ignore
    return result as User;
  }
}
