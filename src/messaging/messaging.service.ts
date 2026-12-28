import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateConversationDto, SendMessageDto } from './dto/messaging.dto';

@Injectable()
export class MessagingService {
  constructor(private readonly prisma: PrismaService) {}

  createConversation(
    tenantId: string,
    userId: string,
    dto: CreateConversationDto,
  ) {
    return this.prisma.conversation.create({
      data: {
        tenantId,
        createdById: userId,
        type: dto.type,
        title: dto.title,
        requiresAck: dto.requiresAck ?? false,
      },
    });
  }

  async sendMessage(
    tenantId: string,
    conversationId: string,
    senderId: string,
    dto: SendMessageDto,
  ) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
    });
    if (!conv) throw new NotFoundException('Conversation not found in tenant');

    return this.prisma.message.create({
      data: {
        conversationId: conv.id,
        senderId,
        content: dto.content,
      },
    });
  }

  listConversations(tenantId: string) {
    return this.prisma.conversation.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }
}
