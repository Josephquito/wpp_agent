// src/modules/business-knowledge/business-knowledge.service.ts
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import Fuse from 'fuse.js';
import { PrismaService } from '../../database/prisma.service';
import {
  CategoriaConocimiento,
  TipoRegla,
} from '../../database/generated/client';

const CACHE_MS = 30_000;

export interface ContextoNegocio {
  config: Record<string, string>;
  reglas: { tipo: TipoRegla; descripcion: string }[];
  conocimiento: {
    categoria: CategoriaConocimiento;
    titulo: string;
    contenido: string;
  }[];
  productos: {
    nombre: string;
    descripcion: string | null;
    moneda: string;
    usaReglasGenerales: boolean;
    reglasParticulares: string | null;
    precios: { meses: number; precio: string }[];
  }[];
}

/** Copia solo las claves permitidas y falla si falta alguna requerida (al crear). */
function datos<T extends string>(
  body: any,
  permitidas: readonly T[],
  requeridas: readonly T[] = [],
): Record<T, any> {
  const out: Record<string, any> = {};
  for (const k of permitidas) if (body?.[k] !== undefined) out[k] = body[k];
  for (const k of requeridas)
    if (out[k] === undefined || out[k] === '')
      throw new BadRequestException(`Falta el campo "${k}"`);
  return out;
}

function enumValido<T extends string>(
  valor: any,
  valores: readonly T[],
  campo: string,
) {
  if (valor !== undefined && !valores.includes(valor))
    throw new BadRequestException(
      `"${campo}" debe ser uno de: ${valores.join(', ')}`,
    );
}

@Injectable()
export class BusinessKnowledgeService {
  private cache: { at: number; ctx: ContextoNegocio } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  private invalidar() {
    this.cache = null;
  }

  private async existe<T>(p: Promise<T | null>, que: string): Promise<T> {
    const r = await p;
    if (!r) throw new NotFoundException(`${que} no existe`);
    return r;
  }

