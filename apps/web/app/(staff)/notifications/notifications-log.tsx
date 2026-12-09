"use client";

import type { NotificationLogView } from "@pp/shared";
import {
  Card,
  DataTable,
  DateText,
  PageHeader,
  StatCard,
  StatusChip,
  Tabs,
  TabsList,
  TabsTrigger,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, CheckCircle2, MessageSquare, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useResource } from "../../../lib/use-api";

const NOTIF_TONE: Record<string, StatusTone> = {
  DELIVERED: "approved",
  SENT: "in-progress",
  QUEUED: "draft",
  FAILED: "rejected",
};

export function NotificationsLog() {
  const t = useTranslations("notificationsLog");
  const { data, loading, error } = useResource<{ items: NotificationLogView[] }>("/notifications");
  const [channel, setChannel] = useState<"ALL" | "WHATSAPP" | "SMS">("ALL");

  const all = data?.items ?? [];
  const items = useMemo(() => {
    if (channel === "ALL") return all;
    return all.filter((n) => n.channel === channel);
  }, [all, channel]);

  const delivered = all.filter((n) => n.status === "DELIVERED").length;
  const failed = all.filter((n) => n.status === "FAILED").length;
  const whatsappCount = all.filter((n) => n.channel === "WHATSAPP").length;

  const columns = useMemo<ColumnDef<NotificationLogView, unknown>[]>(
    () => [
      {
        accessorKey: "recipientName",
        header: t("colRecipient"),
        enableHiding: false,
        cell: (c) => (
          <div>
            <p className="font-semibold text-ink">{c.getValue<string>()}</p>
            <p className="tabular text-xs text-ink-muted">{c.row.original.recipientMasked}</p>
          </div>
        ),
      },
      {
        accessorKey: "channel",
        header: t("colChannel"),
        cell: (c) => t(`channel.${c.getValue<string>()}`),
      },
      {
        accessorKey: "category",
        header: t("colCategory"),
        cell: (c) => t(`cat.${c.getValue<string>()}`),
        meta: { hideBelow: "md" },
      },
      {
        accessorKey: "messagePreview",
        header: t("colMessage"),
        cell: (c) => (
          <p className="max-w-md whitespace-normal text-sm text-ink-muted">
            {c.getValue<string>()}
          </p>
        ),
      },
      {
        accessorKey: "status",
        header: t("colStatus"),
        cell: (c) => {
          const s = c.getValue<string>();
          return <StatusChip tone={NOTIF_TONE[s] ?? "draft"}>{t(`status.${s}`)}</StatusChip>;
        },
      },
      {
        accessorKey: "sentAt",
        header: t("colSentAt"),
        cell: (c) => <DateText value={c.getValue<string>()} />,
        meta: { hideBelow: "lg" },
      },
    ],
    [t],
  );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
      />
      <p className="-mt-3 text-sm text-ink-muted">{t("intro")}</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("kpiTotal")}
          value={<span className="tabular">{loading ? "…" : all.length}</span>}
          icon={<Send className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiWhatsApp")}
          value={<span className="tabular">{loading ? "…" : whatsappCount}</span>}
          icon={<MessageSquare className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiDelivered")}
          value={<span className="tabular">{loading ? "…" : delivered}</span>}
          icon={<CheckCircle2 className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiFailed")}
          value={<span className="tabular">{loading ? "…" : failed}</span>}
          icon={<AlertTriangle className="size-4" />}
          iconTone="amber"
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-status-bad">
          {t("loadFailed")}
        </p>
      ) : null}

      <Card className="overflow-hidden">
        <Tabs value={channel} onValueChange={(v) => setChannel(v as typeof channel)}>
          <TabsList className="px-4 pt-2">
            <TabsTrigger value="ALL" count={all.length}>
              {t("tabs.all")}
            </TabsTrigger>
            <TabsTrigger value="WHATSAPP" count={whatsappCount}>
              {t("tabs.whatsapp")}
            </TabsTrigger>
            <TabsTrigger value="SMS" count={all.filter((n) => n.channel === "SMS").length}>
              {t("tabs.sms")}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <DataTable
          columns={columns}
          data={items}
          getRowId={(r) => r.id}
          columnChooser={false}
          className="rounded-none border-0 shadow-none"
          labels={{
            caption: t("title"),
            empty: loading ? t("loading") : t("empty"),
            columns: t("columns"),
            sortAscending: t("sortAsc"),
            sortDescending: t("sortDesc"),
          }}
        />
      </Card>
    </div>
  );
}
