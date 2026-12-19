// src/integrations/intranet/intranet.module.ts
import { Module } from '@nestjs/common';
import { IntranetService } from './intranet.service';

@Module({ providers: [IntranetService], exports: [IntranetService] })
export class IntranetModule {}
