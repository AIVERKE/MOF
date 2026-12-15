import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Usuario } from '../../auth/entities/usuario.entity';
import type { MofVersionSnapshot } from './mof-version-snapshot.entity';
import type { ResumenCambios } from '../versiones-diff';

export const ESTADOS_VERSION = ['VIGENTE', 'HISTORICA'] as const;
export type EstadoVersion = (typeof ESTADOS_VERSION)[number];

/** INICIAL: la primera versión (1.0). MAYOR/MENOR: ver `tipoCambioSugerido`. */
export const TIPOS_CAMBIO = ['INICIAL', 'MAYOR', 'MENOR'] as const;
export type TipoCambio = (typeof TIPOS_CAMBIO)[number];

/**
 * Versión aprobada del MOF. Las tablas vivas (`unidad`, `unidad_funcion`...)
 * son el borrador de trabajo; una versión congela su estado en
 * `MofVersionSnapshot` en el momento de aprobarla.
 */
@Entity('mof_version')
export class MofVersion {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  /** "1.0", "1.1", "2.0"... Se arma con `mayor` y `menor`. */
  @Column({ type: 'varchar', length: 16 })
  numero: string;

  @Column({ type: 'int' })
  mayor: number;

  @Column({ type: 'int' })
  menor: number;

  @Column({ name: 'tipo_cambio', type: 'varchar', length: 8 })
  tipoCambio: TipoCambio;

  @Column({ type: 'varchar', length: 16 })
  estado: EstadoVersion;

  @Column({ name: 'resolucion_hcu', type: 'text' })
  resolucionHcu: string;

  @Column({ name: 'fecha_aprobacion', type: 'date' })
  fechaAprobacion: string;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  /** Diferencias contra la versión vigente anterior (nulo en la inicial). */
  @Column({ name: 'resumen_cambios', type: 'jsonb', nullable: true })
  resumenCambios: ResumenCambios | null;

  @Column({ name: 'total_unidades', type: 'int', default: 0 })
  totalUnidades: number;

  /** SHA-256 del contenido del snapshot (sin metadatos ni contadores de uso). */
  @Column({ type: 'char', length: 64 })
  hash: string;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'aprobado_by' })
  aprobadoPor: Usuario | null;

  @Column({ name: 'aprobado_by', type: 'bigint', nullable: true })
  aprobadoBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @OneToOne('MofVersionSnapshot', 'version')
  snapshot?: MofVersionSnapshot;
}
