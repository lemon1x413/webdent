import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, Roles } from '../auth/decorators';
import type { SessionPayload } from '../auth/session';
import { ImagesService, MAX_IMAGE_BYTES } from './images.service';

class UploadImageDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

@Controller()
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  /** A larger file is cut off by multer with 413 before it is fully read. */
  // shortcut: multer keeps the whole file in memory (up to 20 MB per upload); switch to diskStorage when one server hosts many clinics or RAM is tight.
  @Roles(['DOCTOR'])
  @Post('visits/:id/images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }))
  upload(
    @CurrentUser() session: SessionPayload,
    @Param('id', ParseUUIDPipe) visitId: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Body() dto: UploadImageDto,
  ) {
    return this.images.upload(session, visitId, file?.buffer, dto.comment);
  }
}
