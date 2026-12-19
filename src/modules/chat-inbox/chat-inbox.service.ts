// src/modules/chat-inbox/chat-inbox.service.ts
import { Injectable } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { PrismaService } from '../../database/prisma.service';
import { ChatEventsService } from '../chat-history/chat-events.service';

export interface ChatResumen {
  id: number;
  nombre: string;
  nombrePerfil: string | null;
  telefono: string;
  ultimo: {
    texto: string | null;
    tipo: string;
    origen: string;
    fecha: Date;
  };
}

export interface MensajeChat {
  id: number;
  wamid: string;
  origen: string;
  texto: string | null;
  tipo: string;
  fecha: Date;
  enviadoEn: Date | null;
  entregadoEn: Date | null;
  fallidoEn: Date | null;
  errorDetalle: string | null;
}

export type EventoStream =
  | { tipo: 'mensaje'; chat: ChatResumen; mensaje: MensajeChat }
  | { tipo: 'estado'; contactoId: number; mensaje: MensajeChat };

const SELECT_MENSAJE = {
  id: true,
  wamid: true,
  origen: true,
  texto: true,
  tipo: true,
  fechaEn: true,
  creadoEn: true,
  enviadoEn: true,
  entregadoEn: true,
  fallidoEn: true,
  errorDetalle: true,
} as const;

type FilaMensaje = {
  id: number;
  wamid: string;
  origen: string | null;
  texto: string | null;
  tipo: string;
  fechaEn: Date | null;
  creadoEn: Date;
  enviadoEn: Date | null;
  entregadoEn: Date | null;
  fallidoEn: Date | null;
  errorDetalle: string | null;
};

const aMensaje = (m: FilaMensaje): MensajeChat => ({
  id: m.id,
  wamid: m.wamid,
  origen: m.origen ?? 'automatico',
  texto: m.texto,
  tipo: m.tipo,
  fecha: m.fechaEn ?? m.creadoEn,
  enviadoEn: m.enviadoEn,
  entregadoEn: m.entregadoEn,
  fallidoEn: m.fallidoEn,
  errorDetalle: m.errorDetalle,
});

@Injectable()
export class ChatInboxService {
  private readonly stream = new Subject<EventoStream>();
  readonly stream$: Observable<EventoStream> = this.stream.asObservable();

  constructor(
    private readonly prisma: PrismaService,
    eventos: ChatEventsService,
  ) {
    // Enriquecer una sola vez cada aviso y repartirlo a todos los clientes conectados
    eventos.eventos$.subscribe((e) => void this.publicar(e));
  }

  private async publicar(e: {
    tipo: 'mensaje' | 'estado';
    contactoId: number;
    wamid: string;
  }) {
    try {
      const fila = await this.prisma.mensaje.findUnique({
        where: { wamid: e.wamid },
        select: SELECT_MENSAJE,
      });
      // Estado huérfano (llegó antes que su mensaje): nada que mostrar todavía
      if (!fila || !fila.origen) return;
      const mensaje = aMensaje(fila);
      if (e.tipo === 'estado') {
        this.stream.next({ tipo: 'estado', contactoId: e.contactoId, mensaje });
        return;
      }
      const chat = await this.resumen(e.contactoId, mensaje);
      if (chat) this.stream.next({ tipo: 'mensaje', chat, mensaje });
    } catch {
      /* el tiempo real nunca debe romper el guardado */
    }
  }

  private async resumen(
    contactoId: number,
    ultimo: MensajeChat,
  ): Promise<ChatResumen | null> {
    const c = await this.prisma.contacto.findUnique({
      where: { id: contactoId },
      select: {
        id: true,
        nombrePerfilWhatsapp: true,
        telefono: true,
      },
    });
    if (!c) return null;
    return {
      id: c.id,
      nombre: c.nombrePerfilWhatsapp ?? c.telefono,
      nombrePerfil: c.nombrePerfilWhatsapp,
      telefono: c.telefono,
      ultimo: {
        texto: ultimo.texto,
        tipo: ultimo.tipo,
        origen: ultimo.origen,
        fecha: ultimo.fecha,
      },
    };
  }

