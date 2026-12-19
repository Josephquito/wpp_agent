// src/modules/ai-agent/ai-agent.module.ts
import { Module } from '@nestjs/common';
import { AiAgentService } from './ai-agent.service';
import { AiAgentController } from './ai-agent.controller';
import { BusinessKnowledgeModule } from '../business-knowledge/business-knowledge.module';
import { ChatHistoryModule } from '../chat-history/chat-history.module';
import { WhatsappModule } from '../../integrations/whatsapp/whatsapp.module';

@Module({
  imports: [BusinessKnowledgeModule, ChatHistoryModule, WhatsappModule],
  controllers: [AiAgentController],
  providers: [AiAgentService],
  exports: [AiAgentService],
})
export class AiAgentModule {}
