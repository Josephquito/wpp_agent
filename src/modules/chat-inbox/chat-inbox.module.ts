// src/modules/chat-inbox/chat-inbox.module.ts
import { Module } from '@nestjs/common';
import { ChatInboxController } from './chat-inbox.controller';
import { ChatInboxService } from './chat-inbox.service';
import { ChatHistoryModule } from '../chat-history/chat-history.module';

@Module({
  imports: [ChatHistoryModule],
  controllers: [ChatInboxController],
  providers: [ChatInboxService],
})
export class ChatInboxModule {}
