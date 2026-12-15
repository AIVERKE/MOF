import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AprobarVersionDto {
  @ApiProperty({
    example: 'Res. HCU N° 123/2026',
    description: 'Resolución del HCU que aprueba esta versión del MOF.',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  resolucionHcu: string;

  @ApiPropertyOptional({
    example: '2026-12-15',
    description: 'Fecha de la resolución (YYYY-MM-DD). Por defecto, hoy.',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  fechaAprobacion?: string;

  @ApiPropertyOptional({ example: 'Reestructuración de la DTIC' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  observaciones?: string;

  @ApiPropertyOptional({
    enum: ['MAYOR', 'MENOR'],
    description:
      'Por defecto se deduce de los cambios: MAYOR si hay altas, bajas o movimientos de unidades; MENOR si solo cambió el contenido de las fichas. Se puede forzar MAYOR siempre; MENOR solo si no hay cambios estructurales. Se ignora en la primera versión (1.0).',
  })
  @IsOptional()
  @IsIn(['MAYOR', 'MENOR'])
  tipo?: 'MAYOR' | 'MENOR';
}
