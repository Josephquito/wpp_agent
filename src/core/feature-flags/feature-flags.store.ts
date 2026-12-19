// src/core/feature-flags/feature-flags.store.ts
import { Injectable, Logger } from '@nestjs/common';
import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Persistencia de los overrides del panel (key -> enabled) en un JSON.
 * Ruta configurable con FEATURE_FLAGS_FILE (por defecto ./data/feature-flags.json).
 * Para producción con disco efímero, apunta la variable a un volumen persistente
 * o reemplaza este store por uno en Redis (misma interfaz: load/save).
 */
@Injectable()
export class FeatureFlagsStore {
  private readonly logger = new Logger(FeatureFlagsStore.name);

  private get file(): string {
    return path.resolve(
      process.env.FEATURE_FLAGS_FILE ?? './data/feature-flags.json',
    );
  }

  async load(): Promise<Record<string, boolean>> {
    try {
      return JSON.parse(await fs.readFile(this.file, 'utf8'));
    } catch (err: any) {
      if (err.code !== 'ENOENT') {
        this.logger.error(`No se pudo leer ${this.file}: ${err.message}`);
      }
      return {};
    }
  }

  async save(data: Record<string, boolean>): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    await fs.writeFile(this.file, JSON.stringify(data, null, 2));
  }
}
