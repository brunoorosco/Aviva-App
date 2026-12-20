"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ShieldCheck, UserCog, Check, X, Loader2, Search } from "lucide-react";
import Toast from "@/components/Toast";
import { useSession } from "next-auth/react";

type ActiveUser = {
  _id: string;
  name: string;
  email: string;
  role: string;
  rede: { name: string; _id: string } | null;
  permission: string[];
};

const MANAGEABLE_PERMISSIONS = [
  { value: "admin", label: "Admin", description: "Administrador da igreja", isCritical: true },
  { value: "ADMIN_CELL", label: "Admin de Rede", description: "Administração de rede/célula" },
  { value: "ADMIN_MINISTERO", label: "Admin de Ministério", description: "Editar e gerenciar membros do ministério" },
  { value: "secretaria", label: "Secretaria", description: "Permissão da secretaria" },
  { value: "boas-vindas", label: "Boas-vindas", description: "Permissão da equipe de boas-vindas" },
  { value: "apresentacao_crianca", label: "Apresentação de Crianças", description: "Responsável por apresentação de crianças" },
];

const BASE_PERMISSIONS = ["user"];

function capitalizeWords(text: string) {
  return text
    .toLowerCase()
    .split(" ")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function normalizePermission(value: any): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((v: any) => String(v)).filter(Boolean);
  }
  return [String(value)];
}

