import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { lcRecordSchema, pensionerDetachSchema } from "@pp/shared";
import type { Request } from "express";
import { RequirePermissions } from "../access/permission.guard";
import { principalOf } from "../auth/ports";
import { parse } from "../auth/validate";
import { PensionersService } from "./pensioners.service";

/** Pensioner register and life certificates (PP-10-1, demo slice). */
@Controller("pensioners")
export class PensionersController {
  constructor(@Inject(PensionersService) private readonly svc: PensionersService) {}

  @RequirePermissions("pensioner.view")
  @Get()
  list() {
    return this.svc.list();
  }

  @RequirePermissions("pensioner.view")
  @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.svc.get(id);
  }

  @RequirePermissions("lc.record")
  @Post(":id/life-certificate")
  @HttpCode(200)
  recordLc(@Req() req: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.svc.recordLc(principalOf(req), id, parse(lcRecordSchema, body));
  }

  @RequirePermissions("pensioner.event.record")
  @Post(":id/detach")
  @HttpCode(200)
  detach(@Req() req: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(pensionerDetachSchema, body);
    return this.svc.detach(principalOf(req), id, b.reason);
  }
}