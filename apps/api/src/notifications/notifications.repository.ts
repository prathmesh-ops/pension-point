import { Inject, Injectable } from "@nestjs/common";
import type {
  NotificationCategory,
  NotificationChannel,
  NotificationLogView,
  NotificationStatus,
} from "@pp/shared";
import { TenantDb } from "../tenancy/tenant-db.service";

interface NotificationRow {
  id: string;
  channel: string;
  recipient_name: string;
  recipient_masked: string;
  template_key: string;
  category: string;
  message_preview: string;
  status: string;
  sent_at: Date;
  source: string;
}

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  private get t() {
    return this.db.tenantId;
  }

  async list(channel?: string): Promise<NotificationLogView[]> {
    const hasFilter = channel === "WHATSAPP" || channel === "SMS" || channel === "EMAIL";
    const rows = await this.db.query<NotificationRow>(
      `SELECT id, channel, recipient_name, recipient_masked, template_key, category,
              message_preview, status, sent_at, source
         FROM notification_logs
        WHERE tenant_id = $1 ${hasFilter ? "AND channel = $2" : ""}
        ORDER BY sent_at DESC
        LIMIT 200`,
      hasFilter ? [this.t, channel] : [this.t],
    );
    return rows.map((r) => ({
      id: r.id,
      channel: r.channel as NotificationChannel,
      recipientName: r.recipient_name,
      recipientMasked: r.recipient_masked,
      templateKey: r.template_key,
      category: r.category as NotificationCategory,
      messagePreview: r.message_preview,
      status: r.status as NotificationStatus,
      sentAt: r.sent_at.toISOString(),
      source: r.source,
    }));
  }
}
