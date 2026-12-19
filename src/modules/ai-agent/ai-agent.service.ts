// src/modules/ai-agent/ai-agent.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { BusinessKnowledgeService } from '../business-knowledge/business-knowledge.service';
import { ChatHistoryService } from '../chat-history/chat-history.service';
import { WhatsappSenderService } from '../../integrations/whatsapp/whatsapp-sender.service';
import { AI_AGENT_FEATURE } from './ai-agent.feature';
import {
  construirPerfilCliente,
  construirPrompt,
  elegirVariante,
  variantesEscalado,
} from './prompt-builder';

export type TurnoChat = { role: 'user' | 'assistant'; content: string };

type Decision =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'pago'; banco: string | null }
  | { tipo: 'precios'; plataformas: string[] };

const TOOL_PRECIOS: Anthropic.Tool = {
  name: 'enviar_precios',
  description:
    'Envía al cliente la lista exacta de precios (todas las duraciones) de una o varias plataformas. Úsala cuando pregunte por una plataforma, su precio o sus planes sin pedir una cantidad de meses concreta. El sistema manda el mensaje; tú no escribes nada más.',
  input_schema: {
    type: 'object',
    properties: {
      plataformas: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Nombre de cada plataforma por la que preguntó, corrigiendo errores de escritura (ej. "netfli" → "netflix").',
      },
    },
    required: ['plataformas'],
  },
};

const TOOL_DATOS_PAGO: Anthropic.Tool = {
  name: 'enviar_datos_pago',
  description:
    'Envía al cliente los datos de pago (cuentas bancarias, cripto). Úsala cuando pida datos para pagar, un número de cuenta, o confirme que quiere pagar/comprar. El sistema manda los datos y el mensaje del comprobante; tú no escribes nada más.',
  input_schema: {
    type: 'object',
    properties: {
      banco: {
        type: 'string',
        description:
          'Banco, cooperativa o método que mencionó el cliente, tal como lo escribió (ej. "produbanco", "binance"). Omitir si no mencionó ninguno.',
      },
    },
  },
};

const num = (v: string | undefined, def: number) =>
  v && Number(v) > 0 ? Number(v) : def;

