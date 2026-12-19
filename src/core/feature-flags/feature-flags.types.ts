// src/core/feature-flags/feature-flags.types.ts

/** Lo que cada módulo declara para aparecer en el panel. */
export interface FeatureDefinition {
  /** Identificador único y estable (ej: "contact-saver"). Se usa en la API y en el store. */
  key: string;
  /** Nombre legible para el panel. */
  name: string;
  description: string;
  /** Estado inicial si nunca se ha tocado desde el panel. */
  defaultEnabled: boolean;
  /** Se invoca cuando el estado cambia desde el panel (útil para sincronizar, pausar timers, etc.). */
  onChange?: (enabled: boolean) => void | Promise<void>;
}

export interface FeatureState {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
}
