import { HttpStatus } from '@nestjs/common';
import { VersionesService } from './versiones.service';
import { AuditoriaService } from './auditoria.service';
import { UnidadesService } from '../unidades/unidades.service';
import { MofVersion } from './entities/mof-version.entity';
import { MofVersionSnapshot } from './entities/mof-version-snapshot.entity';
import { BusinessException } from '../../common/exceptions/business.exception';
import type { DataSource, Repository } from 'typeorm';

type Fila = Record<string, unknown>;

/** Estado "vivo" del MOF que devuelve el UnidadesService falso. */
let organigrama: Fila[];
let fichas: Record<string, Fila>;

function unidad(id: number, codigo: string, parent: number | null, extra = {}) {
  return { id, codigo, nombre: `U${codigo}`, sigla: null, parent, ...extra };
}

function setMof(unidades: ReturnType<typeof unidad>[]) {
  organigrama = unidades.map((u) => ({ ...u, vistasCount: 5 }));
  fichas = Object.fromEntries(
    unidades.map((u) => [
      String(u.id),
      { ...u, parent: u.parent ? { id: u.parent } : null, descargasCount: 2 },
    ]),
  );
}

/**
 * Tablas en memoria. `where` solo se usa con igualdad simple, que es todo lo
 * que pide el servicio.
 */
function crearDb() {
  const versiones: MofVersion[] = [];
  const snapshots: MofVersionSnapshot[] = [];
  let seq = 0;

  const coincide = (row: object, where: Fila = {}) =>
    Object.entries(where).every(
      ([k, v]) => (row as Fila)[k] === v || String((row as Fila)[k]) === v,
    );
  const tabla = (entity: unknown) =>
    (entity === MofVersion ? versiones : snapshots) as object[];

  const manager = {
    query: jest.fn(() => Promise.resolve([])),
    findOne: jest.fn((entity: unknown, { where }: { where: Fila }) =>
      Promise.resolve(tabla(entity).find((r) => coincide(r, where)) ?? null),
    ),
    update: jest.fn((entity: unknown, id: string, cambios: Fila) => {
      const row = versiones.find((v) => v.id === id);
      if (row) Object.assign(row, cambios);
      return Promise.resolve();
    }),
    create: jest.fn((_entity: unknown, data: Fila) => ({ ...data })),
    save: jest.fn((row: Fila) => {
      if ('snapshot' in row && 'versionId' in row) {
        snapshots.push(row as unknown as MofVersionSnapshot);
      } else {
        // Igual que Postgres: no puede haber dos VIGENTE.
        if (
          row.estado === 'VIGENTE' &&
          versiones.some((v) => v.estado === 'VIGENTE')
        ) {
          return Promise.reject(new Error('IDX_mof_version_unica_vigente'));
        }
        row.id = String(++seq);
        row.createdAt = new Date();
        row.aprobadoPor = null;
        versiones.push(row as unknown as MofVersion);
      }
      return Promise.resolve(row);
    }),
  };

  const versionRepo = {
    find: jest.fn(() =>
      Promise.resolve(
        [...versiones].sort((a, b) => b.mayor - a.mayor || b.menor - a.menor),
      ),
    ),
    findOne: jest.fn(({ where }: { where: Fila }) =>
      Promise.resolve(versiones.find((r) => coincide(r, where)) ?? null),
    ),
  };
  const snapshotRepo = {
    findOne: jest.fn(({ where }: { where: Fila }) =>
      Promise.resolve(snapshots.find((r) => coincide(r, where)) ?? null),
    ),
  };
  const dataSource = {
    transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
      cb(manager),
    ),
  };
  return {
    versiones,
    snapshots,
    manager,
    versionRepo,
    snapshotRepo,
    dataSource,
  };
}

function crearServicio() {
  const db = crearDb();
  const unidadesService = {
    estadoParaVersion: jest.fn(() =>
      Promise.resolve({
        organigrama: structuredClone(organigrama),
        fichas: structuredClone(fichas),
      }),
    ),
  };
  const auditoria = { registrarCambio: jest.fn(() => Promise.resolve({})) };
  const service = new VersionesService(
    db.versionRepo as unknown as Repository<MofVersion>,
    db.snapshotRepo as unknown as Repository<MofVersionSnapshot>,
    db.dataSource as unknown as DataSource,
    unidadesService as unknown as UnidadesService,
    auditoria as unknown as AuditoriaService,
  );
  return { service, db, auditoria, unidadesService };
}

