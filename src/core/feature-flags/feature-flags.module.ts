// src/core/feature-flags/feature-flags.module.ts
import { Global, Module } from '@nestjs/common';
import { FeatureFlagsService } from './feature-flags.service';
import { FeatureFlagsStore } from './feature-flags.store';

/** Global: cualquier módulo puede inyectar FeatureFlagsService sin importarlo. */
@Global()
@Module({
  providers: [FeatureFlagsService, FeatureFlagsStore],
  exports: [FeatureFlagsService],
})
export class FeatureFlagsModule {}
