"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { useHttpGet, useHttpPatch } from "@/hooks/api";
import MemberItem from "../../../../../components/Member/MemberItem";
import { User } from "@/domain/models/users";
import Pagination from "@/components/Pagination";
import EditMemberModal from "@/components/Member/EditMemberModal";
import MembersHeader from "@/components/Member/MembersHeader";
import StatusConfirmDialog from "@/components/Member/StatusConfirmDialog";
import { Button } from "@/components/ui/button";
import { Edit, Eye, Trash2 } from "lucide-react";
import { PermissionGuard } from "@/components/PermissionGuard";
import { ROLES } from "@/lib/permissions";
import { capitalizeWords } from "@/utils/capitalizaFirst";

const MembersWithImportExport = () => {
  const router = useRouter();
  const { asPath, query } = router;
  const { churchid } = query;
  const inputFileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState<User | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [page, setPage] = useState(1);
  const limit = 8;

  // Estado do diálogo de confirmação de status (ativar / desativar)
  const [statusTarget, setStatusTarget] = useState<{
    id: string;
    name: string;
    activate: boolean;
  } | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  // 🔹 debounce da pesquisa
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(handler);
  }, [search]);

  const { data: members, mutate: refreshMembers } = useHttpGet<{
    data: User[];
    total: number;
    page: number;
    totalPages: number;
  }>(
    `/api/protected/churches/${churchid}/users?page=${page}&limit=${limit}${
      debouncedSearch ? `&name=${debouncedSearch}` : ""
    }`,
  );

  // Abre o diálogo de confirmação (sem disparar a API ainda)
  const requestDesactive = (member: User) =>
    setStatusTarget({ id: member._id, name: member.name, activate: false });

  const requestActive = (member: User) =>
    setStatusTarget({ id: member._id, name: member.name, activate: true });

  const handleDesactive = async (id: string) => {
    setStatusLoading(true);
    try {
      await useHttpPatch({
        url: `/api/protected/churches/${churchid}/users/${id}`,
        data: { id, active: false },
      });
      refreshMembers();
    } finally {
      setStatusLoading(false);
    }
  };

  const handleActive = async (id: string) => {
    setStatusLoading(true);
    try {
      await useHttpPatch({
        url: `/api/protected/churches/${churchid}/users/${id}`,
        data: { id, active: true },
      });
      refreshMembers();
    } finally {
      setStatusLoading(false);
    }
  };

  // Confirmado no diálogo → efetua a troca de status
  const handleStatusConfirm = async () => {
    if (!statusTarget) return;
    const { id, activate } = statusTarget;
    if (activate) await handleActive(id);
    else await handleDesactive(id);
  };

  const handleEdit = (member: User) => {
    setSelectedMember(member);
    setShowEditModal(true);
  };

  return (
    <div className="flex flex-col w-full max-w-4xl px-3 py-1 mx-auto rounded-lg dark:text-dark-primary">
      {showEditModal && (
        <EditMemberModal
          member={selectedMember}
          onClose={() => {
            setShowEditModal(false);
            setSelectedMember(null);
          }}
          onUpdated={refreshMembers}
        />
      )}

      <StatusConfirmDialog
        open={!!statusTarget}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={statusTarget?.activate ? "Ativar membro" : "Desativar membro"}
        description={
          statusTarget
            ? statusTarget.activate
              ? `Confirma a ativação de ${capitalizeWords(statusTarget.name)}?`
              : `Confirma a desativação de ${capitalizeWords(statusTarget.name)}?`
            : ""
        }
        confirmLabel={statusTarget?.activate ? "Ativar" : "Desativar"}
        cancelLabel="Cancelar"
        loading={statusLoading}
        variant={statusTarget?.activate ? "default" : "destructive"}
        onConfirm={handleStatusConfirm}
      />

      <MembersHeader
        total={members?.data?.total || 0}
        pathname={asPath}
        inputFileRef={inputFileRef}
        members={members?.data.data || []}
        churchId={churchid as string}
        search={search}
        setSearch={setSearch}
      />

      {/* Desktop/List view */}
      <div className="hidden sm:block shadow-sm">
        <ul className="w-full p-4 bg-card divide-y divide-gray-200 shadow-lg dark:divide-gray-700 dark:rounded-b-lg dark:bg-dark-secundary">
          <Suspense fallback={<p>Carregando membros...</p>}>
            {members?.data?.data.map((member) => (
              <MemberItem
                key={member._id}
                member={member}
                onEdit={() => handleEdit(member)}
                onDeactive={() => requestDesactive(member)}
                onActive={() => requestActive(member)}
                basePath={asPath}
                viewCargo={true}
              />
            ))}
          </Suspense>
        </ul>
      </div>

      {/* Mobile/Card view */}
      <div className="sm:hidden flex flex-col gap-4 ">
        {members?.data?.data.map((member) => (
          <div
            key={member._id}
            className="p-4 bg-card rounded-lg shadow-md dark:bg-dark-secondary cursor-pointer transition hover:shadow-lg"
            onClick={() => router.push(`/${asPath}/${member._id}`)}
          >
            <div className="flex justify-between items-center">
              <h2 className="font-semibold text-lg">{(capitalizeWords(member.name) || "Sem nome")}</h2>
              <PermissionGuard roles={[ROLES.ADMIN, ROLES.SECRETARIA]}>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEdit(member);
                    }}
                  >
                    <Edit className="w-4 h-4" />
                  </Button>

                  {member.active ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-red-600 hover:text-red-700"
                      onClick={(e) => {
                        e.stopPropagation();
                        requestDesactive(member);
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-green-600 hover:text-green-700"
                      onClick={(e) => {
                        e.stopPropagation();
                        requestActive(member);
                      }}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </PermissionGuard>
            </div>

            <div className="-mt-2 text-gray-600 dark:text-gray-300">{member?.cem?.name || "-"}</div>
            <div className="mt-2 text-gray-600 dark:text-gray-300">Email: {member.email || "Não informado"}</div>

            <div className="text-gray-600 dark:text-gray-300">
              Cargo:{" "}
              {member.role
                ? `${member.role.charAt(0).toUpperCase()}${member.role.substring(1).toLowerCase()}`
                : "Não definido"}
            </div>
          </div>
        ))}
      </div>

      {members?.data.totalPages && (
        <Pagination
          currentPage={page}
          pageSize={limit}
          items={members.data.total}
          onPageChange={setPage}
        />
      )}
    </div>
  );
};

export default MembersWithImportExport;