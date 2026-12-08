import { IsUUID } from 'class-validator';

export class StartVisitDto {
  @IsUUID()
  appointmentId: string;
}
