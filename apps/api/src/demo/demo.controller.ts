import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ensureLegacyPensionerSchema } from "@pp/shared";
import type { Request } from "express";
import { RequireAnyPermission, RequirePermissions } from "../access/permission.guard";
import { principalOf } from "../auth/ports";
import { parse } from "../auth/validate";
import { DemoService } from "./demo.service";

/** Demo data for a tenant in SETUP/UAT (never LIVE). Tenant admins only. */
@Controller("demo")
export class DemoController {
  constructor(@Inject(DemoService) private readonly svc: DemoService) {}

  @RequirePermissions("config.import")
  @Get()
  async status(@Req() req: Request) {
    return { ...(await this.svc.status()), tenantStatus: req.tenant?.status ?? null };
  }

  /** Unloaded rows from seed/pensioners/demo-legacy.json (SETUP/UAT register preview). */
  @RequirePermissions("pensioner.view")
  @Get("legacy-catalog-preview")
  legacyCatalogPreview(@Req() req: Request) {
    return this.svc.legacyCatalogPreview(req.tenant?.status ?? "LIVE");
  }

  @RequirePermissions("pensioner.view")
  @Get("legacy-pensioner")
  legacyPensioner(@Req() req: Request, @Query("no") no: string | undefined) {
    if (!no?.trim())
      throw new BadRequestException({ code: "common.validation", message: "pensionerNo required" });
    return this.svc.legacyPensionerLookup(
      req.tenant?.status ?? "LIVE",
      decodeURIComponent(no.trim()),
    );
  }

  @RequireAnyPermission("config.import", "lc.record", "pensioner.event.record")
  @Post("ensure-legacy-pensioner")
  @HttpCode(200)
  ensureLegacyPensioner(@Req() req: Request, @Body() body: unknown) {
    const b = parse(ensureLegacyPensionerSchema, body);
    return this.svc.ensureLegacyPensioner(
      req.tenant?.status ?? "LIVE",
      principalOf(req).userId,
      b.pensionerNo,
    );
  }

  @RequirePermissions("config.import")
  @Post("load")
  @HttpCode(200)
  load(@Req() req: Request) {
    return this.svc.load(req.tenant?.status ?? "LIVE", principalOf(req).userId);
  }

  /** Idempotently refreshes sample users' demo scope, demo cases, LCs and operations (non-LIVE). */
  @RequirePermissions("config.import")
  @Post("refresh")
  @HttpCode(200)
  refresh(@Req() req: Request) {
    return this.svc.refresh(req.tenant?.status ?? "LIVE", principalOf(req).userId);
  }

  /** Story 1.10: full intake for sample cases loaded earlier, plus the showcase cases. */
  @RequirePermissions("config.import")
  @Post("load-intake")
  @HttpCode(200)
  loadIntake(@Req() req: Request) {
    return this.svc.loadIntake(req.tenant?.status ?? "LIVE");
  }

  /** LC register sample for existing demo pensioners (once per tenant). */
  @RequirePermissions("config.import")
  @Post("seed-lc")
  @HttpCode(200)
  seedLc(@Req() req: Request) {
    return this.svc.seedLc(req.tenant?.status ?? "LIVE", principalOf(req).userId);
  }

  /** Synthetic legacy pensioners + LC sample when the register is empty (SETUP/UAT). */
  @RequirePermissions("config.import")
  @Post("seed-pensioners")
  @HttpCode(200)
  seedPensioners(@Req() req: Request) {
    return this.svc.seedPensionersOnly(req.tenant?.status ?? "LIVE", principalOf(req).userId);
  }

  /** Synthetic retiring employees, grievances and WhatsApp/SMS log (SETUP/UAT). */
  @RequirePermissions("config.import")
  @Post("seed-operations")
  @HttpCode(200)
  seedOperations(@Req() req: Request) {
    return this.svc.seedOperations(req.tenant?.status ?? "LIVE", principalOf(req).userId);
  }
}
