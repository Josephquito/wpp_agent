import { Public } from '../core/auth/public.decorator';
// src/webhook/webhook.controller.ts
import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Res,
  Req,
  Headers,
  HttpStatus,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import type { Request, Response } from 'express';
import { WebhookService } from './webhook.service';

@Public()
@Controller('webhook')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly webhookService: WebhookService) {}

  /**
   * Firma `X-Hub-Signature-256` de Meta (HMAC-SHA256 del cuerpo crudo con el App Secret).
   * Sin esto cualquiera podría POSTear mensajes falsos y crear clientes en la intranet.
   * Si WHATSAPP_APP_SECRET no está definido no se exige (se avisa en el log).
   */
  private verificarFirma(req: RawBodyRequest<Request>, firma?: string) {
    const secreto = process.env.WHATSAPP_APP_SECRET;
    if (!secreto) {
      this.logger.warn(
        '⚠️ WHATSAPP_APP_SECRET no definido: el webhook NO verifica la firma de Meta',
      );
      return;
    }
    const esperado =
      'sha256=' +
      createHmac('sha256', secreto)
        .update(req.rawBody ?? Buffer.alloc(0))
        .digest('hex');
    const a = Buffer.from(firma ?? '');
    const b = Buffer.from(esperado);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      this.logger.warn('🚫 Webhook rechazado: firma inválida');
      throw new ForbiddenException('Firma inválida');
    }
  }

  // ── Verificación inicial del webhook (Meta la llama UNA vez al configurarlo) ──
  @Get()
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;

    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('✅ Webhook verificado por Meta');
      return res.status(HttpStatus.OK).send(challenge);
    }

    console.log('❌ Verificación de webhook fallida — token no coincide');
    return res.status(HttpStatus.FORBIDDEN).send('Forbidden');
  }

  // ── Recepción de mensajes/eventos de WhatsApp ──
  @Post()
  async receiveMessage(
    @Body() body: any,
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') firma?: string,
  ): Promise<{ status: string }> {
    this.verificarFirma(req, firma);
    return this.webhookService.handleIncomingMessage(body);
  }
}
