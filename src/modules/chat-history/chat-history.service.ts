// src/modules/chat-history/chat-history.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { ChatEventsService } from './chat-events.service';
import { PrismaService } from '../../database/prisma.service';
import { normalizePhone } from '../../common/normalize-phone';
import { OrigenMensaje } from '../../database/generated/client';

export type EstadoMensaje = 'sent' | 'delivered' | 'failed';

@Injectable()
export class ChatHistoryService {
  private readonly logger = new Logger(ChatHistoryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: ChatEventsService,
  ) {}

  /** Busca/crea el contacto por teléfono (el nombre del cliente vive en la intranet). */
  private async contactoPorTelefono(
    telefono: string,
    extra: { nombrePerfilWhatsapp?: string; usuarioMeta?: string } = {},
  ) {
    const tel = normalizePhone(telefono);
    return this.prisma.contacto.upsert({
      where: { telefono: tel },
      create: { telefono: tel, ...extra },
      update: Object.fromEntries(Object.entries(extra).filter(([, v]) => v)),
    });
  }

  /** Mensaje entrante del cliente (field "messages"). Idempotente por wamid. */
  async registrarEntrante(p: {
    wamid: string;
    telefono: string;
    texto?: string;
    tipo?: string;
    fecha: Date;
    nombrePerfilWhatsapp?: string;
    usuarioMeta?: string;
  }) {
    const contacto = await this.contactoPorTelefono(p.telefono, {
      nombrePerfilWhatsapp: p.nombrePerfilWhatsapp,
      usuarioMeta: p.usuarioMeta,
    });
    await this.prisma.mensaje.upsert({
      where: { wamid: p.wamid },
      create: {
        wamid: p.wamid,
        contactoId: contacto.id,
        origen: 'cliente',
        texto: p.texto,
        tipo: p.tipo ?? 'text',
        fechaEn: p.fecha,
      },
      update: {},
    });
    await this.prisma.contacto.update({
      where: { id: contacto.id },
      data: {
        primerMensajeEn: contacto.primerMensajeEn ?? p.fecha,
        ultimoMensajeClienteEn: p.fecha,
      },
    });
    this.eventos.emitir({
      tipo: 'mensaje',
      contactoId: contacto.id,
      wamid: p.wamid,
    });
  }

  /**
   * Mensaje saliente: humano (eco `smb_message_echoes`, el cliente es `to`)
   * o ia/automatico (lo registra nuestro código al enviar por API).
   * Si un estado llegó antes, completa la fila huérfana en vez de duplicarla.
   */
  async registrarSaliente(p: {
    wamid: string;
    telefono: string;
    origen: Exclude<OrigenMensaje, 'cliente'>;
    texto?: string;
    tipo?: string;
    fecha: Date;
  }) {
    const contacto = await this.contactoPorTelefono(p.telefono);
    const datos = {
      origen: p.origen,
      texto: p.texto,
      tipo: p.tipo ?? 'text',
      fechaEn: p.fecha,
    };
    await this.prisma.mensaje.upsert({
      where: { wamid: p.wamid },
      create: { wamid: p.wamid, contactoId: contacto.id, ...datos },
      update: datos,
    });
    this.eventos.emitir({
      tipo: 'mensaje',
      contactoId: contacto.id,
      wamid: p.wamid,
    });
  }

  /**
   * Importa un trozo del historial de la coexistencia. Idempotente (wamid único):
   * lo que ya existe se respeta. No emite eventos en vivo ni dispara la IA.
   * Devuelve cuántos mensajes nuevos se insertaron.
   */
  async importarHistorial(
    chats: {
      telefono: string;
      usuarioMeta?: string;
      mensajes: {
        wamid: string;
        origen: 'cliente' | 'humano';
        tipo: string;
        texto?: string;
        fecha: Date;
        estado?: 'enviado' | 'entregado' | 'fallido';
      }[];
    }[],
  ): Promise<number> {
    let nuevos = 0;
    for (const c of chats) {
      if (!c.mensajes.length) continue;
      const contacto = await this.contactoPorTelefono(c.telefono, {
        usuarioMeta: c.usuarioMeta,
      });
      const r = await this.prisma.mensaje.createMany({
        data: c.mensajes.map((m) => ({
          wamid: m.wamid,
          contactoId: contacto.id,
          origen: m.origen,
          texto: m.texto,
          tipo: m.tipo,
          fechaEn: m.fecha,
          enviadoEn: m.estado === 'enviado' ? m.fecha : undefined,
          entregadoEn: m.estado === 'entregado' ? m.fecha : undefined,
          fallidoEn: m.estado === 'fallido' ? m.fecha : undefined,
        })),
        skipDuplicates: true,
      });
      nuevos += r.count;

      const fechas = c.mensajes.map((m) => m.fecha.getTime());
      const delCliente = c.mensajes
        .filter((m) => m.origen === 'cliente')
        .map((m) => m.fecha.getTime());
      const primero = new Date(Math.min(...fechas));
      const ultimoCliente = delCliente.length
        ? new Date(Math.max(...delCliente))
        : undefined;
      await this.prisma.contacto.update({
        where: { id: contacto.id },
        data: {
          primerMensajeEn:
            !contacto.primerMensajeEn || primero < contacto.primerMensajeEn
              ? primero
              : undefined,
          ultimoMensajeClienteEn:
            ultimoCliente &&
            (!contacto.ultimoMensajeClienteEn ||
              ultimoCliente > contacto.ultimoMensajeClienteEn)
              ? ultimoCliente
              : undefined,
        },
      });
    }
    return nuevos;
  }

