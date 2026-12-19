// src/core/feature-flags/feature-flags.service.ts
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { FeatureDefinition, FeatureState } from './feature-flags.types';
import { FeatureFlagsStore } from './feature-flags.store';

@Injectable()
export class FeatureFlagsService {
  private readonly logger = new Logger(FeatureFlagsService.name);
  private readonly definitions = new Map<string, FeatureDefinition>();
  private overrides: Record<string, boolean> | null = null;

  constructor(private readonly store: FeatureFlagsStore) {}

  /** Cada módulo llama esto en su onModuleInit para aparecer en el panel. */
  async register(def: FeatureDefinition): Promise<void> {
    await this.ensureLoaded();
    this.definitions.set(def.key, def);
  }

  /** Consulta rápida y síncrona (los overrides ya están en memoria tras register). */
  isEnabled(key: string): boolean {
    const def = this.definitions.get(key);
    if (!def) return false; // fail-closed: feature desconocida = apagada
    return this.overrides?.[key] ?? def.defaultEnabled;
  }

  list(): FeatureState[] {
    return [...this.definitions.keys()].map((k) => this.get(k));
  }

  get(key: string): FeatureState {
    const def = this.definitions.get(key);
    if (!def) throw new NotFoundException(`Feature "${key}" no existe`);
    return {
      key,
      name: def.name,
      description: def.description,
      enabled: this.isEnabled(key),
    };
  }

  async setEnabled(key: string, enabled: boolean): Promise<FeatureState> {
    const def = this.definitions.get(key);
    if (!def) throw new NotFoundException(`Feature "${key}" no existe`);

    const changed = this.isEnabled(key) !== enabled;
    this.overrides = { ...this.overrides, [key]: enabled };
    await this.store.save(this.overrides);
    this.logger.log(`Feature "${key}" ${enabled ? 'ACTIVADA' : 'DESACTIVADA'}`);

    if (changed && def.onChange) {
      try {
        await def.onChange(enabled);
      } catch (err: any) {
        this.logger.error(`onChange de "${key}" falló: ${err.message}`);
      }
    }
    return this.get(key);
  }

  private async ensureLoaded() {
    this.overrides ??= await this.store.load();
  }
}
