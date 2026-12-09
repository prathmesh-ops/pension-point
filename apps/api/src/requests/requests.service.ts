import { Inject, Injectable } from "@nestjs/common";
import {
  GRIEVANCE_CATEGORIES,
  type GrievanceCategory,
  type GrievanceCreateInput,
  type GrievanceResolveInput,
  type GrievancesListView,
} from "@pp/shared";
import { AuditService } from "../audit/audit.service";
import { badRequest, notFound } from "../auth/errors";
import type { Principal } from "../auth/ports";
import { RequestsRepository } from "./requests.repository";

@Injectable()
export class RequestsService {
  constructor(
    @Inject(RequestsRepository) private readonly repo: RequestsRepository,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(): Promise<GrievancesListView> {
    const items = await this.repo.list();
    const byCategory = Object.fromEntries(GRIEVANCE_CATEGORIES.map((c) => [c, 0])) as Record<
      GrievanceCategory,
      number
    >;
    for (const i of items) {
      if (i.status !== "RESOLVED") byCategory[i.category] = (byCategory[i.category] ?? 0) + 1;
    }
    const open = items.filter((i) => i.status !== "RESOLVED").length;
    const overdue = items.filter((i) => i.status === "OVERDUE").length;
    const resolved = items.filter((i) => i.status === "RESOLVED").length;
    return {
      items,
      counts: {
        open,
        overdue,
        resolved,
        all: items.length,
        byCategory,
      },
    };
  }

  async create(p: Principal, input: GrievanceCreateInput) {
    const requestNo = await this.repo.nextRequestNo();
    const created = await this.repo.create(requestNo, input, p.userId);
    await this.audit.record({
      action: "request.created",
      entityType: "grievance",
      entityId: created.id,
      after: { requestNo: created.requestNo, category: input.category, channel: input.channel },
    });
    return created;
  }

  async resolve(p: Principal, id: string, input: GrievanceResolveInput) {
    const row = await this.repo.find(id);
    if (!row) throw notFound("request.notFound");
    if (row.status === "RESOLVED") throw badRequest("request.alreadyResolved");
    await this.repo.resolve(id, input.resolutionNote, p.userId);
    await this.audit.record({
      action: "request.resolved",
      entityType: "grievance",
      entityId: id,
      before: { status: row.status },
      after: { status: "RESOLVED" },
      reason: input.resolutionNote,
    });
    return { id, status: "RESOLVED" as const };
  }
}
