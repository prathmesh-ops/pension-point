import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { PermissionGuard, RequireAnyPermission } from "../access/permission.guard";
import { NotificationsRepository } from "./notifications.repository";

@Controller("notifications")
@UseGuards(PermissionGuard)
export class NotificationsController {
  constructor(@Inject(NotificationsRepository) private readonly repo: NotificationsRepository) {}

  @RequireAnyPermission("case.view.scope", "case.view.all", "pensioner.view", "request.view")
  @Get()
  async list(@Query("channel") channel?: string) {
    const items = await this.repo.list(channel);
    return { items };
  }
}
