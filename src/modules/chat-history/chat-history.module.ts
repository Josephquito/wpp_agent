// src/modules/chat-history/chat-history.module.ts
import { Module } from '@nestjs/common';
import { ChatHistoryService } from './chat-history.service';
import { ChatEventsService } from './chat-events.service';

@Module({
  providers: [ChatHistoryService, ChatEventsService],
  exports: [ChatHistoryService, ChatEventsService],
})
export class ChatHistoryModule {}
