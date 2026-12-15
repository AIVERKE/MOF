import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import type { MofVersion } from './mof-version.entity';
import type { SnapshotMof } from '../versiones-diff';

/** Contenido congelado de una versión: organigrama y fichas de cada unidad. */
@Entity('mof_version_snapshot')
export class MofVersionSnapshot {
  @PrimaryColumn({ name: 'version_id', type: 'bigint' })
  versionId: string;

  @OneToOne('MofVersion', 'snapshot', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'version_id' })
  version?: MofVersion;

  @Column({ type: 'jsonb' })
  snapshot: SnapshotMof;
}
