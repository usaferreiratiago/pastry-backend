import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenantId,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../common/interfaces/request-context.interface';
import { CreateConversationDto, SendMessageDto } from './dto/messaging.dto';
import { MessagingService } from './messaging.service';

@ApiTags('Messaging & Announcements')
@ApiBearerAuth()
@Controller('messaging')
export class MessagingController {
  constructor(private readonly messagingService: MessagingService) {}

  @Post('conversations')
  @RequirePermissions('chat.announcement.create')
  createConversation(
    @CurrentTenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateConversationDto,
  ) {
    return this.messagingService.createConversation(tenantId, user.userId, dto);
  }

  @Get('conversations')
  listConversations(@CurrentTenantId() tenantId: string) {
    return this.messagingService.listConversations(tenantId);
  }

  @Post('conversations/:id/messages')
  sendMessage(
    @CurrentTenantId() tenantId: string,
    @Param('id') conversationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagingService.sendMessage(
      tenantId,
      conversationId,
      user.userId,
      dto,
    );
  }
}
