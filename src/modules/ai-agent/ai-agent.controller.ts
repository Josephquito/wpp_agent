// src/modules/ai-agent/ai-agent.controller.ts
import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { AiAgentService, TurnoChat } from './ai-agent.service';

@Controller('panel/agent')
export class AiAgentController {
  constructor(private readonly agent: AiAgentService) {}

  /** Prueba el agente sin tocar WhatsApp ni la base: { "mensaje": "hola" } o { "turnos": [{role,content}…] } */
  @Post('simulate')
  async simulate(
    @Body()
    body: {
      mensaje?: string;
      turnos?: TurnoChat[];
      nombrePerfil?: string;
    },
  ) {
    const turnos: TurnoChat[] =
      body?.turnos ??
      (body?.mensaje ? [{ role: 'user', content: body.mensaje }] : []);
    if (turnos.length === 0 || turnos[turnos.length - 1].role !== 'user') {
      throw new BadRequestException(
        'Envía { "mensaje": "texto" } o "turnos" terminando en role "user"',
      );
    }
    // Devuelve los mensajes que se enviarían (uno por mensaje de WhatsApp), sin enviar nada
    const { mensajes } = await this.agent.simular(turnos, body?.nombrePerfil);
    return { mensajes };
  }
}
