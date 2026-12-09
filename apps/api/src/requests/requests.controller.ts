import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { grievanceCreateSchema, grievanceResolveSchema } from "@pp/shared";
import type { Request } from "express";
import { PermissionGuard, RequirePermissions } from "../access/permission.guard";
import { principalOf } from "../auth/ports";
import { parse } from "../auth/validate";
import { RequestsService } from "./requests.service";

@Controller("requests")
@UseGuards(PermissionGuard)
export class RequestsController {
  constructor(@Inject(RequestsService) private readonly svc: RequestsService) {}

  @RequirePermissions("request.view")
  @Get()
  list() {
    return this.svc.list();
  }

  @RequirePermissions("request.resolve")
  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.svc.create(principalOf(req), parse(grievanceCreateSchema, body));
  }

  @RequirePermissions("request.resolve")
  @Post(":id/resolve")
  @HttpCode(200)
  resolve(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    return this.svc.resolve(principalOf(req), id, parse(grievanceResolveSchema, body));
  }
}
