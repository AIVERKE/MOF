import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { ResultResponse } from '../../common/dto/result-response';
import { RestMessages } from '../../common/constants/rest-messages';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { VersionesService } from './versiones.service';
import { AprobarVersionDto } from './dto/mof-version.dto';

/** Forma que JwtStrategy deja en `req.user`. */
type UsuarioAutenticado = { userId: string };

const RESUMEN_CAMBIOS =
  '`resumenCambios` trae `altas`, `bajas`, `movimientos` (cambio de padre, con el padre anterior y el nuevo), `modificaciones` (unidad y campos de la ficha que cambiaron), `totalCambios` y `estructural` (hubo altas, bajas o movimientos).';

/**
 * Versiones aprobadas del MOF. Distinto de `/versiones`, que es la auditoría
 * de cambios registro a registro.
 */
@ApiTags('MOF - Versiones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/mof/versiones')
export class MofVersionesController {
  constructor(private readonly versionesService: VersionesService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar versiones del MOF',
    description:
      'De la más nueva a la más vieja. Sin el contenido congelado: para eso, `GET :id/organigrama` y `GET :id/unidades/:unidadId`.',
  })
  async listar() {
    return ResultResponse.ok(
      RestMessages.FIND_SUCCESSFULLY,
      await this.versionesService.listar(),
    );
  }

  @Get('vigente')
  @ApiOperation({
    summary: 'Versión vigente del MOF',
    description: `\`data\` es \`null\` si todavía no se aprobó ninguna. ${RESUMEN_CAMBIOS}`,
  })
  async vigente() {
    return ResultResponse.ok(
      RestMessages.FIND_SUCCESSFULLY,
      await this.versionesService.vigente(),
    );
  }

  @Get('cambios-pendientes')
  @Roles('ADMIN', 'OPERADOR')
  @ApiOperation({
    summary: 'Cambios del borrador respecto a la versión vigente',
    description: `Previsualiza lo que congelaría \`POST /api/v1/mof/versiones\`: el número que tocaría, el tipo sugerido (INICIAL, MAYOR o MENOR) y el diff. Sin versión vigente, \`resumen\` es \`null\` y la siguiente es la 1.0. ${RESUMEN_CAMBIOS}`,
  })
  async cambiosPendientes() {
    return ResultResponse.ok(
      RestMessages.FIND_SUCCESSFULLY,
      await this.versionesService.cambiosPendientes(),
    );
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Aprobar una nueva versión del MOF',
    description:
      'Congela el organigrama y las fichas actuales como versión VIGENTE; la vigente anterior pasa a HISTORICA. La primera versión es la 1.0. Después, MAYOR (2.0) si hay altas, bajas o movimientos de unidades y MENOR (1.1) si solo cambió el contenido de las fichas, salvo que se indique `tipo`. Queda registrada en la auditoría con la acción `VERSION`.',
  })
  @ApiBody({ type: AprobarVersionDto })
  @ApiBadRequestResponse({
    description:
      '`VALIDATION_FAILED` (falta la resolución HCU o la fecha no es YYYY-MM-DD) o `VERSION_TIPO_INVALIDO` (se pidió MENOR con cambios estructurales).',
  })
  @ApiConflictResponse({
    description: '`VERSION_SIN_CAMBIOS`: nada cambió desde la versión vigente.',
  })
  async aprobar(@Req() req: Request, @Body() dto: AprobarVersionDto) {
    const usuario = req.user as UsuarioAutenticado | undefined;
    return ResultResponse.ok(
      RestMessages.PERSIST_SUCCESSFULLY,
      await this.versionesService.aprobar(dto, usuario?.userId ?? null),
    );
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalle de una versión del MOF',
    description: RESUMEN_CAMBIOS,
  })
  @ApiParam({ name: 'id', description: 'ID de la versión' })
  @ApiNotFoundResponse({ description: 'Versión no encontrada' })
  async obtener(@Param('id', ParseIntPipe) id: number) {
    return ResultResponse.ok(
      RestMessages.FIND_SUCCESSFULLY,
      await this.versionesService.obtener(id),
    );
  }

  @Get(':id/organigrama')
  @ApiOperation({
    summary: 'Organigrama de una versión',
    description:
      'Las unidades tal como estaban al aprobar la versión, con la misma forma que `GET /api/v1/mof/unidades` (sin `vistasCount` ni `descargasCount`).',
  })
  @ApiParam({ name: 'id', description: 'ID de la versión' })
  @ApiNotFoundResponse({ description: 'Versión no encontrada' })
  async organigrama(@Param('id', ParseIntPipe) id: number) {
    return ResultResponse.ok(
      RestMessages.FIND_SUCCESSFULLY,
      await this.versionesService.organigrama(id),
    );
  }

  @Get(':id/unidades/:unidadId')
  @ApiOperation({
    summary: 'Ficha de una unidad en una versión',
    description:
      'Misma forma que `GET /api/v1/mof/unidades/:id` (sin `vistasCount` ni `descargasCount`).',
  })
  @ApiParam({ name: 'id', description: 'ID de la versión' })
  @ApiParam({ name: 'unidadId', description: 'ID de la unidad' })
  @ApiNotFoundResponse({
    description: 'Versión no encontrada o la unidad no existía en ella',
  })
  async ficha(
    @Param('id', ParseIntPipe) id: number,
    @Param('unidadId', ParseIntPipe) unidadId: number,
  ) {
    return ResultResponse.ok(
      RestMessages.FIND_SUCCESSFULLY,
      await this.versionesService.ficha(id, unidadId),
    );
  }

  @Get(':id/diff/:otraId')
  @ApiOperation({
    summary: 'Comparar dos versiones',
    description: `Cambios para pasar de la versión \`id\` a la \`otraId\` (si \`otraId\` es anterior, el diff va hacia atrás). Devuelve el mismo objeto que \`resumenCambios\`. ${RESUMEN_CAMBIOS}`,
  })
  @ApiParam({ name: 'id', description: 'ID de la versión de origen' })
  @ApiParam({ name: 'otraId', description: 'ID de la versión de destino' })
  @ApiNotFoundResponse({ description: 'Alguna de las versiones no existe' })
  async comparar(
    @Param('id', ParseIntPipe) id: number,
    @Param('otraId', ParseIntPipe) otraId: number,
  ) {
    return ResultResponse.ok(
      RestMessages.FIND_SUCCESSFULLY,
      await this.versionesService.comparar(id, otraId),
    );
  }
}