/** Argumentos de cada llamada a `registrarCambio`. */
function llamadas(auditoria: { registrarCambio: jest.Mock }) {
  return auditoria.registrarCambio.mock.calls as [
    Record<string, unknown>,
    unknown,
  ][];
}

async function errorDe(p: Promise<unknown>): Promise<BusinessException> {
  try {
    await p;
  } catch (e) {
    return e as BusinessException;
  }
  throw new Error('se esperaba un error');
}

const RES = { resolucionHcu: 'Res. HCU 1/2026', fechaAprobacion: '2026-03-01' };

describe('VersionesService', () => {
  beforeEach(() => {
    setMof([unidad(1, '1', null), unidad(2, '1.1', 1), unidad(3, '1.2', 1)]);
  });

  describe('aprobar', () => {
    it('la primera versión es la 1.0 INICIAL y queda VIGENTE', async () => {
      const { service, db } = crearServicio();
      const v = await service.aprobar(RES, '7');

      expect(v).toMatchObject({
        numero: '1.0',
        mayor: 1,
        menor: 0,
        tipoCambio: 'INICIAL',
        estado: 'VIGENTE',
        resolucionHcu: 'Res. HCU 1/2026',
        fechaAprobacion: '2026-03-01',
        totalUnidades: 3,
        totalCambios: 0,
        resumenCambios: null,
      });
      expect(db.versiones[0].aprobadoBy).toBe('7');
      expect(db.versiones[0].hash).toMatch(/^[0-9a-f]{64}$/);
      expect(db.manager.query).toHaveBeenCalledWith(
        'SELECT pg_advisory_xact_lock(hashtext($1))',
        ['mof_version.aprobar'],
      );
    });

    it('congela el estado sin contadores de uso', async () => {
      const { service, db } = crearServicio();
      await service.aprobar(RES, null);
      const s = db.snapshots[0].snapshot;
      expect(s.organigrama).toHaveLength(3);
      expect(s.organigrama[0]).not.toHaveProperty('vistasCount');
      expect(s.fichas['1']).not.toHaveProperty('descargasCount');
      expect(s.formato).toBe(1);
      expect(db.snapshots[0].versionId).toBe(db.versiones[0].id);
    });

    it('sin fecha usa la de hoy (YYYY-MM-DD)', async () => {
      const { service } = crearServicio();
      const v = await service.aprobar({ resolucionHcu: 'R' }, null);
      expect(v.fechaAprobacion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('registra la acción VERSION en la auditoría, fuera de la Gaceta', async () => {
      const { service, auditoria, db } = crearServicio();
      await service.aprobar(RES, '7');
      const [[cambio, manager]] = llamadas(auditoria);
      expect(cambio).toMatchObject({
        tablaAfectada: 'mof_version',
        accion: 'VERSION',
        idUsuario: '7',
        unidadAfectadaId: null,
        datosAnteriores: null,
        datosNuevos: { numero: '1.0' },
      });
      // Misma transacción que el alta de la versión.
      expect(manager).toBe(db.manager);
    });

    it('rechaza con VERSION_SIN_CAMBIOS si nada cambió', async () => {
      const { service, db } = crearServicio();
      await service.aprobar(RES, null);
      // Las vistas suben, pero no son contenido del MOF.
      organigrama[0].vistasCount = 1000;

      const e = await errorDe(service.aprobar(RES, null));
      expect(e.errorCode).toBe('VERSION_SIN_CAMBIOS');
      expect(e.getStatus()).toBe(HttpStatus.CONFLICT);
      expect(db.versiones).toHaveLength(1);
    });

    it('solo cambios de contenido: versión MENOR (1.1)', async () => {
      const { service, db } = crearServicio();
      await service.aprobar(RES, null);
      fichas['2'].objetivo = 'Nuevo objetivo';

      const v = await service.aprobar(RES, null);
      expect(v).toMatchObject({ numero: '1.1', tipoCambio: 'MENOR' });
      expect(v.resumenCambios?.modificaciones).toEqual([
        {
          unidad: { id: 2, codigo: '1.1', nombre: 'U1.1', sigla: null },
          campos: ['objetivo'],
        },
      ]);
      expect(db.versiones.map((x) => [x.numero, x.estado])).toEqual([
        ['1.0', 'HISTORICA'],
        ['1.1', 'VIGENTE'],
      ]);
    });

    it('altas, bajas o movimientos: versión MAYOR (2.0)', async () => {
      const { service } = crearServicio();
      await service.aprobar(RES, null);
      setMof([unidad(1, '1', null), unidad(2, '1.1', 3), unidad(3, '1.2', 1)]);

      const v = await service.aprobar(RES, null);
      expect(v).toMatchObject({ numero: '2.0', tipoCambio: 'MAYOR' });
      expect(v.resumenCambios?.movimientos).toHaveLength(1);
    });

    it('se puede forzar MAYOR aunque solo cambie contenido', async () => {
      const { service } = crearServicio();
      await service.aprobar(RES, null);
      fichas['1'].objetivo = 'x';
      const v = await service.aprobar({ ...RES, tipo: 'MAYOR' }, null);
      expect(v.numero).toBe('2.0');
    });

    it('no deja pedir MENOR con cambios estructurales', async () => {
      const { service, db } = crearServicio();
      await service.aprobar(RES, null);
      setMof([unidad(1, '1', null), unidad(2, '1.1', 1)]);

      const e = await errorDe(service.aprobar({ ...RES, tipo: 'MENOR' }, null));
      expect(e.errorCode).toBe('VERSION_TIPO_INVALIDO');
      expect(e.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(db.versiones.filter((v) => v.estado === 'VIGENTE')).toHaveLength(
        1,
      );
    });

    it('la auditoría de una versión posterior guarda la anterior', async () => {
      const { service, auditoria } = crearServicio();
      await service.aprobar(RES, null);
      fichas['1'].objetivo = 'x';
      await service.aprobar(RES, null);
      const [cambio] = llamadas(auditoria).at(-1)!;
      expect(cambio).toMatchObject({
        datosAnteriores: { id: 1, numero: '1.0' },
        datosNuevos: { numero: '1.1', totalCambios: 1 },
      });
    });
  });

  describe('consultas', () => {
    it('listar devuelve de la más nueva a la más vieja', async () => {
      const { service } = crearServicio();
      await service.aprobar(RES, null);
      fichas['1'].objetivo = 'x';
      await service.aprobar(RES, null);
      expect((await service.listar()).map((v) => v.numero)).toEqual([
        '1.1',
        '1.0',
      ]);
    });

    it('vigente es null sin versiones', async () => {
      const { service } = crearServicio();
      expect(await service.vigente()).toBeNull();
    });

    it('obtener una versión inexistente es NOT_FOUND', async () => {
      const { service } = crearServicio();
      const e = await errorDe(service.obtener(99));
      expect(e.errorCode).toBe('NOT_FOUND');
    });

    it('organigrama y ficha devuelven el estado congelado', async () => {
      const { service } = crearServicio();
      const v = await service.aprobar(RES, null);
      fichas['2'].objetivo = 'cambiado después';

      expect(await service.organigrama(v.id)).toHaveLength(3);
      expect(await service.ficha(v.id, 2)).not.toHaveProperty('objetivo');
      const e = await errorDe(service.ficha(v.id, 99));
      expect(e.errorCode).toBe('NOT_FOUND');
    });

    it('comparar va en el sentido pedido', async () => {
      const { service } = crearServicio();
      const v1 = await service.aprobar(RES, null);
      setMof([unidad(1, '1', null), unidad(2, '1.1', 1)]);
      const v2 = await service.aprobar(RES, null);

      expect((await service.comparar(v1.id, v2.id)).bajas).toHaveLength(1);
      expect((await service.comparar(v2.id, v1.id)).altas).toHaveLength(1);
    });
  });

  describe('cambiosPendientes', () => {
    it('sin versión vigente propone la 1.0 INICIAL', async () => {
      const { service } = crearServicio();
      expect(await service.cambiosPendientes()).toEqual({
        versionVigente: null,
        siguienteNumero: '1.0',
        tipoSugerido: 'INICIAL',
        hayCambios: true,
        resumen: null,
      });
    });

    it('con vigente y sin cambios no propone nada', async () => {
      const { service } = crearServicio();
      await service.aprobar(RES, null);
      const p = await service.cambiosPendientes();
      expect(p.hayCambios).toBe(false);
      expect(p.versionVigente).toEqual({ id: 1, numero: '1.0' });
    });

    it('con cambios estructurales sugiere la siguiente MAYOR', async () => {
      const { service } = crearServicio();
      await service.aprobar(RES, null);
      setMof([
        unidad(1, '1', null),
        unidad(2, '1.1', 1),
        unidad(3, '1.2', 1),
        unidad(4, '1.3', 1),
      ]);
      const p = await service.cambiosPendientes();
      expect(p).toMatchObject({
        hayCambios: true,
        tipoSugerido: 'MAYOR',
        siguienteNumero: '2.0',
      });
      expect(p.resumen?.altas.map((a) => a.id)).toEqual([4]);
    });
  });
});