@Injectable()
export class AiAgentService implements OnModuleInit {
  private readonly logger = new Logger(AiAgentService.name);
  private client: Anthropic | null = null;
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly pendientes = new Map<string, string[]>();
  private readonly respuestas = new Map<string, number[]>();

  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly conocimiento: BusinessKnowledgeService,
    private readonly historial: ChatHistoryService,
    private readonly whatsapp: WhatsappSenderService,
  ) {}

  async onModuleInit() {
    await this.flags.register({
      key: AI_AGENT_FEATURE,
      name: 'Agente de IA',
      description:
        'Responde automáticamente a los clientes por WhatsApp usando Claude.',
      defaultEnabled: false, // seguro por defecto: se enciende desde el panel
    });
  }

  /** AI_ENVIAR_RESPUESTAS=false → solo muestra la respuesta en consola, no la manda por WhatsApp. */
  private get enviarRespuestas() {
    return process.env.AI_ENVIAR_RESPUESTAS !== 'false';
  }

  private getClient(): Anthropic {
    if (!process.env.ANTHROPIC_API_KEY)
      throw new Error('Falta ANTHROPIC_API_KEY en el .env');
    return (this.client ??= new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    }));
  }

  /**
   * Claude decide: o responde con texto, o pide enviar los datos de pago (herramienta).
   * Cuando pide los datos de pago se ignora cualquier texto que acompañe: no se agrega nada.
   */
  async decidir(
    turnos: TurnoChat[],
    nombrePerfil?: string | null,
  ): Promise<Decision> {
    const ctx = await this.conocimiento.obtenerContexto();
    const system = construirPrompt(ctx);
    // Modelo y largo máximo: lo configurado en el panel manda; el .env es el respaldo
    const model =
      ctx.config.modelo || process.env.AI_MODEL || 'claude-sonnet-5-5';
    const maxTokens = num(
      ctx.config.max_tokens,
      num(process.env.AI_MAX_TOKENS, 500),
    );
    const res = await this.getClient().messages.create({
      model,
      max_tokens: maxTokens,
      // cache_control: el bloque del negocio cambia poco → se reutiliza entre mensajes
      system: [
        { type: 'text', text: system, cache_control: { type: 'ephemeral' } },
        // Bloque por cliente: va aparte para no romper el caché del bloque del negocio
        { type: 'text', text: construirPerfilCliente(nombrePerfil) },
      ],
      tools: [TOOL_PRECIOS, TOOL_DATOS_PAGO],
      messages: turnos,
    });

    const uso = res.content.find(
      (b) =>
        b.type === 'tool_use' &&
        (b.name === TOOL_DATOS_PAGO.name || b.name === TOOL_PRECIOS.name),
    );
    if (uso && uso.type === 'tool_use') {
      if (uso.name === TOOL_PRECIOS.name) {
        const lista = (uso.input as { plataformas?: unknown } | null)
          ?.plataformas;
        const plataformas = Array.isArray(lista) ? lista.map(String) : [];
        return { tipo: 'precios', plataformas };
      }
      const banco = (uso.input as { banco?: string } | null)?.banco;
      return { tipo: 'pago', banco: banco?.trim() || null };
    }
    const texto = res.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { text: string }).text)
      .join('\n')
      .trim();
    return { tipo: 'texto', texto };
  }

  /**
   * Mensajes exactos para una decisión de pago: los datos tal cual y, solo si todavía no
   * se mandó, el mensaje del comprobante. Sin datos para ese banco → variante de "dame un momento".
   */
  private async mensajesDePago(
    banco: string | null,
    comprobanteYaEnviado: boolean,
  ): Promise<{ mensajes: string[]; origen: 'automatico' }> {
    const metodo = await this.conocimiento.elegirMetodoPago(banco);
    if (!metodo) {
      const ctx = await this.conocimiento.obtenerContexto();
      return {
        mensajes: [
          elegirVariante(
            variantesEscalado(ctx.config.mensaje_escalado),
            'Dame un momento consulto con el equipo',
          ),
        ],
        origen: 'automatico',
      };
    }
    const mensajes = [metodo.mensaje];
    if (!comprobanteYaEnviado)
      mensajes.push(await this.conocimiento.mensajeComprobante());
    return { mensajes, origen: 'automatico' };
  }

  /**
   * Convierte la decisión de Claude en los mensajes finales.
   * Precios y datos de pago salen del sistema (texto exacto), no de la IA.
   */
  private async resolverMensajes(
    d: Decision,
    comprobanteYaEnviado: () => Promise<boolean>,
  ): Promise<{ mensajes: string[]; origen: 'ia' | 'automatico' }> {
    if (d.tipo === 'pago') {
      return this.mensajesDePago(d.banco, await comprobanteYaEnviado());
    }
    if (d.tipo === 'precios') {
      const { mensajes, noEncontrados } =
        await this.conocimiento.mensajesDePrecios(d.plataformas);
      if (mensajes.length === 0 || noEncontrados.length > 0) {
        // Producto que no manejamos: frase de espera (una persona lo revisa)
        const ctx = await this.conocimiento.obtenerContexto();
        mensajes.push(
          elegirVariante(
            variantesEscalado(ctx.config.mensaje_escalado),
            'Dame un momento consulto con el equipo',
          ),
        );
      }
      return { mensajes, origen: 'automatico' };
    }
    return { mensajes: d.texto ? [d.texto] : [], origen: 'ia' };
  }

  /** Para el simulador: devuelve lo que se enviaría, sin enviar nada. */
  async simular(
    turnos: TurnoChat[],
    nombrePerfil?: string | null,
  ): Promise<{ mensajes: string[] }> {
    const d = await this.decidir(turnos, nombrePerfil);
    const { mensajes } = await this.resolverMensajes(d, async () => {
      const comprobante = await this.conocimiento.mensajeComprobante();
      return turnos.some(
        (t) => t.role === 'assistant' && t.content.trim() === comprobante,
      );
    });
    return { mensajes };
  }

  /**
   * Llamado por el webhook por cada mensaje de texto del cliente.
   * Agrupa mensajes seguidos (debounce) y responde una sola vez.
   */
  onMensajeCliente(telefono: string, texto: string) {
    if (!this.flags.isEnabled(AI_AGENT_FEATURE)) return;
    if (!texto) return;

    this.pendientes.set(telefono, [
      ...(this.pendientes.get(telefono) ?? []),
      texto,
    ]);
    clearTimeout(this.timers.get(telefono));
    this.timers.set(
      telefono,
      setTimeout(
        () => {
          this.timers.delete(telefono);
          void this.responder(telefono);
        },
        num(process.env.AI_DEBOUNCE_MS, 4000),
      ),
    );
  }

  private async responder(telefono: string) {
    const textos = this.pendientes.get(telefono) ?? [];
    this.pendientes.delete(telefono);
    try {
      if (!this.flags.isEnabled(AI_AGENT_FEATURE)) return;

      // Si tú (humano) respondiste hace poco, el agente se calla
      const minutos = num(process.env.AI_HUMAN_SILENCE_MINUTES, 120);
      if (await this.historial.hayHumanoReciente(telefono, minutos)) {
        this.logger.log(
          `🤫 ${telefono}: respondió un humano hace menos de ${minutos} min, la IA no contesta`,
        );
        return;
      }

      // Tope por contacto/hora (evita bucles y gasto descontrolado)
      const tope = num(process.env.AI_MAX_REPLIES_PER_HOUR, 20);
      const desde = Date.now() - 3600000;
      const recientes = (this.respuestas.get(telefono) ?? []).filter(
        (t) => t > desde,
      );
      if (recientes.length >= tope) {
        this.logger.warn(
          `🚦 ${telefono}: tope de ${tope} respuestas/hora alcanzado`,
        );
        return;
      }

      const turnos = await this.armarTurnos(telefono, textos);
      const nombrePerfil = await this.historial.nombrePerfil(telefono);
      const decision = await this.decidir(turnos, nombrePerfil);

      const { mensajes, origen } = await this.resolverMensajes(
        decision,
        async () => {
          const comprobante = await this.conocimiento.mensajeComprobante();
          return this.historial.haEnviadoReciente(
            telefono,
            comprobante,
            num(process.env.AI_COMPROBANTE_HORAS, 12),
          );
        },
      );
      if (mensajes.length === 0) return;

      if (!this.enviarRespuestas) {
        this.logger.log(
          `🧪 [SIN ENVIAR] ${origen.toUpperCase()} → ${telefono}: ${JSON.stringify(mensajes)}`,
        );
        return;
      }

      // Un mensaje de WhatsApp por cada texto, en orden
      for (const texto of mensajes) {
        const wamid = await this.whatsapp.sendText(telefono, texto);
        this.logger.log(
          origen === 'ia'
            ? `🤖 IA → ${telefono}: "${texto}"`
            : `🧾 AUTO → ${telefono}: "${texto.split('\n')[0]}…"`,
        );
        await this.historial.registrarSaliente({
          wamid,
          telefono,
          origen,
          texto,
          fecha: new Date(),
        });
      }
      this.respuestas.set(telefono, [...recientes, Date.now()]);
    } catch (err: any) {
      this.logger.error(`❌ El agente falló para ${telefono}: ${err.message}`);
    }
  }

  /** Historial reciente de la base → turnos alternados user/assistant que terminan en user. */
  private async armarTurnos(
    telefono: string,
    textosPendientes: string[],
  ): Promise<TurnoChat[]> {
    const filas = await this.historial.ultimosMensajes(
      telefono,
      num(process.env.AI_HISTORY_MESSAGES, 20),
    );
    const turnos: TurnoChat[] = [];
    for (const f of filas) {
      const role = f.origen === 'cliente' ? 'user' : 'assistant';
      const ultimo = turnos[turnos.length - 1];
      if (ultimo?.role === role) ultimo.content += `\n${f.texto}`;
      else turnos.push({ role, content: f.texto });
    }
    // Sin historial (chat-history apagado): usar lo que acaba de escribir
    if (turnos.length === 0 || turnos[turnos.length - 1].role !== 'user') {
      turnos.push({ role: 'user', content: textosPendientes.join('\n') });
    }
    while (turnos[0]?.role === 'assistant') turnos.shift(); // la API exige empezar con user
    return turnos;
  }
}
