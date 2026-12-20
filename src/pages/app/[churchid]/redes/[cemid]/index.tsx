"use client";

import { useForm, Controller } from "react-hook-form";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useHttpGet, useHttpPut } from "@/hooks/api";
import Toast from "@/components/Toast";
import { Masks } from "@/utils/masks";
import ButtonSubmit from "@/components/ButtonSubmit";
import { useRouter } from "next/router";
import { SelectMembros } from "@/components/Select/SelectMembros";

type FormValues = {
  name: string;
  zipcode: string;
  street: string;
  number: string;
  city: string;
  description?: string;
  lider1?: { _id: string; name: string } | null;
  lider2?: { _id: string; name: string } | null;
};

const EditRede = () => {
  const { control, handleSubmit, reset, watch, setValue } =
    useForm<FormValues>({
      // 🔹 Defaults espelham os campos opcionais — sem isso reset() grava undefined
      defaultValues: {
        name: "",
        zipcode: "",
        street: "",
        number: "",
        city: "",
        description: "",
        lider1: { _id: "", name: "" },
        lider2: { _id: "", name: "" },
      },
    });
  const router = useRouter();
  const { query } = router;
  const { data: session } = useSession();
  const [loading, setIsLoading] = useState(false);

  const id = query.cemid as string | undefined;
  const churchid = (query.churchid as string) || session?.user?.churchId || "";

  // 🔹 GET da própria rede (cells), não de "cems" (casa de paz)
  const { data: rede, isLoading } = useHttpGet<FormValues>(
    id && churchid
      ? `/api/protected/churches/${churchid}/redes/${id}`
      : null
  );

  // 🔹 É o response.data[0] que vem do endpoint (projection cells.$)
  const redeAtual = Array.isArray((rede as any)?.data) ? (rede as any).data[0] : (rede as any)?.data;

  useEffect(() => {
    if (redeAtual) {
      reset({
        name: redeAtual.name || "",
        zipcode: redeAtual.cep || redeAtual.zipcode || "",
        street: redeAtual.street || "",
        number: redeAtual.number || "",
        city: redeAtual.city || "",
        description: redeAtual.description || "",
        lider1: redeAtual.lider1 || { _id: "", name: "" },
        lider2: redeAtual.lider2 || { _id: "", name: "" },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redeAtual, reset]);

  const lider1 = watch("lider1");
  const excludeL1 =
    lider1 && typeof lider1 === "object" && lider1._id ? [lider1._id] : [];

  const onSubmit = handleSubmit(async (data) => {
    if (!id) return;
    try {
      setIsLoading(true);
      // 🔹 PUT volta pro próprio /redes (não /cems)
      const endpoint = `/api/protected/churches/${churchid}/redes/${id}`;

      // 🔹 Converte os campos: cep volta no shape do store
      const body: Record<string, any> = { ...data };
      body.cep = body.zipcode ? String(body.zipcode).replace("-", "") : "";
      delete body.zipcode;

      body.lider1 = data.lider1?._id ? data.lider1 : null;
      body.lider2 = data.lider2?._id ? data.lider2 : null;

      const response = await useHttpPut({ url: endpoint, data: body });

      if (response?.error) {
        Toast.showError("Erro ao salvar!");
        return;
      }

      Toast.showSuccess("Atualizado com sucesso!");
      router.back();
    } catch (error) {
      console.error("[ERROR]:", error);
      Toast.showError("Erro ao salvar");
    } finally {
      setIsLoading(false);
    }
  });

  return (
    <div className="flex flex-col items-center p-4 md:p-6 lg:p-8">
      <div className="w-full max-w-5xl text-center">
        <h1 className="text-2xl md:text-3xl text-gray-600 dark:text-dark-primary">
          Editar Rede
        </h1>
      </div>

      <form
        onSubmit={onSubmit}
        className="w-full max-w-3xl mt-6 flex flex-col gap-4"
      >
        {/* Nome da Rede (opcional) */}
        <Controller
          name="name"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              placeholder="Nome da Rede (opcional)"
              className="uppercase w-full"
              onChange={(e) => field.onChange(Masks.inputName(e.target.value))}
            />
          )}
        />

        {/* Logradouro / Nº (opcional) */}
        <div className="flex flex-col md:flex-row gap-4">
          <Controller
            name="street"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                placeholder="Logradouro (opcional)"
                className="uppercase w-full md:w-2/3"
                onChange={(e) => field.onChange(Masks.inputName(e.target.value))}
              />
            )}
          />
          <Controller
            name="number"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                placeholder="Nº (opcional)"
                className="uppercase w-full md:w-1/3"
              />
            )}
          />
        </div>

        {/* Cidade / CEP (opcional) */}
        <div className="flex flex-col md:flex-row gap-4">
          <Controller
            name="city"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                placeholder="Cidade (opcional)"
                className="uppercase w-full md:w-2/3"
                onChange={(e) => field.onChange(Masks.inputName(e.target.value))}
              />
            )}
          />
          <Controller
            name="zipcode"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                placeholder="CEP (opcional)"
                className="w-full md:w-1/3"
                onChange={(e) => field.onChange(Masks.cep(e.target.value))}
              />
            )}
          />
        </div>

        {/* Líder 1 (opcional) */}
        <div className="w-full">
          <p className="text-sm text-muted-foreground mb-2">Líder 1 (opcional)</p>
          <SelectMembros
            title="Selecione o Líder 1"
            churchId={churchid}
            value={(lider1 as any) || ""}
            onChange={(v) => {
              const lider2 = watch("lider2");
              if (
                lider2 &&
                typeof lider2 === "object" &&
                lider2._id &&
                v._id &&
                lider2._id === v._id
              ) {
                setValue("lider2", { _id: "", name: "" });
              }
              setValue("lider1", v);
            }}
          />
        </div>

        {/* Líder 2 (opcional) */}
        <div className="w-full">
          <p className="text-sm text-muted-foreground mb-2">Líder 2 (opcional)</p>
          <SelectMembros
            title="Selecione o Líder 2"
            churchId={churchid}
            value={(watch("lider2") as any) || ""}
            excludeIds={excludeL1}
            onChange={(v) => setValue("lider2", v)}
          />
        </div>

        {/* Descrição (opcional) */}
        <div className="w-full">
          <Controller
            name="description"
            control={control}
            render={({ field }) => (
              <Textarea
                {...field}
                placeholder="Descrição"
                className="w-full"
                onChange={(e) => field.onChange(e.target.value)}
              />
            )}
          />
        </div>

        <div className="w-full">
          <ButtonSubmit text="Atualizar" type="submit" disabled={loading} />
        </div>
      </form>
    </div>
  );
};

export default EditRede;