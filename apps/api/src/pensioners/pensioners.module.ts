import { Module } from "@nestjs/common";
import { PensionersController } from "./pensioners.controller";
import { PensionersRepository } from "./pensioners.repository";
import { PensionersService } from "./pensioners.service";

@Module({
  controllers: [PensionersController],
  providers: [PensionersRepository, PensionersService],
  exports: [PensionersService],
})
export class PensionersModule {}