// src/panel/panel.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
} from '@nestjs/common';
import { FeatureFlagsService } from '../core/feature-flags/feature-flags.service';

@Controller('panel/features')
export class PanelController {
  constructor(private readonly flags: FeatureFlagsService) {}

  @Get()
  list() {
    return this.flags.list();
  }

  @Get(':key')
  get(@Param('key') key: string) {
    return this.flags.get(key);
  }

  @Patch(':key')
  set(@Param('key') key: string, @Body() body: { enabled?: unknown }) {
    if (typeof body?.enabled !== 'boolean') {
      throw new BadRequestException('Body requerido: { "enabled": true|false }');
    }
    return this.flags.setEnabled(key, body.enabled);
  }
}