  /** Lista de chats (contactos con mensajes), el más reciente primero, con buscador. */
  async listarChats(
    busqueda: string | undefined,
    limite: number,
    offset: number,
  ): Promise<ChatResumen[]> {
    const q = busqueda?.trim();
    const patron = q ? `%${q.replace(/[%_\\]/g, (c) => '\\' + c)}%` : null;
    const filas = await this.prisma.$queryRaw<
      {
        id: number;
        nombre_perfil_whatsapp: string | null;
        telefono: string;
        texto: string | null;
        tipo: string;
        origen: string;
        fecha: Date;
      }[]
    >`
      SELECT c.id, c.nombre_perfil_whatsapp, c.telefono,
             m.texto, m.tipo, m.origen::text AS origen, m.fecha
      FROM contactos c
      JOIN LATERAL (
        SELECT texto, tipo, origen, COALESCE(fecha_en, creado_en) AS fecha
        FROM mensajes
        WHERE contacto_id = c.id AND origen IS NOT NULL
        ORDER BY COALESCE(fecha_en, creado_en) DESC, id DESC
        LIMIT 1
      ) m ON true
      WHERE ${patron}::text IS NULL
         OR c.telefono ILIKE ${patron}
         OR c.nombre_perfil_whatsapp ILIKE ${patron}
         OR EXISTS (SELECT 1 FROM mensajes mm WHERE mm.contacto_id = c.id AND mm.texto ILIKE ${patron})
      ORDER BY m.fecha DESC
      LIMIT ${limite} OFFSET ${offset}`;
    return filas.map((f) => ({
      id: f.id,
      nombre: f.nombre_perfil_whatsapp ?? f.telefono,
      nombrePerfil: f.nombre_perfil_whatsapp,
      telefono: f.telefono,
      ultimo: {
        texto: f.texto,
        tipo: f.tipo,
        origen: f.origen,
        fecha: f.fecha,
      },
    }));
  }

  /**
   * Dado un listado de teléfonos (formato libre, ej. "0999130721"), devuelve a cuáles
   * ya les corresponde un chat. Compara por los últimos 9 dígitos.
   * Resultado: { [telefonoOriginal]: { id, ultimoFecha } | null }
   */
  async buscarPorTelefonos(telefonos: string[]) {
    const clave = (t: string) => t.replace(/\D/g, '').slice(-9);
    const unicos = [...new Set(telefonos)].filter((t) => clave(t).length >= 7);
    const claves = [...new Set(unicos.map(clave))];
    const filas = claves.length
      ? await this.prisma.$queryRaw<
          { id: number; clave: string; fecha: Date | null }[]
        >`
          SELECT c.id, RIGHT(REGEXP_REPLACE(c.telefono, '\\D', '', 'g'), 9) AS clave,
                 (SELECT MAX(COALESCE(m.fecha_en, m.creado_en)) FROM mensajes m
                  WHERE m.contacto_id = c.id AND m.origen IS NOT NULL) AS fecha
          FROM contactos c
          WHERE RIGHT(REGEXP_REPLACE(c.telefono, '\\D', '', 'g'), 9) = ANY(${claves})`
      : [];
    const porClave = new Map<string, { id: number; ultimoFecha: Date }>();
    for (const f of filas)
      if (f.fecha) porClave.set(f.clave, { id: f.id, ultimoFecha: f.fecha });
    return Object.fromEntries(
      unicos.map((t) => [t, porClave.get(clave(t)) ?? null]),
    );
  }

