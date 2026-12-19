// src/modules/chat-inbox/chat-inbox.controller.ts
import {
  Controller,
  Get,
  MessageEvent,
  NotFoundException,
  Param,
  ParseIntPipe,
  Query,
  Sse,
} from '@nestjs/common';
import { interval, map, merge, Observable } from 'rxjs';
import { ChatInboxService } from './chat-inbox.service';

const entero = (v: string | undefined, def: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : def;
};

/** Bandeja de solo lectura: espejo de los chats de WhatsApp. Requiere sesión (guard global). */
@Controller('panel/chats')
export class ChatInboxController {
  constructor(private readonly inbox: ChatInboxService) {}

  @Get()
  listar(
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.inbox.listarChats(
      search,
      entero(limit, 40, 100) || 40,
      entero(offset, 0, 100000),
    );
  }

  /** ¿Cuáles de estos teléfonos (separados por coma) ya tienen chat? Antes de ':id'. */
  @Get('lookup')
  lookup(@Query('phones') phones?: string) {
    const lista = (phones ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 50);
    return this.inbox.buscarPorTelefonos(lista);
  }

  /** Resumen de WhatsApp de un teléfono (para el panel del cliente). null si no hay chat. */
  @Get('by-phone')
  async porTelefono(@Query('phone') phone?: string) {
    return (await this.inbox.resumenPorTelefono(phone ?? '')) ?? null;
  }

  /** Tiempo real (Server-Sent Events). Va antes de ':id' para que no lo capture. */
  @Sse('stream')
  stream(): Observable<MessageEvent> {
    const eventos = this.inbox.stream$.pipe(
      map((e): MessageEvent => ({ type: e.tipo, data: e })),
    );
    // Latido cada 25 s: mantiene viva la conexión detrás de proxies
    const latido = interval(25000).pipe(
      map((): MessageEvent => ({ type: 'ping', data: {} })),
    );
    return merge(eventos, latido);
  }

  @Get(':id/messages')
  async mensajes(
    @Param('id', ParseIntPipe) id: number,
    @Query('limit') limit?: string,
    @Query('before') before?: string,
  ) {
    const contacto = await this.inbox.datosContacto(id);
    if (!contacto) throw new NotFoundException('Chat no existe');
    const antes = entero(before, 0, Number.MAX_SAFE_INTEGER) || undefined;
    return {
      contacto,
      ...(await this.inbox.mensajes(id, entero(limit, 50, 200) || 50, antes)),
    };
  }
}
