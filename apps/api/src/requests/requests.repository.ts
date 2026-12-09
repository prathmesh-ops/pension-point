import { Inject, Injectable } from "@nestjs/common";
import type {
  GrievanceCategory,
  GrievanceChannel,
  GrievanceCreateInput,
  GrievanceStatus,
  GrievanceView,
} from "@pp/shared";
import { TenantDb } from "../tenancy/tenant-db.service";

interface GrievanceRow {
  id: string;
  request_no: string;
  pensioner_id: string | null;
  pensioner_no: string | null;
  pensioner_name: string;
  category: string;
  channel: string;
  status: string;
  target_date: string;
  received_at: Date;
  resolved_at: Date | null;
  tone_flag: string | null;
  notes: string;
  resolution_note: string | null;
  source: string;
}

@Injectable()
export class RequestsRepository {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  private get t() {
    return this.db.tenantId;
  }

  async list(): Promise<GrievanceView[]> {
    const rows = await this.db.query<GrievanceRow>(
      `SELECT id, request_no, pensioner_id::text, pensioner_no, pensioner_name, category, channel,
              status, target_date::text, received_at, resolved_at, tone_flag, notes, resolution_note, source
         FROM grievances
        WHERE tenant_id = $1
        ORDER BY CASE status WHEN 'OVERDUE' THEN 0 WHEN 'NEW' THEN 1 WHEN 'IN_PROGRESS' THEN 2 ELSE 3 END,
                 target_date ASC, received_at DESC`,
      [this.t],
    );
    return rows.map((r) => ({
      id: r.id,
      requestNo: r.request_no,
      pensionerId: r.pensioner_id,
      pensionerNo: r.pensioner_no,
      pensionerName: r.pensioner_name,
      category: r.category as GrievanceCategory,
      channel: r.channel as GrievanceChannel,
      status: r.status as GrievanceStatus,
      targetDate: r.target_date,
      receivedAt: r.received_at.toISOString(),
      resolvedAt: r.resolved_at ? r.resolved_at.toISOString() : null,
      toneFlag: r.tone_flag,
      notes: r.notes,
      resolutionNote: r.resolution_note,
      source: r.source,
    }));
  }

  async find(id: string): Promise<{ id: string; request_no: string; status: string } | undefined> {
    const rows = await this.db.query<{ id: string; request_no: string; status: string }>(
      `SELECT id, request_no, status FROM grievances WHERE tenant_id = $1 AND id = $2`,
      [this.t, id],
    );
    return rows[0];
  }

  async nextRequestNo(): Promise<string> {
    const [row] = await this.db.query<{ n: number }>(
      `SELECT count(*)::int + 1040 AS n FROM grievances WHERE tenant_id = $1`,
      [this.t],
    );
    const yr = String(new Date().getUTCFullYear()).slice(-2);
    return `GRV-${yr}-${row?.n ?? 1040}`;
  }

  async create(
    requestNo: string,
    input: GrievanceCreateInput,
    by: string,
  ): Promise<{ id: string; requestNo: string }> {
    const [row] = await this.db.query<{ id: string }>(
      `INSERT INTO grievances
         (tenant_id, request_no, pensioner_no, pensioner_name, category, channel, status,
          target_date, notes, source, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,'NEW',$7::date,$8,'MANUAL',$9,$9)
       RETURNING id`,
      [
        this.t,
        requestNo,
        input.pensionerNo ?? null,
        input.pensionerName,
        input.category,
        input.channel,
        input.targetDate,
        input.notes,
        by,
      ],
    );
    return { id: row!.id, requestNo };
  }

  async resolve(id: string, note: string, by: string): Promise<void> {
    await this.db.query(
      `UPDATE grievances
          SET status = 'RESOLVED', resolved_at = now(), resolution_note = $3, updated_by = $4
        WHERE tenant_id = $1 AND id = $2`,
      [this.t, id, note, by],
    );
  }
}
