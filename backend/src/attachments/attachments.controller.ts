import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { AttachmentsService } from './attachments.service';

@ApiTags('Attachments')
@ApiBearerAuth()
@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload file attachment to a task or project' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async upload(
    @CurrentUser() user: AuthContextUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('taskId') taskId?: string,
    @Body('projectId') projectId?: string,
  ) {
    return this.attachmentsService.upload(user, file, { taskId, projectId });
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download a permitted file attachment' })
  async download(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { attachment, buffer } = await this.attachmentsService.getDownloadInfo(
      user,
      id,
    );
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${attachment.filename.replace(/"/g, '')}"`,
    );
    res.send(buffer);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete attachment' })
  async remove(@CurrentUser() user: AuthContextUser, @Param('id') id: string) {
    return this.attachmentsService.delete(user, id);
  }
}
