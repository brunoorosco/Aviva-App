"use client";

import { useForm, Controller } from "react-hook-form";
import { useState } from "react";
import { useRouter } from "next/router";
import { useSession } from "next-auth/react";
import { Input } from "@/components/ui/input";
import { useHttpPost } from "@/hooks/api";
import Toast from "@/components/Toast";
import { Masks } from "@/utils/masks";
import ButtonSubmit from "@/components/ButtonSubmit";
import { Textarea } from "@/components/ui/textarea";
import { SelectMembros } from "@/components/Select/SelectMembros";

type FormValues = {
  name: string;
  zipcode: string;
  street: string;
  number: string;
  city: string;
  pastor_id?: string;
  supervisor_id?: string;
  description?: string;
  lider1: { name: string; _id: string } | null;
  lider2: { name: string; _id: string } | null;
};

const NewRede = () => {
  const {
    control,
    handleSubmit,
    watch,
    setValue,
  } = useForm<FormValues>({
    defaultValues: {
      name: "",
      zipcode: "",
      street: "",
      number: "",
      city: "",
      pastor_id: undefined,
      supervisor_id: undefined,
      description: "",
      lider1: { name: "", _id: "" },
      lider2: { name: "", _id: "" },
    },
  });
  const router = useRouter();
  const { data: session } = useSession();
  const [isLoading, setIsLoading] = useState(false);

  const churchId = (session?.user?.churchId as string) || (router.query.churchid as string) || "";
  const lider1 = watch("lider1");

  // Exclude lid-1 from the lid-2 list to avoid picking the same person twice
  const excludeL1 =
    lider1 && typeof lider1 === "object" && lider1._id ? [lider1._id] : [];

  const onSubmit = handleSubmit(async (data) => {
    try {
      setIsLoading(true);
      const response = await useHttpPost({
        url: `/api/protected/churches/${churchId}/redes`,
        data: {
          ...data,
          // Lid-2 empty → undefined (keep the shape stored as null in the DB)
          lider2: data.lider2?._id ? data.lider2 : undefined,
          lider1: data.lider1?._id ? data.lider1 : undefined,
        },
      });
      setIsLoading(false);

      if (response?.error) {
        Toast.showError("Erro ao Salvar!");
        return;
      }

      Toast.showSuccess("Salvo com Sucesso!");
      router.back();
    } catch (error) {
      setIsLoading(false);
      console.error("[ERROR]:", error);
      Toast.showError("Erro ao salvar");
    }
  });

  return (
    <div className="flex flex-col items-center p-4 md:p-6 lg:p-8">
      <div className="w-full max-w-5xl text-center">
        <h1 className="text-2xl md:text-3xl text-gray-600 dark:text-dark-primary">
          Cadastro de Rede
        </h1>
      </div>

      <form onSubmit={onSubmit} className="w-full max-w-3xl mt-6 flex flex-col gap-4">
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

        {/* Logradouro / Número (opcional) */}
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
            churchId={churchId}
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
                setValue("lider2", { name: "", _id: "" });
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
            churchId={churchId}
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

        {/* Botão */}
        <div className="w-full">
          <ButtonSubmit text="Salvar" type="submit" disabled={isLoading} />
        </div>
      </form>
    </div>
  );
};

export default NewRede;