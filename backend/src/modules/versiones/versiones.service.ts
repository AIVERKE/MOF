import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditoriaService } from './auditoria.service';
import { UnidadesService } from '../unidades/unidades.service';
import { MofVersion, type TipoCambio } from './entities/mof-version.entity';
import { MofVersionSnapshot } from './entities/mof-version-snapshot.entity';
import { AprobarVersionDto } from './dto/mof-version.dto';
import {
  FORMATO_SNAPSHOT,
  type NumeroVersion,
  type ResumenCambios,
  type SnapshotMof,
  diffSnapshots,
  hashSnapshot,
  quitarVolatiles,
  siguienteNumero,
  tipoCambioSugerido,
} from './versiones-diff';
import {
  notFound,
  throwBusiness,
} from '../../common/exceptions/business.exception';
import { ErrorCodes } from '../../common/errors';

/** Clave del advisory lock que serializa las aprobaciones de versión. */
const LOCK_APROBACION = 'mof_version.aprobar';

/** Lo que devuelve la API de una versión (sin el snapshot). */
export interface VersionResumen {
  id: number;
  numero: string;
  mayor: number;
  menor: number;
  tipoCambio: TipoCambio;
  estado: string;
  resolucionHcu: string;
  fechaAprobacion: string;
  observaciones: string | null;
  totalUnidades: number;
  totalCambios: number;
  aprobadoPor: { id: number; nombre: string | null } | null;
  createdAt: Date;
}

export interface VersionDetalle extends VersionResumen {
  resumenCambios: ResumenCambios | null;
}

export interface CambiosPendientes {
  versionVigente: { id: number; numero: string } | null;
  /** Número que tendría la versión si se aprobara ahora con el tipo sugerido. */
  siguienteNumero: string;
  tipoSugerido: TipoCambio;
  hayCambios: boolean;
  resumen: ResumenCambios | null;
}

