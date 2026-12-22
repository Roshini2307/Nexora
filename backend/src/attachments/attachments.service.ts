import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProjectRole, WorkspaceRole } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { TasksService } from '../tasks/tasks.service';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tasksService: TasksService,
    private readonly projectsService: ProjectsService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  private getStorageRoot(): string {
    const dir = this.config.get<string>('LOCAL_STORAGE_DIR') ?? './storage/uploads';
    return path.resolve(process.cwd(), dir);
  }

  async upload(
    actor: AuthContextUser,
    file: Express.Multer.File,
    target: { taskId?: string; projectId?: string },
  ) {
    if (!file) {
      throw new BadRequestException('File is required.');
    }

    if (!target.taskId && !target.projectId) {
      throw new BadRequestException('Either taskId or projectId must be provided.');
    }

    const maxBytes = this.config.get<number>('MAX_UPLOAD_BYTES') ?? 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException(
        `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}`);
    }

    if (target.taskId) {
      await this.tasksService.assertTaskEditAccess(actor, target.taskId);
    } else if (target.projectId) {
      const project = await this.projectsService.assertProjectAccess(
        actor,
        target.projectId,
      );
      if (actor.role !== WorkspaceRole.ADMIN) {
        const member = project.members.find((m) => m.userId === actor.id);
        if (
          project.managerId !== actor.id &&
          (!member || member.projectRole === ProjectRole.VIEWER)
        ) {
          throw new ForbiddenException(
            'Project viewers or non-members cannot upload project files.',
          );
        }
      }
    }

    const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    const storageKey = `${actor.workspaceId}/${randomUUID()}${safeExt}`;
    const fullPath = path.join(this.getStorageRoot(), storageKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file.buffer);

    const attachment = await this.prisma.attachment.create({
      data: {
        workspaceId: actor.workspaceId,
        uploaderId: actor.id,
        taskId: target.taskId ?? null,
        projectId: target.projectId ?? null,
        storageKey,
        filename: path.basename(file.originalname),
        mimeType: file.mimetype,
        size: file.size,
      },
      include: {
        uploader: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: target.taskId ? 'TASK' : 'PROJECT',
      entityId: (target.taskId ?? target.projectId)!,
      action: 'ATTACHMENT_UPLOADED',
      afterMetadata: {
        attachmentId: attachment.id,
        filename: attachment.filename,
        size: attachment.size,
      },
    });

    return attachment;
  }

  async getDownloadInfo(user: AuthContextUser, id: string) {
    const attachment = await this.prisma.attachment.findFirst({
      where: { id, workspaceId: user.workspaceId },
    });
    if (!attachment) {
      throw new NotFoundException('Attachment not found.');
    }

    if (attachment.taskId) {
      await this.tasksService.assertTaskViewAccess(user, attachment.taskId);
    } else if (attachment.projectId) {
      await this.projectsService.assertProjectAccess(user, attachment.projectId);
    }

    const fullPath = path.join(this.getStorageRoot(), attachment.storageKey);
    const buffer = await fs.readFile(fullPath);

    return {
      attachment,
      buffer,
    };
  }

  async delete(actor: AuthContextUser, id: string) {
    const attachment = await this.prisma.attachment.findFirst({
      where: { id, workspaceId: actor.workspaceId },
    });
    if (!attachment) throw new NotFoundException('Attachment not found.');

    const isPrivileged =
      actor.role === WorkspaceRole.ADMIN || actor.role === WorkspaceRole.MANAGER;
    if (!isPrivileged && attachment.uploaderId !== actor.id) {
      throw new ForbiddenException('Only the uploader or a manager can delete this file.');
    }

    const fullPath = path.join(this.getStorageRoot(), attachment.storageKey);
    await fs.unlink(fullPath).catch(() => undefined);
    await this.prisma.attachment.delete({ where: { id } });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'ATTACHMENT',
      entityId: id,
      action: 'ATTACHMENT_DELETED',
      beforeMetadata: { filename: attachment.filename },
    });

    return { message: 'Attachment deleted.' };
  }
}
