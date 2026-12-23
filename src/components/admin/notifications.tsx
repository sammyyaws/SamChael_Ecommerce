"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MdNotificationsNone } from "react-icons/md";
import { IconButton } from "@/components/ui";
import { cn } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import { DateTime } from "./ui";

const KEY = ["admin", "notifications"];

/** Top-bar bell: alerts for the sections this staff member can see (new orders, low stock, payments, support…). */
export function NotificationBell() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data } = useQuery({ queryKey: KEY, queryFn: () => adminApi.notifications(), refetchInterval: 60_000 });
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const readAll = useMutation({ mutationFn: adminApi.readAllNotifications, onSuccess: refresh });
  const readOne = useMutation({ mutationFn: (id: number) => adminApi.readNotifications([id]), onSuccess: refresh });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const unread = data?.unread ?? 0;
  return (
    <div ref={ref} className="relative">
      <IconButton
        label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        icon={<MdNotificationsNone />}
        variant="ghost"
        badge={unread > 99 ? 99 : unread}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div className="fixed inset-x-2 top-16 z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between border-b border-outline-variant px-gutter-md py-gutter-sm">
            <h2 className="text-title-md">Notifications</h2>
            {unread > 0 && (
              <button type="button" className="text-label-md text-secondary hover:underline" onClick={() => readAll.mutate()}>
                Mark all as read
              </button>
            )}
          </div>
          <ul className="flex-1 overflow-y-auto">
            {!data?.results.length && <li className="px-gutter-md py-gutter-lg text-center text-body-md text-on-surface-variant">You&apos;re all caught up.</li>}
            {data?.results.map((n) => {
              const body = (
                <>
                  <span className="flex items-start justify-between gap-gutter-sm">
                    <span className={cn("text-label-lg", !n.is_read && "font-semibold")}>{n.title}</span>
                    {!n.is_read && <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary" />}
                  </span>
                  {n.body && <span className="line-clamp-2 text-body-sm text-on-surface-variant">{n.body}</span>}
                  <span className="text-body-sm text-on-surface-variant">
                    {n.kind_label} · <DateTime value={n.created_at} />
                  </span>
                </>
              );
              const cls = cn("flex flex-col gap-0.5 border-b border-outline-variant px-gutter-md py-gutter-sm text-left hover:bg-surface-container-low", !n.is_read && "bg-surface-container-low/60");
              const onClick = () => {
                if (!n.is_read) readOne.mutate(n.id);
                if (n.link) setOpen(false);
              };
              return (
                <li key={n.id}>
                  {n.link ? (
                    <Link href={n.link} className={cls} onClick={onClick}>
                      {body}
                    </Link>
                  ) : (
                    <button type="button" className={cn(cls, "w-full")} onClick={onClick}>
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
