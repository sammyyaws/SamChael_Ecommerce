"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik, useFormikContext } from "formik";
import { useState } from "react";
import { MdAdd, MdEdit } from "react-icons/md";
import * as Yup from "yup";
import { CheckboxField, FormStatus, SelectField, SubmitButton, TextField } from "@/components/forms";
import { Badge, Button, Card, IconButton } from "@/components/ui";
import { useAdminMe } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import type { Access, AccessLevel, ModuleKey, RoleCatalog, StaffMember } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { ActiveBadge, AdminPageHeader, DateTime, Modal } from "./ui";

function AccessSummary({ access, catalog }: { access: Access; catalog: RoleCatalog }) {
  return (
    <span className="flex flex-wrap gap-1">
      {catalog.modules
        .filter((m) => access[m.key])
        .map((m) => (
          <Badge key={m.key} tone={access[m.key] === "manage" ? "secondary" : "muted"}>
            {m.label}
            {access[m.key] === "view" ? " (view)" : ""}
          </Badge>
        ))}
    </span>
  );
}

interface StaffValues {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  custom: boolean;
  modules: Partial<Record<ModuleKey, AccessLevel | "">>;
  is_active: boolean;
}

/** Per-module access picker, shown when "Customise access" is ticked. */
function AccessMatrix({ catalog }: { catalog: RoleCatalog }) {
  const { values, setFieldValue } = useFormikContext<StaffValues>();
  return (
    <fieldset className="rounded-sm border border-outline-variant p-gutter-md">
      <legend className="px-1 text-label-md">Access by section</legend>
      <div className="flex flex-col divide-y divide-outline-variant">
        {catalog.modules.map((m) => (
          <div key={m.key} className="flex items-center justify-between gap-gutter-sm py-2">
            <span className="text-body-md">{m.label}</span>
            <div role="radiogroup" aria-label={`${m.label} access`} className="flex gap-1">
              {(["", "view", "manage"] as const).map((lvl) => {
                const selected = (values.modules[m.key] ?? "") === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setFieldValue(`modules.${m.key}`, lvl)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-label-md cursor-pointer",
                      selected ? "border-primary bg-primary text-on-primary" : "border-outline-variant hover:border-primary",
                    )}
                  >
                    {lvl === "" ? "None" : lvl === "view" ? "View" : "Manage"}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function StaffForm({ member, catalog, onDone }: { member: StaffMember | null; catalog: RoleCatalog; onDone: (message: string) => void }) {
  const queryClient = useQueryClient();
  const { data: me } = useAdminMe();
  const isSelf = member?.id === me?.id;
  const roleOptions = catalog.roles.map((r) => ({ value: r.value, label: r.label }));
  return (
    <Formik<StaffValues>
      initialValues={{
        first_name: member?.first_name ?? "",
        last_name: member?.last_name ?? "",
        email: member?.email ?? "",
        phone: member?.phone ?? "",
        role: member?.role ?? "order_manager",
        custom: !!member?.admin_modules,
        modules: member?.admin_modules ?? member?.access ?? {},
        is_active: member?.is_active ?? true,
      }}
      validationSchema={Yup.object({
        first_name: Yup.string().trim().required("First name is required"),
        email: Yup.string().trim().email("Enter a valid email").required("Email is required"),
        role: Yup.string().required(),
      })}
      onSubmit={async (v, { setStatus }) => {
        const modules = Object.fromEntries(Object.entries(v.modules).filter(([, lvl]) => lvl));
        const body: Record<string, unknown> = {
          first_name: v.first_name.trim(),
          last_name: v.last_name.trim(),
          email: v.email.trim(),
          phone: v.phone.trim(),
        };
        if (!isSelf) {
          body.role = v.role;
          body.admin_modules = v.custom ? modules : null;
          body.is_active = v.is_active;
        }
        try {
          const saved = await adminApi.saveStaff(member?.id ?? null, body);
          queryClient.invalidateQueries({ queryKey: ["admin", "staff"] });
          queryClient.invalidateQueries({ queryKey: ["admin", "roles"] });
          if (isSelf) queryClient.invalidateQueries({ queryKey: ["admin", "me"] });
          onDone(member ? `Saved ${saved.email}.` : `Created ${saved.email}. We've emailed them a link to set their password.`);
        } catch (e) {
          setStatus({ error: apiErrorMessage(e, "Couldn't save the staff member.") });
        }
      }}
    >
      {({ values }) => {
        const role = catalog.roles.find((r) => r.value === values.role);
        return (
          <Form noValidate className="flex flex-col gap-gutter-md">
            <FormStatus />
            <div className="grid grid-cols-2 gap-gutter-md">
              <TextField name="first_name" label="First name" />
              <TextField name="last_name" label="Last name" />
            </div>
            <TextField name="email" type="email" label="Work email" />
            <TextField name="phone" type="tel" label="Phone" />
            {isSelf ? (
              <p className="rounded-sm bg-surface-container-low px-3 py-2 text-body-sm">You can&apos;t change your own role or access. Ask another super admin.</p>
            ) : (
              <>
                <SelectField name="role" label="Role" options={roleOptions} />
                {role && <p className="-mt-gutter-sm text-body-sm text-on-surface-variant">{role.description}</p>}
                <CheckboxField name="custom" label="Customise access for this person" textSize="md" />
                {values.custom ? <AccessMatrix catalog={catalog} /> : role && <AccessSummary access={role.access} catalog={catalog} />}
                {member && <CheckboxField name="is_active" label="Account active (can sign in)" textSize="md" />}
              </>
            )}
            {!member && <p className="text-body-sm text-on-surface-variant">They&apos;ll get an email with a link to set their own password.</p>}
            <SubmitButton>{member ? "Save" : "Create staff account"}</SubmitButton>
          </Form>
        );
      }}
    </Formik>
  );
}

export function StaffView() {
  const roles = useQuery({ queryKey: ["admin", "roles"], queryFn: adminApi.roles });
  const staff = useQuery({ queryKey: ["admin", "staff"], queryFn: () => adminApi.staff() });
  const [editing, setEditing] = useState<StaffMember | "new" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const reset = useMutation({
    mutationFn: (id: number) => adminApi.sendStaffReset(id),
    onSuccess: (r) => setMessage(r.detail),
    onError: (e) => setMessage(apiErrorMessage(e)),
  });
  const catalog = roles.data;

  return (
    <RequireAccess module="staff">
      <AdminPageHeader
        title="Staff & Roles"
        description="Each role decides which sections a person can see (view) or change (manage). Customise one person's access without changing their role."
        actions={catalog && <Button leftIcon={<MdAdd aria-hidden />} onClick={() => setEditing("new")}>Add staff</Button>}
      />
      {message && (
        <p role="status" className="mb-gutter-md rounded-sm bg-surface-container-low px-3 py-2 text-body-sm">
          {message}
        </p>
      )}

      <DataTable
        caption="Staff"
        rows={staff.data}
        loading={staff.isLoading}
        getRowId={(m) => m.id}
        empty="No staff yet."
        columns={[
          {
            key: "name",
            header: "Name",
            cell: (m) => (
              <div>
                <p className="font-semibold">{m.full_name}</p>
                <p className="text-body-sm text-on-surface-variant">{m.email}</p>
              </div>
            ),
          },
          {
            key: "role",
            header: "Role",
            cell: (m) => (
              <span>
                {m.is_superuser && !m.role ? "Super Admin" : m.role_label}
                {m.admin_modules && <span className="block text-body-sm text-on-surface-variant">Custom access</span>}
              </span>
            ),
          },
          { key: "access", header: "Can use", cell: (m) => catalog && <AccessSummary access={m.access} catalog={catalog} />, hideOnMobile: true },
          { key: "login", header: "Last sign in", cell: (m) => <DateTime value={m.last_login} />, hideOnMobile: true },
          { key: "status", header: "Status", cell: (m) => <ActiveBadge active={m.is_active} /> },
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "right",
            cell: (m) => (
              <span className="flex justify-end gap-1">
                <Button size="sm" variant="ghost" disabled={!m.is_active} loading={reset.isPending && reset.variables === m.id} onClick={() => reset.mutate(m.id)}>
                  Send reset link
                </Button>
                <IconButton label={`Edit ${m.full_name}`} icon={<MdEdit />} variant="ghost" size="sm" onClick={() => setEditing(m)} />
              </span>
            ),
          },
        ]}
      />

      <h2 className="mb-gutter-sm mt-gutter-xl text-title-lg">Roles</h2>
      <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2 xl:grid-cols-3">
        {catalog?.roles.map((r) => (
          <Card key={r.value} padding="lg" className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-title-md">{r.label}</h3>
              <span className="text-body-sm text-on-surface-variant">
                {r.staff_count} {r.staff_count === 1 ? "person" : "people"}
              </span>
            </div>
            <p className="text-body-sm text-on-surface-variant">{r.description}</p>
            <AccessSummary access={r.access} catalog={catalog} />
          </Card>
        ))}
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add staff member" : "Edit staff member"} size="lg">
        {editing !== null && catalog && (
          <StaffForm
            member={editing === "new" ? null : editing}
            catalog={catalog}
            onDone={(m) => {
              setEditing(null);
              setMessage(m);
            }}
          />
        )}
      </Modal>
    </RequireAccess>
  );
}
