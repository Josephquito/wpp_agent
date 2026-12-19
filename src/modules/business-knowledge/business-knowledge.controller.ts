// src/modules/business-knowledge/business-knowledge.controller.ts
// Rutas bajo /panel/* pero viven en el módulo: el panel general no conoce este dominio.
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { BusinessKnowledgeService } from './business-knowledge.service';

@Controller('panel')
export class BusinessKnowledgeController {
  constructor(private readonly s: BusinessKnowledgeService) {}

  @Get('knowledge') listarConocimiento() {
    return this.s.listarConocimiento();
  }
  @Post('knowledge') crearConocimiento(@Body() b: any) {
    return this.s.crearConocimiento(b);
  }
  @Patch('knowledge/:id') editarConocimiento(
    @Param('id', ParseIntPipe) id: number,
    @Body() b: any,
  ) {
    return this.s.editarConocimiento(id, b);
  }
  @Delete('knowledge/:id') borrarConocimiento(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.borrarConocimiento(id);
  }

  @Get('products') listarProductos() {
    return this.s.listarProductos();
  }
  @Post('products') crearProducto(@Body() b: any) {
    return this.s.crearProducto(b);
  }
  @Patch('products/:id') editarProducto(
    @Param('id', ParseIntPipe) id: number,
    @Body() b: any,
  ) {
    return this.s.editarProducto(id, b);
  }
  @Delete('products/:id') borrarProducto(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.borrarProducto(id);
  }

  @Get('rules') listarReglas() {
    return this.s.listarReglas();
  }
  @Post('rules') crearRegla(@Body() b: any) {
    return this.s.crearRegla(b);
  }
  @Patch('rules/:id') editarRegla(
    @Param('id', ParseIntPipe) id: number,
    @Body() b: any,
  ) {
    return this.s.editarRegla(id, b);
  }
  @Delete('rules/:id') borrarRegla(@Param('id', ParseIntPipe) id: number) {
    return this.s.borrarRegla(id);
  }

  @Get('payment-methods') listarMetodosPago() {
    return this.s.listarMetodosPago();
  }
  @Post('payment-methods') crearMetodoPago(@Body() b: any) {
    return this.s.crearMetodoPago(b);
  }
  @Patch('payment-methods/:id') editarMetodoPago(
    @Param('id', ParseIntPipe) id: number,
    @Body() b: any,
  ) {
    return this.s.editarMetodoPago(id, b);
  }
  @Delete('payment-methods/:id') borrarMetodoPago(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.borrarMetodoPago(id);
  }

  @Get('agent-config') listarConfig() {
    return this.s.listarConfig();
  }
  @Put('agent-config/:clave') guardarConfig(
    @Param('clave') clave: string,
    @Body() b: { valor?: unknown },
  ) {
    return this.s.guardarConfig(clave, b?.valor);
  }
  @Delete('agent-config/:clave') borrarConfig(@Param('clave') clave: string) {
    return this.s.borrarConfig(clave);
  }
}