  /**
   * Resumen de WhatsApp de un teléfono para el panel del cliente: cuándo llegó,
   * cuándo escribió por última vez, cuántos mensajes y qué tan rápido se le respondió.
   * Compara por los últimos 9 dígitos. Devuelve null si no hay chat.
   */
  async resumenPorTelefono(telefono: string) {
    const clave = telefono.replace(/\D/g, '').slice(-9);
    if (clave.length < 7) return null;
    const filas = await this.prisma.$queryRaw<
      {
        id: number;
        nombre_perfil_whatsapp: string | null;
        telefono: string;
        creado_en: Date;
        primero: Date | null;
        ultimo_cliente: Date | null;
        ultimo: Date | null;
        n_cliente: bigint;
        n_humano: bigint;
        n_automatico: bigint;
        primer_texto: string | null;
        primera_respuesta: Date | null;
      }[]
    >`
      SELECT c.id, c.nombre_perfil_whatsapp, c.telefono, c.creado_en,
             MIN(COALESCE(m.fecha_en, m.creado_en)) AS primero,
             MAX(COALESCE(m.fecha_en, m.creado_en)) FILTER (WHERE m.origen = 'cliente') AS ultimo_cliente,
             MAX(COALESCE(m.fecha_en, m.creado_en)) AS ultimo,
             COUNT(*) FILTER (WHERE m.origen = 'cliente') AS n_cliente,
             COUNT(*) FILTER (WHERE m.origen = 'humano') AS n_humano,
             COUNT(*) FILTER (WHERE m.origen NOT IN ('cliente', 'humano')) AS n_automatico,
             (SELECT LEFT(m2.texto, 200) FROM mensajes m2
               WHERE m2.contacto_id = c.id AND m2.origen = 'cliente' AND m2.texto IS NOT NULL
               ORDER BY COALESCE(m2.fecha_en, m2.creado_en) ASC LIMIT 1) AS primer_texto,
             (SELECT MIN(COALESCE(m3.fecha_en, m3.creado_en)) FROM mensajes m3
               WHERE m3.contacto_id = c.id AND m3.origen <> 'cliente'
                 AND COALESCE(m3.fecha_en, m3.creado_en) >=
                     (SELECT MIN(COALESCE(m4.fecha_en, m4.creado_en)) FROM mensajes m4
                       WHERE m4.contacto_id = c.id AND m4.origen = 'cliente')) AS primera_respuesta
      FROM contactos c
      JOIN mensajes m ON m.contacto_id = c.id AND m.origen IS NOT NULL
      WHERE RIGHT(REGEXP_REPLACE(c.telefono, '\\D', '', 'g'), 9) = ${clave}
      GROUP BY c.id
      ORDER BY MAX(COALESCE(m.fecha_en, m.creado_en)) DESC
      LIMIT 1`;
    const f = filas[0];
    if (!f) return null;
    const primerCliente = await this.prisma.mensaje.findFirst({
      where: { contactoId: f.id, origen: 'cliente' },
      orderBy: [{ fechaEn: 'asc' }, { id: 'asc' }],
      select: { fechaEn: true, creadoEn: true },
    });
    const llegoEn =
      primerCliente?.fechaEn ?? primerCliente?.creadoEn ?? f.primero;
    const minutos =
      llegoEn && f.primera_respuesta
        ? Math.max(0, Math.round((+f.primera_respuesta - +llegoEn) / 60000))
        : null;
    return {
      chatId: f.id,
      nombre: f.nombre_perfil_whatsapp ?? f.telefono,
      nombrePerfil: f.nombre_perfil_whatsapp,
      telefono: f.telefono,
      /** Primer mensaje que nos escribió (cuándo llegó) */
      llegoEn,
      primerMensajeTexto: f.primer_texto,
      ultimoMensajeClienteEn: f.ultimo_cliente,
      ultimoMensajeEn: f.ultimo,
      mensajes: {
        cliente: Number(f.n_cliente),
        humano: Number(f.n_humano),
        automatico: Number(f.n_automatico),
        total:
          Number(f.n_cliente) + Number(f.n_humano) + Number(f.n_automatico),
      },
      /** Minutos entre su primer mensaje y la primera respuesta nuestra (null si aún no se le respondió) */
      primeraRespuestaMin: minutos,
    };
  }

  async datosContacto(id: number) {
    const c = await this.prisma.contacto.findUnique({
      where: { id },
      select: {
        id: true,
        nombrePerfilWhatsapp: true,
        telefono: true,
      },
    });
    if (!c) return null;
    return {
      id: c.id,
      nombre: c.nombrePerfilWhatsapp ?? c.telefono,
      nombrePerfil: c.nombrePerfilWhatsapp,
      telefono: c.telefono,
    };
  }

  /** Mensajes de un chat en orden cronológico. `antes` = id para paginar hacia atrás. */
  async mensajes(
    contactoId: number,
    limite: number,
    antes?: number,
  ): Promise<{ mensajes: MensajeChat[]; hayMas: boolean }> {
    const filas = await this.prisma.mensaje.findMany({
      where: {
        contactoId,
        origen: { not: null },
        ...(antes ? { id: { lt: antes } } : {}),
      },
      orderBy: [{ fechaEn: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
      take: limite + 1,
      select: SELECT_MENSAJE,
    });
    const hayMas = filas.length > limite;
    const pagina = filas.slice(0, limite).reverse().map(aMensaje);
    return { mensajes: pagina, hayMas };
  }
}