/** Fecha local del servidor como `YYYY-MM-DD` (las columnas `date` no llevan hora). */
function hoy(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * Versionado del MOF.
 *
 * Las tablas vivas son el borrador de trabajo y se editan como siempre. Al
 * aprobar una versión (con su resolución HCU) se congela el organigrama y las
 * fichas en `mof_version_snapshot`; la versión pasa a VIGENTE y la anterior a
 * HISTORICA. Desde ahí se puede consultar el MOF tal como era en cualquier
 * versión y comparar versiones entre sí o con el borrador actual.
 */
@Injectable()
export class VersionesService {
  constructor(
    @InjectRepository(MofVersion)
    private readonly versionRepo: Repository<MofVersion>,
    @InjectRepository(MofVersionSnapshot)
    private readonly snapshotRepo: Repository<MofVersionSnapshot>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly unidadesService: UnidadesService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  // —— Consultas ——

  async listar(): Promise<VersionResumen[]> {
    const rows = await this.versionRepo.find({
      relations: ['aprobadoPor'],
      order: { mayor: 'DESC', menor: 'DESC' },
    });
    return rows.map((v) => this.toResumen(v));
  }

  async vigente(): Promise<VersionDetalle | null> {
    const v = await this.versionRepo.findOne({
      where: { estado: 'VIGENTE' },
      relations: ['aprobadoPor'],
    });
    return v ? this.toDetalle(v) : null;
  }

  async obtener(id: number): Promise<VersionDetalle> {
    return this.toDetalle(await this.findOrFail(id));
  }

  /** El organigrama de la versión, con la misma forma que `GET unidades`. */
  async organigrama(id: number): Promise<Record<string, unknown>[]> {
    return (await this.snapshotDe(id)).organigrama;
  }

  /** La ficha de una unidad en la versión, con la misma forma que `GET unidades/:id`. */
  async ficha(id: number, unidadId: number): Promise<Record<string, unknown>> {
    const ficha = (await this.snapshotDe(id)).fichas[String(unidadId)];
    if (!ficha) notFound(unidadId);
    return ficha;
  }

  /** Cambios de la versión `desdeId` a la `hastaId` (puede ir hacia atrás). */
  async comparar(desdeId: number, hastaId: number): Promise<ResumenCambios> {
    const [desde, hasta] = await Promise.all([
      this.snapshotDe(desdeId),
      this.snapshotDe(hastaId),
    ]);
    return diffSnapshots(desde, hasta);
  }

  /** Qué cambió en el borrador desde la versión vigente, y qué número tocaría. */
  async cambiosPendientes(): Promise<CambiosPendientes> {
    const actual = await this.generarSnapshot();
    const vigente = await this.versionRepo.findOne({
      where: { estado: 'VIGENTE' },
    });
    if (!vigente) {
      return {
        versionVigente: null,
        siguienteNumero: siguienteNumero(null, 'MAYOR').numero,
        tipoSugerido: 'INICIAL',
        hayCambios: true,
        resumen: null,
      };
    }
    const anterior = await this.snapshotDe(Number(vigente.id));
    const resumen = diffSnapshots(anterior, actual);
    const tipo = tipoCambioSugerido(resumen);
    return {
      versionVigente: { id: Number(vigente.id), numero: vigente.numero },
      siguienteNumero: siguienteNumero(vigente, tipo).numero,
      tipoSugerido: tipo,
      hayCambios: resumen.totalCambios > 0,
      resumen,
    };
  }

  // —— Aprobación ——

  /**
   * Congela el estado actual del MOF como nueva versión VIGENTE.
   *
   * El snapshot se arma antes de abrir la transacción (son muchas consultas);
   * la numeración, el cambio de estado de la vigente anterior, el alta y la
   * auditoría van juntos en una transacción con advisory lock, así dos
   * aprobaciones simultáneas no pueden sacar el mismo número ni dejar dos
   * versiones vigentes. Una edición que se confirme MIENTRAS se arma el
   * snapshot puede quedar a medias en él: aprobar es una acción puntual del
   * administrador y se espera que nadie esté editando en ese momento.
   */
  async aprobar(
    dto: AprobarVersionDto,
    usuarioId: string | number | null,
  ): Promise<VersionDetalle> {
    const snapshot = await this.generarSnapshot();
    const hash = hashSnapshot(snapshot);

    const id = await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        LOCK_APROBACION,
      ]);
      const vigente = await manager.findOne(MofVersion, {
        where: { estado: 'VIGENTE' },
      });

      let resumen: ResumenCambios | null = null;
      let tipo: TipoCambio = 'INICIAL';
      let numero: NumeroVersion = siguienteNumero(null, 'MAYOR');
      if (vigente) {
        if (vigente.hash === hash)
          throwBusiness(ErrorCodes.VERSION_SIN_CAMBIOS);
        const anterior = await this.snapshotEn(manager, vigente.id);
        resumen = diffSnapshots(anterior, snapshot);
        if (resumen.totalCambios === 0) {
          throwBusiness(ErrorCodes.VERSION_SIN_CAMBIOS);
        }
        if (dto.tipo === 'MENOR' && resumen.estructural) {
          throwBusiness(ErrorCodes.VERSION_TIPO_INVALIDO, {
            altas: resumen.altas.length,
            bajas: resumen.bajas.length,
            movimientos: resumen.movimientos.length,
          });
        }
        tipo = dto.tipo ?? tipoCambioSugerido(resumen);
        numero = siguienteNumero(vigente, tipo);
        // Antes del alta: el índice único parcial admite una sola VIGENTE.
        await manager.update(MofVersion, vigente.id, { estado: 'HISTORICA' });
      }

      const version = await manager.save(
        manager.create(MofVersion, {
          numero: numero.numero,
          mayor: numero.mayor,
          menor: numero.menor,
          tipoCambio: tipo,
          estado: 'VIGENTE',
          resolucionHcu: dto.resolucionHcu,
          fechaAprobacion: dto.fechaAprobacion?.slice(0, 10) ?? hoy(),
          observaciones: dto.observaciones || null,
          resumenCambios: resumen,
          totalUnidades: snapshot.organigrama.length,
          hash,
          aprobadoBy: usuarioId != null ? String(usuarioId) : null,
        }),
      );
      await manager.save(
        manager.create(MofVersionSnapshot, { versionId: version.id, snapshot }),
      );

      // Sin unidadAfectadaId: aprobar no cambia ninguna ficha, así que no es
      // un evento para la Gaceta (ver AuditoriaService.pendientesDeEnviar).
      await this.auditoriaService.registrarCambio(
        {
          tablaAfectada: 'mof_version',
          idRegistroOriginal: version.id,
          accion: 'VERSION',
          datosAnteriores: vigente
            ? { id: Number(vigente.id), numero: vigente.numero }
            : null,
          datosNuevos: {
            id: Number(version.id),
            numero: version.numero,
            tipoCambio: version.tipoCambio,
            resolucionHcu: version.resolucionHcu,
            fechaAprobacion: version.fechaAprobacion,
            totalCambios: resumen?.totalCambios ?? null,
          },
          idUsuario: usuarioId,
          unidadAfectadaId: null,
        },
        manager,
      );
      return version.id;
    });

    return this.obtener(Number(id));
  }

  /** Estado actual del MOF (tablas vivas) con la forma de un snapshot. */
  async generarSnapshot(): Promise<SnapshotMof> {
    const { organigrama, fichas } =
      await this.unidadesService.estadoParaVersion();
    const fichasLimpias: Record<string, Record<string, unknown>> = {};
    for (const [id, ficha] of Object.entries(fichas)) {
      fichasLimpias[id] = quitarVolatiles(ficha);
    }
    return {
      formato: FORMATO_SNAPSHOT,
      generadoEn: new Date().toISOString(),
      organigrama: organigrama.map((f) => quitarVolatiles(f)),
      fichas: fichasLimpias,
    };
  }

  // —— Internos ——

  private async findOrFail(id: number): Promise<MofVersion> {
    const v = await this.versionRepo.findOne({
      where: { id: String(id) },
      relations: ['aprobadoPor'],
    });
    if (!v) notFound(id);
    return v;
  }

  private async snapshotDe(id: number): Promise<SnapshotMof> {
    const row = await this.snapshotRepo.findOne({
      where: { versionId: String(id) },
    });
    if (!row) notFound(id);
    return row.snapshot;
  }

  private async snapshotEn(
    manager: EntityManager,
    versionId: string,
  ): Promise<SnapshotMof> {
    const row = await manager.findOne(MofVersionSnapshot, {
      where: { versionId },
    });
    if (!row) notFound(versionId);
    return row.snapshot;
  }

  private toResumen(v: MofVersion): VersionResumen {
    return {
      id: Number(v.id),
      numero: v.numero,
      mayor: v.mayor,
      menor: v.menor,
      tipoCambio: v.tipoCambio,
      estado: v.estado,
      resolucionHcu: v.resolucionHcu,
      fechaAprobacion: v.fechaAprobacion,
      observaciones: v.observaciones,
      totalUnidades: v.totalUnidades,
      totalCambios: v.resumenCambios?.totalCambios ?? 0,
      aprobadoPor: v.aprobadoPor
        ? {
            id: Number(v.aprobadoPor.id),
            nombre: v.aprobadoPor.nombre ?? v.aprobadoPor.email ?? null,
          }
        : null,
      createdAt: v.createdAt,
    };
  }

  private toDetalle(v: MofVersion): VersionDetalle {
    return { ...this.toResumen(v), resumenCambios: v.resumenCambios };
  }
}
