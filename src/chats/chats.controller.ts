import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ChatsService } from './chats.service';
import {
  CreateChatMessageDto,
  CreateConversationDto,
  MarkMessagesReadDto,
  QueryConversationsDto,
} from './dto/chat.dto';

@Controller('chats')
export class ChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  @Get('conversations')
  findAllConversations(@Query() query: QueryConversationsDto) {
    const data = this.chatsService.findAllConversations(query);
    return { data, total: data.length };
  }

  @Post('conversations')
  createConversation(@Body() dto: CreateConversationDto) {
    return { data: this.chatsService.createConversation(dto) };
  }

  @Get('conversations/:id/messages')
  listMessages(@Param('id') id: string) {
    const data = this.chatsService.listMessages(id);
    return { data, total: data.length };
  }

  @Post('conversations/:id/messages')
  sendMessage(@Param('id') id: string, @Body() dto: CreateChatMessageDto) {
    return { data: this.chatsService.sendMessage(id, dto) };
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.OK)
  markAsRead(@Param('id') id: string, @Body() dto: MarkMessagesReadDto) {
    return { data: this.chatsService.markAsRead(id, dto) };
  }

  @Delete('conversations/:id/messages')
  @HttpCode(HttpStatus.OK)
  deleteHistory(
    @Param('id') id: string,
    @Headers('x-actor-role') actorRole = '',
  ) {
    return {
      data: this.chatsService.deleteHistory(id, actorRole.trim().toLowerCase()),
    };
  }
}
