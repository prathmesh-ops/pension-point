import { Module } from "@nestjs/common";
import { CasesModule } from "../cases/cases.module";
import { PensionersModule } from "../pensioners/pensioners.module";
import { RollModule } from "../roll/roll.module";
import { DemoController } from "./demo.controller";
import { DemoService } from "./demo.service";

/** Loads synthetic demo cases, pensioners and bills through the real services. */
@Module({
  imports: [CasesModule, RollModule, PensionersModule],
  controllers: [DemoController],
  providers: [DemoService],
})
export class DemoModule {}
