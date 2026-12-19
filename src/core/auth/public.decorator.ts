// src/core/auth/public.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** Marca una ruta/controlador como pública (ej. el webhook de WhatsApp). Todo lo demás exige sesión. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
