"use client";

import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useHttpGet } from "@/hooks/api";
import Loading from "./loading";
import { capitalizeWords } from "@/utils/capitalizaFirst";

type DropdownProps = {
  title: string;
  churchId: string;
  value?: { _id: string; name: string } | string;
  onChange?: (value: { _id: string; name: string }) => void;
  excludeIds?: string[];
  error?: string;
};

/**
 * Seletor de membros de toda a igreja.
 *
 * Mesma aparência/contrato que `SelectMembrosRede`, mas a lista vem de
 * `/users` (toda a igreja) em vez de `/redes/{redeId}/equipe`. Usado em
 * "Líder 1 / Líder 2" no cadastro de nova rede, onde ainda não há rede
 * escolhida para escopar a lista.
 */
export function SelectMembros({
  title,
  churchId,
  value,
  onChange,
  excludeIds,
  error,
}: DropdownProps) {
  const { data, isLoading } = useHttpGet<{ data: any[] }>(
    `/api/protected/churches/${churchId}/users?page=1&limit=9999`,
  );
  const items = data?.data?.data ?? [];

  const filteredItems =
    excludeIds && excludeIds.length > 0
      ? items.filter((i) => !excludeIds.includes(i._id))
      : items;

  const selectedId =
    typeof value === "object" ? value?._id : (value as string) || "";

  const handleChange = (id: string) => {
    const membro = items.find((i) => i._id === id);
    if (membro && onChange) {
      onChange({ _id: id, name: membro?.name || "" });
    }
  };

  return (
    <div className="flex flex-col w-full">
      <Select onValueChange={handleChange} value={selectedId}>
        <SelectTrigger className="w-full bg-gray-200 dark:bg-zinc-700 dark:text-gray-100">
          <SelectValue placeholder={title} />
        </SelectTrigger>
        <SelectContent>
          {isLoading && <Loading />}
          {!isLoading &&
            filteredItems.map((item: any) => (
              <SelectItem key={item._id} value={item._id}>
                {capitalizeWords(item.name)}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  );
}