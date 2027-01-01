import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  ChatConversationRecord,
  ChatMessageRecord,
  CreateChatMessageDto,
  CreateConversationDto,
  MarkMessagesReadDto,
  QueryConversationsDto,
} from './dto/chat.dto';

@Injectable()
export class ChatsService {
  private readonly conversations = new Map<string, ChatConversationRecord>();
  private readonly messagesByConversation = new Map<
    string,
    ChatMessageRecord[]
  >();

  findAllConversations(query: QueryConversationsDto): ChatConversationRecord[] {
    const q = query.search?.trim().toLowerCase() ?? '';
    const stateFilter = query.state?.trim().toUpperCase() ?? '';
    const participantId = query.participantId?.trim() ?? '';

    return Array.from(this.conversations.values())
      .filter((conv) => {
        if (participantId && !conv.participantIds.includes(participantId)) {
          return false;
        }
        if (stateFilter && (conv.state ?? '').toUpperCase() !== stateFilter) {
          return false;
        }
        if (!q) return true;

        const haystack = [
          conv.title,
          conv.state ?? '',
          conv.groupKind ?? '',
          conv.type,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getConversation(conversationId: string): ChatConversationRecord {
    const conv = this.conversations.get(conversationId);
    if (!conv) {
      throw new NotFoundException(
        `Conversation '${conversationId}' was not found`,
      );
    }
    return conv;
  }

  createConversation(dto: CreateConversationDto): ChatConversationRecord {
    const participantIds = Array.from(
      new Set([
        dto.createdBy.trim(),
        ...dto.participantIds.map((id) => id.trim()),
      ]),
    ).filter(Boolean);

    if (dto.type === 'direct' && participantIds.length === 2) {
      const existing = Array.from(this.conversations.values()).find(
        (conv) =>
          conv.type === 'direct' &&
          conv.participantIds.length === 2 &&
          participantIds.every((id) => conv.participantIds.includes(id)),
      );
      if (existing) {
        return existing;
      }
    }

    const now = new Date().toISOString();
    const state = dto.state?.trim().toUpperCase();
    const record: ChatConversationRecord = {
      id: `${dto.type === 'group' ? 'grp' : 'dir'}-${randomUUID()}`,
      type: dto.type,
      title: dto.title.trim(),
      ...(dto.groupKind ? { groupKind: dto.groupKind } : {}),
      ...(state ? { state } : {}),
      ...(dto.avatarUrl?.trim() ? { avatarUrl: dto.avatarUrl.trim() } : {}),
      participantIds,
      createdBy: dto.createdBy.trim(),
      createdByName: dto.createdByName.trim(),
      createdAt: now,
      updatedAt: now,
    };

    this.conversations.set(record.id, record);
    this.messagesByConversation.set(record.id, []);
    return record;
  }

  listMessages(conversationId: string): ChatMessageRecord[] {
    this.getConversation(conversationId);
    return [...(this.messagesByConversation.get(conversationId) ?? [])];
  }

  sendMessage(
    conversationId: string,
    dto: CreateChatMessageDto,
  ): ChatMessageRecord {
    const conv = this.getConversation(conversationId);
    const now = new Date().toISOString();
    const senderId = dto.senderId.trim();

    const message: ChatMessageRecord = {
      id: `msg-${randomUUID()}`,
      conversationId,
      senderId,
      senderName: dto.senderName.trim(),
      senderRole: dto.senderRole,
      ...(dto.senderAvatarUrl?.trim()
        ? { senderAvatarUrl: dto.senderAvatarUrl.trim() }
        : {}),
      text: dto.text.trim(),
      createdAt: now,
      readBy: [senderId],
    };

    const current = this.messagesByConversation.get(conversationId) ?? [];
    current.push(message);
    this.messagesByConversation.set(conversationId, current);

    this.conversations.set(conversationId, {
      ...conv,
      updatedAt: now,
    });

    return message;
  }

  markAsRead(
    conversationId: string,
    dto: MarkMessagesReadDto,
  ): { conversationId: string; updatedCount: number } {
    this.getConversation(conversationId);
    const readerId = dto.readerId.trim();
    const targetIds = dto.messageIds ? new Set(dto.messageIds) : null;

    const current = this.messagesByConversation.get(conversationId) ?? [];
    let updatedCount = 0;

    const next = current.map((msg) => {
      if (targetIds && !targetIds.has(msg.id)) return msg;
      if (msg.readBy.includes(readerId)) return msg;
      updatedCount += 1;
      return {
        ...msg,
        readBy: [...msg.readBy, readerId],
      };
    });

    this.messagesByConversation.set(conversationId, next);
    return { conversationId, updatedCount };
  }

  deleteHistory(
    conversationId: string,
    actorRole: string,
  ): { conversationId: string; cleared: boolean } {
    this.getConversation(conversationId);
    if (actorRole !== 'administrator') {
      throw new ForbiddenException(
        'Only an administrator can delete chat history',
      );
    }

    this.messagesByConversation.set(conversationId, []);
    return { conversationId, cleared: true };
  }
}
