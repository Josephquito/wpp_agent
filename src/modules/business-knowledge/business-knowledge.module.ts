// src/modules/business-knowledge/business-knowledge.module.ts
import { Module } from '@nestjs/common';
import { BusinessKnowledgeService } from './business-knowledge.service';
import { BusinessKnowledgeController } from './business-knowledge.controller';

@Module({
  controllers: [BusinessKnowledgeController],
  providers: [BusinessKnowledgeService],
  exports: [BusinessKnowledgeService],
})
export class BusinessKnowledgeModule {}