  /**
   * Evento de `statuses`. Tolera: fuera de orden (cada estado tiene su columna)
   * y llegar antes que el mensaje (crea fila huérfana
   * con origen null que registrarSaliente completa luego).
   */
  async aplicarEstado(p: {
    wamid: string;
    telefono: string; // recipient_id
    estado: EstadoMensaje;
    fecha: Date;
    error?: { codigo?: number; detalle?: string };
  }) {
    const contacto = await this.contactoPorTelefono(p.telefono);
    const previo = await this.prisma.mensaje.findUnique({
      where: { wamid: p.wamid },
    });

    const campos: Record<string, Date | number | string | undefined> = {};
    switch (p.estado) {
      case 'sent':
        campos.enviadoEn = p.fecha;
        break;
      case 'delivered':
        campos.entregadoEn = p.fecha;
        break;
      case 'failed':
        campos.fallidoEn = p.fecha;
        campos.errorCodigo = p.error?.codigo;
        campos.errorDetalle = p.error?.detalle;
        break;
    }

    await this.prisma.mensaje.upsert({
      where: { wamid: p.wamid },
      create: { wamid: p.wamid, contactoId: contacto.id, ...campos },
      update: campos,
    });
    this.eventos.emitir({
      tipo: 'estado',
      contactoId: contacto.id,
      wamid: p.wamid,
    });

    // Señales de actividad del contacto (solo avanzan, nunca retroceden)
    const dc: Record<string, unknown> = {};
    if (p.estado === 'delivered') {
      if (!contacto.ultimoEntregadoEn || p.fecha > contacto.ultimoEntregadoEn)
        dc.ultimoEntregadoEn = p.fecha;
      dc.fallosConsecutivos = 0;
    }
    if (p.estado === 'failed' && !previo?.fallidoEn)
      dc.fallosConsecutivos = { increment: 1 };

    if (Object.keys(dc).length)
      await this.prisma.contacto.update({
        where: { id: contacto.id },
        data: dc,
      });
  }

  /** Últimos N mensajes con texto del contacto, en orden cronológico (para dar contexto a la IA). */
  async ultimosMensajes(telefono: string, n: number) {
    const filas = await this.prisma.mensaje.findMany({
      where: {
        contacto: { telefono: normalizePhone(telefono) },
        texto: { not: null },
        origen: { not: null },
      },
      orderBy: [{ fechaEn: 'desc' }, { id: 'desc' }],
      take: n,
      select: { origen: true, texto: true },
    });
    return filas.reverse().map((f) => ({
      origen: f.origen as OrigenMensaje,
      texto: f.texto as string,
    }));
  }

  /** ¿Escribiste tú (humano, desde la app) a este contacto hace menos de `minutos`? */
  async hayHumanoReciente(telefono: string, minutos: number): Promise<boolean> {
    const desde = new Date(Date.now() - minutos * 60000);
    const n = await this.prisma.mensaje.count({
      where: {
        contacto: { telefono: normalizePhone(telefono) },
        origen: 'humano',
        fechaEn: { gte: desde },
      },
    });
    return n > 0;
  }

  /** ¿Ya se envió automáticamente este texto exacto a este contacto en las últimas `horas`? */
  async haEnviadoReciente(
    telefono: string,
    texto: string,
    horas: number,
  ): Promise<boolean> {
    const desde = new Date(Date.now() - horas * 3600000);
    const n = await this.prisma.mensaje.count({
      where: {
        contacto: { telefono: normalizePhone(telefono) },
        origen: 'automatico',
        texto,
        fechaEn: { gte: desde },
      },
    });
    return n > 0;
  }

  /** Nombre con el que el cliente aparece en su WhatsApp (no el nombre del sistema). */
  async nombrePerfil(telefono: string): Promise<string | null> {
    const c = await this.prisma.contacto.findUnique({
      where: { telefono: normalizePhone(telefono) },
      select: { nombrePerfilWhatsapp: true },
    });
    return c?.nombrePerfilWhatsapp ?? null;
  }
}
