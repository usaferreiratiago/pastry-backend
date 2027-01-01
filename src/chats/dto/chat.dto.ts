import { Type } from "class-transformer";
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export const CHAT_PARTICIPANT_ROLES = [
  "operator",
  "dispatch",
  "manager",
  "administrator",
  "supplier",
] as const;

export type ChatParticipantRole = (typeof CHAT_PARTICIPANT_ROLES)[number];

export const CHAT_CONVERSATION_TYPES = ["direct", "group"] as const;
export type ChatConversationType = (typeof CHAT_CONVERSATION_TYPES)[number];

export const CHAT_GROUP_KINDS = ["operators", "suppliers", "mixed"] as const;
export type ChatGroupKind = (typeof CHAT_GROUP_KINDS)[number];

export class CreateConversationDto {
  @IsIn(CHAT_CONVERSATION_TYPES)
  type!: ChatConversationType;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsIn(CHAT_GROUP_KINDS)
  groupKind?: ChatGroupKind;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_800_000)
  avatarUrl?: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  participantIds!: string[];

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  createdBy!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  createdByName!: string;
}

export class CreateChatMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  senderId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  senderName!: string;

  @IsIn(CHAT_PARTICIPANT_ROLES)
  senderRole!: ChatParticipantRole;

  @IsOptional()
  @IsString()
  @MaxLength(2_800_000)
  senderAvatarUrl?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text!: string;
}

export class MarkMessagesReadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  readerId!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  messageIds?: string[];
}

export class QueryConversationsDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  participantId?: string;
}

export interface ChatConversationRecord {
  id: string;
  type: ChatConversationType;
  title: string;
  groupKind?: ChatGroupKind;
  state?: string;
  avatarUrl?: string;
  participantIds: string[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: ChatParticipantRole;
  senderAvatarUrl?: string;
  text: string;
  createdAt: string;
  readBy: string[];
}
