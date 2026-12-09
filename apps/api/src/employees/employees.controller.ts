import { Body, Controller, Get, Inject, Post, Query, Req, UseGuards } from "@nestjs/common";
import { employeeCreateSchema } from "@pp/shared";
import type { Request } from "express";
import {
  PermissionGuard,
  RequireAnyPermission,
  RequirePermissions,
} from "../access/permission.guard";
import { principalOf } from "../auth/ports";
import { parse } from "../auth/validate";
import { EmployeesService } from "./employees.service";

@Controller("employees")
@UseGuards(PermissionGuard)
export class EmployeesController {
  constructor(@Inject(EmployeesService) private readonly svc: EmployeesService) {}

  @RequireAnyPermission("case.create", "case.view.scope", "case.view.all")
  @Get()
  async list(@Query("view") view?: string) {
    const mode = view === "all" ? "all" : "pipeline";
    const items = await this.svc.list(mode);
    return { items };
  }

  @RequirePermissions("case.create")
  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.svc.create(principalOf(req), parse(employeeCreateSchema, body));
  }
}
