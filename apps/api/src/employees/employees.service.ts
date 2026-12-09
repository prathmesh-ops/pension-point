import { Inject, Injectable } from "@nestjs/common";
import type { EmployeeCreateInput, EmployeeView } from "@pp/shared";
import { AuditService } from "../audit/audit.service";
import { conflict } from "../auth/errors";
import type { Principal } from "../auth/ports";
import { EmployeesRepository } from "./employees.repository";

@Injectable()
export class EmployeesService {
  constructor(
    @Inject(EmployeesRepository) private readonly repo: EmployeesRepository,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  list(view: "pipeline" | "all"): Promise<EmployeeView[]> {
    return this.repo.list(view);
  }

  async create(p: Principal, input: EmployeeCreateInput): Promise<{ id: string }> {
    try {
      const created = await this.repo.create(input, p.userId);
      await this.audit.record({
        action: "employee.created",
        entityType: "employee",
        entityId: created.id,
        after: { employeeCode: input.employeeCode, departmentId: input.departmentId },
      });
      return created;
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        throw conflict("employee.duplicateCode");
      }
      throw err;
    }
  }
}