  // ── Contexto para el prompt del agente (solo activos, con cache corto) ──
  async obtenerContexto(): Promise<ContextoNegocio> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS)
      return this.cache.ctx;

    const [config, reglas, conocimiento, productos] = await Promise.all([
      this.prisma.configAgente.findMany(),
      this.prisma.reglaAgente.findMany({
        where: { activo: true },
        orderBy: { id: 'asc' },
      }),
      this.prisma.conocimiento.findMany({
        where: { activo: true },
        orderBy: [{ categoria: 'asc' }, { orden: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.producto.findMany({
        where: { activo: true },
        orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
        include: { precios: { orderBy: { meses: 'asc' } } },
      }),
    ]);

    const ctx: ContextoNegocio = {
      config: Object.fromEntries(config.map((c) => [c.clave, c.valor])),
      reglas: reglas.map((r) => ({ tipo: r.tipo, descripcion: r.descripcion })),
      conocimiento: conocimiento.map((c) => ({
        categoria: c.categoria,
        titulo: c.titulo,
        contenido: c.contenido,
      })),
      productos: productos.map((p) => ({
        nombre: p.nombre,
        descripcion: p.descripcion,
        moneda: p.moneda,
        usaReglasGenerales: p.usaReglasGenerales,
        reglasParticulares: p.reglasParticulares,
        precios: p.precios.map((x) => ({
          meses: x.meses,
          precio: x.precio.toFixed(2),
        })),
      })),
    };
    this.cache = { at: Date.now(), ctx };
    return ctx;
  }

  // ── Conocimiento ──
  listarConocimiento() {
    return this.prisma.conocimiento.findMany({
      orderBy: [{ categoria: 'asc' }, { orden: 'asc' }, { id: 'asc' }],
    });
  }
  async crearConocimiento(body: any) {
    const d = datos(
      body,
      ['categoria', 'titulo', 'contenido', 'activo', 'orden'] as const,
      ['titulo', 'contenido'] as const,
    );
    enumValido(d.categoria, Object.values(CategoriaConocimiento), 'categoria');
    const r = await this.prisma.conocimiento.create({ data: d });
    this.invalidar();
    return r;
  }
  async editarConocimiento(id: number, body: any) {
    const d = datos(body, [
      'categoria',
      'titulo',
      'contenido',
      'activo',
      'orden',
    ] as const);
    enumValido(d.categoria, Object.values(CategoriaConocimiento), 'categoria');
    await this.existe(
      this.prisma.conocimiento.findUnique({ where: { id } }),
      'Conocimiento',
    );
    const r = await this.prisma.conocimiento.update({ where: { id }, data: d });
    this.invalidar();
    return r;
  }
  async borrarConocimiento(id: number) {
    await this.existe(
      this.prisma.conocimiento.findUnique({ where: { id } }),
      'Conocimiento',
    );
    await this.prisma.conocimiento.delete({ where: { id } });
    this.invalidar();
    return { deleted: true };
  }

  // ── Catálogo: productos con precios por duración ("chips") ──
  listarProductos() {
    return this.prisma.producto.findMany({
      orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
      include: { precios: { orderBy: { meses: 'desc' } } },
    });
  }

  private datosProducto(body: any, creando: boolean) {
    const d = datos(
      body,
      [
        'nombre',
        'palabrasClave',
        'descripcion',
        'moneda',
        'usaReglasGenerales',
        'reglasParticulares',
        'activo',
        'orden',
      ] as const,
      creando ? (['nombre'] as const) : [],
    );
    if (d.nombre !== undefined) d.nombre = String(d.nombre).trim();
    if (d.palabrasClave !== undefined) {
      const arr = Array.isArray(d.palabrasClave)
        ? d.palabrasClave
        : String(d.palabrasClave).split(',');
      d.palabrasClave = arr
        .map((x: any) => String(x).trim().toLowerCase())
        .filter(Boolean);
    }
    return d;
  }

  private preciosProducto(body: any) {
    if (body?.precios === undefined) return undefined;
    if (!Array.isArray(body.precios))
      throw new BadRequestException('"precios" debe ser una lista');
    const vistos = new Set<number>();
    return body.precios.map((x: any) => {
      const meses = Number(x?.meses);
      const precio = Number(x?.precio);
      if (!Number.isInteger(meses) || meses < 1)
        throw new BadRequestException(
          'Cada precio necesita "meses" entero >= 1',
        );
      if (!Number.isFinite(precio) || precio < 0)
        throw new BadRequestException('Cada precio necesita "precio" >= 0');
      if (vistos.has(meses))
        throw new BadRequestException(`Duración repetida: ${meses} meses`);
      vistos.add(meses);
      return { meses, precio };
    });
  }

  async crearProducto(body: any) {
    const d = this.datosProducto(body, true);
    const precios = this.preciosProducto(body) ?? [];
    try {
      const r = await this.prisma.producto.create({
        data: { ...d, precios: { create: precios } },
        include: { precios: { orderBy: { meses: 'desc' } } },
      });
      this.invalidar();
      return r;
    } catch (e: any) {
      if (e.code === 'P2002')
        throw new BadRequestException('Ya existe un producto con ese nombre');
      throw e;
    }
  }

  async editarProducto(id: number, body: any) {
    const d = this.datosProducto(body, false);
    const precios = this.preciosProducto(body);
    await this.existe(
      this.prisma.producto.findUnique({ where: { id } }),
      'Producto',
    );
    try {
      const r = await this.prisma.producto.update({
        where: { id },
        data: {
          ...d,
          // Si llegan precios, reemplazan el conjunto completo
          ...(precios ? { precios: { deleteMany: {}, create: precios } } : {}),
        },
        include: { precios: { orderBy: { meses: 'desc' } } },
      });
      this.invalidar();
      return r;
    } catch (e: any) {
      if (e.code === 'P2002')
        throw new BadRequestException('Ya existe un producto con ese nombre');
      throw e;
    }
  }

  async borrarProducto(id: number) {
    await this.existe(
      this.prisma.producto.findUnique({ where: { id } }),
      'Producto',
    );
    await this.prisma.producto.delete({ where: { id } });
    this.invalidar();
    return { deleted: true };
  }

  /**
   * Mensaje EXACTO que se envía al cliente con los precios de un producto:
   *   *NETFLIX*
   *   1 mes > $4.00
   * Mayor duración primero.
   */
  formatearMensajePrecios(p: {
    nombre: string;
    precios: {
      meses: number;
      precio: { toString(): string } | string | number;
    }[];
  }): string {
    const lineas = [...p.precios]
      .sort((a, b) => b.meses - a.meses)
      .map(
        (x) =>
          `${x.meses} ${x.meses === 1 ? 'mes' : 'meses'} > $${Number(x.precio.toString()).toFixed(2)}`,
      );
    return [`*${p.nombre.toUpperCase()}*`, ...lineas].join('\n');
  }

  /**
   * Busca productos activos con precios por nombre (tolerante a errores de escritura).
   * Devuelve los mensajes a enviar y los nombres que no se encontraron.
   */
  async mensajesDePrecios(
    nombres: string[],
  ): Promise<{ mensajes: string[]; noEncontrados: string[] }> {
    const activos = await this.prisma.producto.findMany({
      where: { activo: true, precios: { some: {} } },
      include: { precios: true },
    });
    const fuse = new Fuse(activos, {
      keys: ['nombre', 'palabrasClave'],
      threshold: 0.35,
      ignoreLocation: true,
    });
    const usados = new Set<number>();
    const mensajes: string[] = [];
    const noEncontrados: string[] = [];
    for (const n of nombres.map((x) => x.trim()).filter(Boolean)) {
      const hit = fuse.search(n)[0]?.item;
      if (!hit) noEncontrados.push(n);
      else if (!usados.has(hit.id)) {
        usados.add(hit.id);
        mensajes.push(this.formatearMensajePrecios(hit));
      }
    }
    return { mensajes, noEncontrados };
  }

  // ── Reglas ──
  listarReglas() {
    return this.prisma.reglaAgente.findMany({
      orderBy: [{ tipo: 'asc' }, { id: 'asc' }],
    });
  }
  async crearRegla(body: any) {
    const d = datos(
      body,
      ['tipo', 'descripcion', 'activo'] as const,
      ['tipo', 'descripcion'] as const,
    );
    enumValido(d.tipo, Object.values(TipoRegla), 'tipo');
    const r = await this.prisma.reglaAgente.create({ data: d });
    this.invalidar();
    return r;
  }
  async editarRegla(id: number, body: any) {
    const d = datos(body, ['tipo', 'descripcion', 'activo'] as const);
    enumValido(d.tipo, Object.values(TipoRegla), 'tipo');
    await this.existe(
      this.prisma.reglaAgente.findUnique({ where: { id } }),
      'Regla',
    );
    const r = await this.prisma.reglaAgente.update({ where: { id }, data: d });
    this.invalidar();
    return r;
  }
  async borrarRegla(id: number) {
    await this.existe(
      this.prisma.reglaAgente.findUnique({ where: { id } }),
      'Regla',
    );
    await this.prisma.reglaAgente.delete({ where: { id } });
    this.invalidar();
    return { deleted: true };
  }

  // ── Config clave/valor ──
  listarConfig() {
    return this.prisma.configAgente.findMany({ orderBy: { clave: 'asc' } });
  }
  async guardarConfig(clave: string, valor: unknown) {
    if (typeof valor !== 'string')
      throw new BadRequestException('Body requerido: { "valor": "texto" }');
    if (clave === 'modelo' && !/^claude-[a-z0-9.-]+$/.test(valor))
      throw new BadRequestException(
        '"modelo" debe ser un id de Claude (ej. claude-sonnet-5-5)',
      );
    if (
      clave === 'max_tokens' &&
      !(Number(valor) >= 50 && Number(valor) <= 4000)
    )
      throw new BadRequestException('"max_tokens" debe estar entre 50 y 4000');
    const r = await this.prisma.configAgente.upsert({
      where: { clave },
      create: { clave, valor },
      update: { valor },
    });
    this.invalidar();
    return r;
  }
  async borrarConfig(clave: string) {
    await this.existe(
      this.prisma.configAgente.findUnique({ where: { clave } }),
      'Config',
    );
    await this.prisma.configAgente.delete({ where: { clave } });
    this.invalidar();
    return { deleted: true };
  }

  // ── Métodos de pago (mensajes que se envían TAL CUAL) ──
  listarMetodosPago() {
    return this.prisma.metodoPago.findMany({
      orderBy: [{ orden: 'asc' }, { id: 'asc' }],
    });
  }

  private datosMetodoPago(body: any, creando: boolean) {
    const d = datos(
      body,
      ['codigo', 'orden', 'palabrasClave', 'mensaje', 'activo'] as const,
      creando ? (['codigo', 'mensaje'] as const) : [],
    );
    if (d.palabrasClave !== undefined) {
      const arr = Array.isArray(d.palabrasClave)
        ? d.palabrasClave
        : String(d.palabrasClave).split(',');
      d.palabrasClave = arr
        .map((x: any) => String(x).trim().toLowerCase())
        .filter(Boolean);
    }
    if (d.mensaje !== undefined && typeof d.mensaje !== 'string')
      throw new BadRequestException('"mensaje" debe ser texto');
    return d;
  }

  async crearMetodoPago(body: any) {
    const d = this.datosMetodoPago(body, true);
    try {
      return await this.prisma.metodoPago.create({ data: d });
    } catch (e: any) {
      if (e.code === 'P2002')
        throw new BadRequestException('Ya existe un método con ese código');
      throw e;
    }
  }
  async editarMetodoPago(id: number, body: any) {
    const d = this.datosMetodoPago(body, false);
    await this.existe(
      this.prisma.metodoPago.findUnique({ where: { id } }),
      'Método de pago',
    );
    try {
      return await this.prisma.metodoPago.update({ where: { id }, data: d });
    } catch (e: any) {
      if (e.code === 'P2002')
        throw new BadRequestException('Ya existe un método con ese código');
      throw e;
    }
  }
  async borrarMetodoPago(id: number) {
    await this.existe(
      this.prisma.metodoPago.findUnique({ where: { id } }),
      'Método de pago',
    );
    await this.prisma.metodoPago.delete({ where: { id } });
    return { deleted: true };
  }

  /**
   * Elige el mensaje de pago según el banco que mencionó el cliente.
   * - Sin banco: el activo de menor orden (el "principal").
   * - Con banco: el primero (por orden) cuya palabra clave aparezca en el texto. Sin coincidencia → null.
   */
  async elegirMetodoPago(banco?: string | null) {
    const activos = await this.prisma.metodoPago.findMany({
      where: { activo: true },
      orderBy: [{ orden: 'asc' }, { id: 'asc' }],
    });
    const limpiar = (t: string) =>
      t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    const q = limpiar(banco ?? '');
    if (!q) return activos[0] ?? null;
    return (
      activos.find((m) =>
        m.palabrasClave.some((k) => limpiar(k) && q.includes(limpiar(k))),
      ) ?? null
    );
  }

  /** Mensaje que se manda después de los datos de pago. */
  async mensajeComprobante(): Promise<string> {
    const c = await this.prisma.configAgente.findUnique({
      where: { clave: 'mensaje_comprobante' },
    });
    return c?.valor?.trim() || 'Claro me envias el comprobante';
  }
}
