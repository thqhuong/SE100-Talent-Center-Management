import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { DatabaseService } from './database.service';
import { AttendanceProgressController } from './modules/attendance-progress/attendance-progress.controller';
import { MusicProgressService } from './modules/attendance-progress/music-progress.service';
import { CatalogController } from './modules/catalog/catalog.controller';
import { RoomCapacityService } from './modules/catalog/room-capacity.service';
import { ClassesController } from './modules/classes/classes.controller';
import { DashboardController } from './modules/dashboard/dashboard.controller';
import { EnrollmentBillingController } from './modules/enrollment-billing/enrollment-billing.controller';
import { EnrollmentBillingService } from './modules/enrollment-billing/enrollment-billing.service';
import { GovernanceController } from './modules/governance/governance.controller';
import { MakeupAssistantController } from './modules/makeup-assistant/makeup-assistant.controller';
import { MakeupAssistantService } from './modules/makeup-assistant/makeup-assistant.service';
import { CenterRulesService } from './modules/shared/center-rules.service';
import { CopilotController } from './modules/copilot/copilot.controller';
import { CopilotService } from './modules/copilot/copilot.service';
import { CopilotToolsService } from './modules/copilot/copilot-tools.service';
import { ScheduleController } from './schedule/schedule.controller';

@Module({
  imports: [ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }])],
  providers: [
    DatabaseService,
    AuthService,
    RoomCapacityService,
    EnrollmentBillingService,
    MusicProgressService,
    MakeupAssistantService,
    CenterRulesService,
    CopilotToolsService,
    CopilotService,
  ],
  controllers: [
    CatalogController,
    AuthController,
    ScheduleController,
    DashboardController,
    ClassesController,
    EnrollmentBillingController,
    AttendanceProgressController,
    MakeupAssistantController,
    GovernanceController,
    CopilotController,
  ],
})
export class AppModule { }
