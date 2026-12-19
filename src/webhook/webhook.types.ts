// src/webhook/webhook.types.ts
import type { OrigenMensaje } from '../database/generated/client';
import type { EstadoMensaje } from '../modules/chat-history/chat-history.service';

/** Mensaje de texto/adjunto, ya sea del cliente (field "messages") o nuestro desde la app (eco). */
export interface EventoMensaje {
  kind: 'mensaje';
  /** cliente = field "messages" | humano = field "smb_message_echoes" */
  origen: Extract<OrigenMensaje, 'cliente' | 'humano'>;
  wamid: string;
  /** Teléfono del cliente normalizado (en un eco es el `to`). */
  telefono: string;
  tipo: string;
  texto?: string;
  fecha: Date;
  nombrePerfilWhatsapp?: string;
  usuarioMeta?: string;
}

/** Cambio de estado de un mensaje saliente (field "messages" → statuses). */
export interface EventoEstado {
  kind: 'estado';
  wamid: string;
  /** recipient_id normalizado */
  telefono: string;
  estado: EstadoMensaje;
  fecha: Date;
  error?: { codigo?: number; detalle?: string };
}

/** Un mensaje del historial importado (coexistencia). */
export interface MensajeHistorial {
  wamid: string;
  /** humano = lo envió el negocio (desde la app) | cliente = lo envió el cliente */
  origen: 'cliente' | 'humano';
  tipo: string;
  texto?: string;
  fecha: Date;
  estado?: 'enviado' | 'entregado' | 'fallido';
}

/** Un trozo del historial de chats que Meta envía una sola vez al conectar la coexistencia. */
export interface EventoHistorial {
  kind: 'historial';
  fase?: number;
  trozo?: number;
  progreso?: number;
  /** Si el negocio rechazó compartir el historial */
  rechazado?: string;
  chats: {
    telefono: string;
    usuarioMeta?: string;
    mensajes: MensajeHistorial[];
  }[];
}

/** Field que no procesamos (history, smb_app_state_sync, etc.) o estado desconocido. */
export interface EventoIgnorado {
  kind: 'ignorado';
  motivo: string;
}

export type EventoWebhook =
  EventoMensaje | EventoEstado | EventoHistorial | EventoIgnorado;
