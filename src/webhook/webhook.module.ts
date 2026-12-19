// src/webhook/webhook.module.ts
import { Module } from '@nestjs/common';
import { WebhookController } from './webhook.controller';
import { WebhookService } from './webhook.service';
import { ChatHistoryModule } from '../modules/chat-history/chat-history.module';
import { AiAgentModule } from '../modules/ai-agent/ai-agent.module';
import { IntranetModule } from '../integrations/intranet/intranet.module';

@Module({
  imports: [IntranetModule, ChatHistoryModule, AiAgentModule],
  controllers: [WebhookController],
  providers: [WebhookService],
})
export class WebhookModule {}
