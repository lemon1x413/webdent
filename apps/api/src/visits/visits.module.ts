import { Module } from '@nestjs/common';
import { PatientHistoryController } from './patient-history.controller';
import { VisitsController } from './visits.controller';
import { VisitsService } from './visits.service';

@Module({
  controllers: [VisitsController, PatientHistoryController],
  providers: [VisitsService],
})
export class VisitsModule {}