export default function AdminPermissionsPage() {
  const params = useParams<{ churchid: string }>();
  const churchId = params?.churchid || "";
  const { data: session } = useSession();

  const [memberSearch, setMemberSearch] = useState("");
  const [members, setMembers] = useState<ActiveUser[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [selectedMember, setSelectedMember] = useState("");

  const [pendingAdds, setPendingAdds] = useState<string[]>([]);
  const [pendingRemoves, setPendingRemoves] = useState<string[]>([]);
  const [actionsSuspended, setActionsSuspended] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadMembers = async (query: string) => {
    if (!churchId) return;
    setLoadingMembers(true);
    try {
      const res = await fetch(
        `/api/protected/churches/${churchId}/users/active?name=${encodeURIComponent(query)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Erro ao carregar membros");
      setMembers(Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error(error);
      Toast.showError(error?.message || "Erro ao carregar membros ativos.");
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMembers(memberSearch);
    }, memberSearch ? 300 : 0);
    return () => clearTimeout(timer);
  }, [memberSearch, churchId]);

  const selectedUser = members.find((m) => m._id === selectedMember) || null;
  const basePermissions = selectedUser
    ? normalizePermission(selectedUser.permission)
    : [];

  const allManageable = MANAGEABLE_PERMISSIONS.map((p) => p.value);
  const grantedExtra = basePermissions.filter((p) => allManageable.includes(p));
  const unknownPerms = basePermissions.filter(
    (p) => !allManageable.includes(p) && !BASE_PERMISSIONS.includes(p),
  );

  const grantedSet = new Set([...grantedExtra, ...pendingAdds]);
  const removeSet = new Set<string>();
  for (const p of pendingRemoves) {
    const granted = grantedSet.has(p);
    if (granted && !removeSet.has(p)) {
      grantedSet.delete(p);
      removeSet.add(p);
    }
  }

  const effectivePerms = [...grantedSet];
  const effectivePermissions = [...BASE_PERMISSIONS, ...effectivePerms];
  const dirtyCount = pendingAdds.length + removeSet.size;
  const hasChanges = dirtyCount > 0;

  const isSelf = !!(selectedUser && session?.user?.id && selectedUser._id === session.user.id);

  const grantPermission = (value: string) => {
    setPendingAdds((prev) => (prev.includes(value) ? prev : [...prev, value]));
    setPendingRemoves((prev) => prev.filter((p) => p !== value));
  };

  const revokePermission = (value: string) => {
    if (pendingAdds.includes(value)) {
      setPendingAdds((prev) => prev.filter((p) => p !== value));
      return;
    }
    if (value.toLowerCase() === "admin" && isSelf && selectedUser) {
      const adminCount = basePermissions.filter(
        (p) => p.toLowerCase() === "admin",
      ).length;
      if (adminCount === 1 && !pendingRemoves.includes(value)) {
        Toast.showError(
          "Você não pode revogar a própria permissão de admin (seria o último admin).",
        );
        return;
      }
    }
    setPendingRemoves((prev) => (prev.includes(value) ? prev : [...prev, value]));
  };

  const getRowState = (value: string) => {
    const currentlyGranted = grantedExtra.includes(value);
    if (currentlyGranted) {
      return pendingRemoves.includes(value) ? "pending_remove" : "granted";
    }
    return pendingAdds.includes(value) ? "requested" : "removed";
  };

  const handleSave = async () => {
    if (!selectedUser || !hasChanges) return;

    if (
      isSelf &&
      pendingRemoves.some((p) => p.toLowerCase() === "admin") &&
      basePermissions.filter((p) => p.toLowerCase() === "admin").length === 1
    ) {
      Toast.showError(
        "Você é o último admin. Conceda admin a outro membro antes de revogar o seu admin.",
      );
      return;
    }

    const emails = selectedUser.email;
    setSubmitting(true);
    try {
      let allOk = true;
      for (const perm of pendingAdds) {
        const res = await fetch("/api/protected/users/permissions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emails,
            permission: perm,
            action: "grant",
          }),
        });
        const data = await res.json();
        if (!res.ok || data?.error) {
          allOk = false;
          Toast.showError(data?.message || data?.error || `Erro ao conceder permissão ${perm}`);
        }
      }
      for (const perm of pendingRemoves) {
        const res = await fetch("/api/protected/users/permissions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emails,
            permission: perm,
            action: "revoke",
          }),
        });
        const data = await res.json();
        if (!res.ok || data?.error) {
          allOk = false;
          Toast.showError(data?.message || data?.error || `Erro ao revogar permissão ${perm}`);
        }
      }

      if (allOk) {
        Toast.showSuccess("Permissões atualizadas com sucesso.");
        setPendingAdds([]);
        setPendingRemoves([]);
        await loadMembers(memberSearch);
      } else {
        setActionsSuspended([...pendingAdds, ...pendingRemoves]);
      }
    } catch (err) {
      console.error(err);
      setActionsSuspended([...pendingAdds, ...pendingRemoves]);
      Toast.showError("Erro ao salvar permissões.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDiscard = () => {
    if (!hasChanges) return;
    const union = Array.from(new Set([...pendingAdds, ...pendingRemoves]));
    setActionsSuspended(union);
  };

  const filteredMembers = memberSearch
    ? members.filter((m) => m.name.toLowerCase().includes(memberSearch.toLowerCase()))
    : members;

  return (
    <div className="p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" />
              Gerenciar Permissões
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Selecione um membro ativo para visualizar, adicionar ou remover as
              permissões dele.
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Membro ativo</Label>
                <Select
                  value={selectedMember || undefined}
                  onValueChange={(value) => {
                    setSelectedMember(value);
                    setPendingAdds([]);
                    setPendingRemoves([]);
                    setActionsSuspended([]);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um membro ativo" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {filteredMembers.map((m) => (
                      <SelectItem key={m._id} value={m._id}>
                        <div className="flex flex-col">
                          <span className="font-medium">{capitalizeWords(m.name)}</span>
                          <span className="text-xs text-muted-foreground">
                            {m.email}
                            {m.role ? ` • ${m.role}` : ""}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                    {filteredMembers.length === 0 && (
                      <div className="px-2 py-6 text-sm text-muted-foreground text-center">
                        {loadingMembers ? "Carregando..." : "Nenhum membro ativo encontrado."}
                      </div>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Filtrar lista de membros</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nome..."
                    className="pl-9"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {!selectedMember && (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Selecione um membro para visualizar e editar as permissões.
              </div>
            )}

            {selectedUser && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <UserCog className="w-4 h-4" />
                  <span className="text-foreground font-medium">
                    {capitalizeWords(selectedUser.name)}
                  </span>
                  {selectedUser.role && <Badge variant="outline">{selectedUser.role}</Badge>}
                  <span>{selectedUser.rede?.name ? ` • Rede: ${selectedUser.rede.name}` : ""}</span>
                </div>

                {/* Seletor rápido de permissões (chips) */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Escolha as permissões</Label>
                  <p className="text-xs text-muted-foreground">
                    Clique para adicionar/remover rapidamente. A tabela abaixo reflete a mesma
                    escolha.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {MANAGEABLE_PERMISSIONS.map((perm) => {
                      const currentlyGranted = grantedExtra.includes(perm.value);
                      const isRequested = pendingAdds.includes(perm.value);
                      const isPendingRemove = pendingRemoves.includes(perm.value);
                      const active = currentlyGranted && !isPendingRemove || isRequested;
                      return (
                        <button
                          key={perm.value}
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            if (active) {
                              revokePermission(perm.value);
                            } else {
                              grantPermission(perm.value);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card text-foreground border-border hover:bg-muted"
                          } ${submitting ? "opacity-60 cursor-not-allowed" : ""}`}
                          title={perm.description}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              active ? "bg-primary-foreground" : "bg-muted-foreground"
                            }`}
                          />
                          {perm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {actionsSuspended.length > 0 && (
                  <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    Alterações pendentes não aplicadas:{" "}
                    {actionsSuspended
                      .map((p) => MANAGEABLE_PERMISSIONS.find((per) => per.value === p)?.label || p)
                      .join(", ")}
                    . Reveja e clique em Salvar novamente.
                  </div>
                )}

                <div className="rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Permissão</TableHead>
                        <TableHead className="text-right">Status</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {MANAGEABLE_PERMISSIONS.map((perm) => {
                        const rowState = getRowState(perm.value);
                        const isCriticalAdmin =
                          perm.isCritical && isSelf && rowState === "granted";
                        return (
                          <TableRow key={perm.value}>
                            <TableCell>
                              <div className="font-medium">{perm.label}</div>
                              <div className="text-xs text-muted-foreground">
                                {perm.description}
                              </div>
                            </TableCell>
                            <TableCell className="text-right">
                              {rowState === "granted" && (
                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100">
                                  Concedida
                                </Badge>
                              )}
                              {rowState === "removed" && (
                                <Badge variant="outline">Removida</Badge>
                              )}
                              {rowState === "requested" && (
                                <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">
                                  A ser adicionada
                                </Badge>
                              )}
                              {rowState === "pending_remove" && (
                                <Badge variant="destructive">A ser removida</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1 bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                  onClick={() => grantPermission(perm.value)}
                                  disabled={submitting}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Adicionar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1 bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
                                  onClick={() => revokePermission(perm.value)}
                                  disabled={submitting || isCriticalAdmin}
                                  title={
                                    isCriticalAdmin
                                      ? "Você é o último admin. Conceda admin a outro membro antes de revogar o seu."
                                      : undefined
                                  }
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Remover
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {unknownPerms.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {unknownPerms.map((p) => (
                      <Badge key={p} variant="secondary">
                        {p}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap gap-2">
                    {effectivePermissions.map((p) => {
                      const info = MANAGEABLE_PERMISSIONS.find((per) => per.value === p);
                      const isPendingAdd = pendingAdds.includes(p);
                      const isPendingRemove = pendingRemoves.includes(p);
                      return (
                        <Badge
                          key={p}
                          variant={
                            isPendingAdd
                              ? "secondary"
                              : isPendingRemove
                                ? "destructive"
                                : "default"
                          }
                          className={
                            isPendingRemove
                              ? "line-through opacity-60"
                              : isPendingAdd
                                ? "border border-dashed"
                                : ""
                          }
                        >
                          {info ? info.label : p}
                        </Badge>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={handleDiscard}
                      disabled={submitting || !hasChanges}
                    >
                      Descartar
                      {hasChanges ? ` (${dirtyCount})` : ""}
                    </Button>
                    <Button onClick={handleSave} disabled={submitting || !hasChanges}>
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Salvando...
                        </>
                      ) : (
                        `Salvar ${hasChanges ? `(${dirtyCount})` : ""}`
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}