// src/app.module.ts
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { WebhookModule } from './webhook/webhook.module';
import { FeatureFlagsModule } from './core/feature-flags/feature-flags.module';
import { DatabaseModule } from './database/database.module';
import { ChatHistoryModule } from './modules/chat-history/chat-history.module';
import { BusinessKnowledgeModule } from './modules/business-knowledge/business-knowledge.module';
import { AuthModule } from './core/auth/auth.module';
import { ChatInboxModule } from './modules/chat-inbox/chat-inbox.module';
import { PanelModule } from './panel/panel.module';

@Module({
  imports: [
    AuthModule,
    DatabaseModule,
    BusinessKnowledgeModule,
    ChatHistoryModule,
    ChatInboxModule,
    FeatureFlagsModule,
    PanelModule,
    WebhookModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
