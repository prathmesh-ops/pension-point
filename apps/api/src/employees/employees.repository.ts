import { Inject, Injectable } from "@nestjs/common";
import type { EmployeeCreateInput, EmployeeScheme, EmployeeStatus, EmployeeView } from "@pp/shared";
import { TenantDb } from "../tenancy/tenant-db.service";

interface EmployeeRow {
  id: string;
  employee_code: string;
  name: string;
  designation_name: string;
  department_id: string;
  department_code: string;
  department_name: string;
  date_of_birth: string;
  date_of_joining: string;
  expected_retirement_date: string;
  pay_commission: string;
  last_pay: string | null;
  scheme: string;
  status: string;
  case_id: string | null;
  source: string;
}

@Injectable()
export class EmployeesRepository {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  private get t() {
    return this.db.tenantId;
  }

  async list(view: "pipeline" | "all"): Promise<EmployeeView[]> {
    const whereExtra = view === "pipeline" ? `AND e.status = 'ACTIVE' AND e.case_id IS NULL` : "";
    const rows = await this.db.query<EmployeeRow>(
      `SELECT e.id, e.employee_code, e.name, e.designation_name, e.department_id,
              d.code AS department_code, d.name_en AS department_name,
              e.date_of_birth::text, e.date_of_joining::text, e.expected_retirement_date::text,
              e.pay_commission, e.last_pay::text, e.scheme, e.status, e.case_id::text, e.source
         FROM employees e
         JOIN departments d ON d.id = e.department_id AND d.tenant_id = e.tenant_id
        WHERE e.tenant_id = $1 ${whereExtra}
        ORDER BY e.expected_retirement_date ASC, e.name ASC`,
      [this.t],
    );
    return rows.map((r) => ({
      id: r.id,
      employeeCode: r.employee_code,
      name: r.name,
      designationName: r.designation_name,
      departmentId: r.department_id,
      departmentCode: r.department_code,
      departmentName: r.department_name,
      dateOfBirth: r.date_of_birth,
      dateOfJoining: r.date_of_joining,
      expectedRetirementDate: r.expected_retirement_date,
      payCommission: r.pay_commission,
      lastPay: r.last_pay,
      scheme: r.scheme as EmployeeScheme,
      status: r.status as EmployeeStatus,
      caseId: r.case_id,
      source: r.source,
    }));
  }

  async create(input: EmployeeCreateInput, by: string): Promise<{ id: string }> {
    const [row] = await this.db.query<{ id: string }>(
      `INSERT INTO employees
         (tenant_id, employee_code, name, designation_name, department_id,
          date_of_birth, date_of_joining, expected_retirement_date,
          pay_commission, last_pay, scheme, source, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6::date,$7::date,$8::date,$9,$10,$11,'MANUAL',$12,$12)
       RETURNING id`,
      [
        this.t,
        input.employeeCode,
        input.name,
        input.designationName,
        input.departmentId,
        input.dateOfBirth,
        input.dateOfJoining,
        input.expectedRetirementDate,
        input.payCommission,
        input.lastPay ?? null,
        input.scheme,
        by,
      ],
    );
    return row!;
  }
}
