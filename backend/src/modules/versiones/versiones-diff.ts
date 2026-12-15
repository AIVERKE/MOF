import { createHash } from 'crypto';

/**
 * Funciones puras del versionado del MOF: forma del snapshot, hash, diff entre
 * dos snapshots y numeración. Sin base de datos, para poder probarlas solas.
 */

/** Sube si cambia la forma de `SnapshotMof`, para poder leer snapshots viejos. */
export const FORMATO_SNAPSHOT = 1;

type Fila = Record<string, unknown>;

/** Estado congelado del MOF. */
export interface SnapshotMof {
  formato: number;
  /** ISO-8601. Metadato: no entra en el hash. */
  generadoEn: string;
  /** Misma forma que `GET /api/v1/mof/unidades`: el frontend la dibuja igual. */
  organigrama: Fila[];
  /** Misma forma que `GET /api/v1/mof/unidades/:id`, por id de unidad. */
  fichas: Record<string, Fila>;
}

export interface UnidadRef {
  id: number;
  codigo: string | null;
  nombre: string | null;
  sigla: string | null;
}

export interface MovimientoUnidad {
  unidad: UnidadRef;
  parentAnterior: UnidadRef | null;
  parentNuevo: UnidadRef | null;
}

export interface ModificacionUnidad {
  unidad: UnidadRef;
  /** Campos de la ficha que cambiaron (un nombre por campo, sin alias snake_case). */
  campos: string[];
}

export interface ResumenCambios {
  altas: UnidadRef[];
  bajas: UnidadRef[];
  movimientos: MovimientoUnidad[];
  modificaciones: ModificacionUnidad[];
  totalCambios: number;
  /** Hay altas, bajas o movimientos: el organigrama cambió de forma. */
  estructural: boolean;
}

/**
 * Contadores de uso (vistas, descargas): cambian al consultar, no al editar el
 * MOF. Se quitan del snapshot para que no generen versiones ni diferencias.
 */
export const CAMPOS_VOLATILES: readonly string[] = [
  'vistasCount',
  'descargasCount',
];

/**
 * Campos que se derivan de OTRAS unidades (padre, hijas, dependientes): si se
 * mueve una hija, la ficha del padre "cambia" sin que nadie la haya editado.
 * Ese cambio ya se informa como movimiento de la hija.
 */
const CAMPOS_DERIVADOS = new Set([
  'id',
  'parent',
  'dependencia',
  'hijasLineales',
  'unidadesDependientesLineales',
  'hijasFuncionales',
  'unidadesDependientesFuncionales',
  'programasDependientes',
  'programasDependientesCount',
]);

export function quitarVolatiles<T extends Fila>(fila: T): T {
  const copia: Fila = { ...fila };
  for (const campo of CAMPOS_VOLATILES) delete copia[campo];
  return copia as T;
}

/** JSON con las claves ordenadas: el mismo contenido da siempre el mismo texto. */
export function stableStringify(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  }
  const obj = value as Fila;
  const claves = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${claves
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}

/** SHA-256 del contenido (organigrama ordenado por id y fichas), sin metadatos. */
export function hashSnapshot(s: Pick<SnapshotMof, 'organigrama' | 'fichas'>) {
  const organigrama = [...s.organigrama]
    .map((f) => quitarVolatiles(f))
    .sort((a, b) => Number(a.id) - Number(b.id));
  const fichas: Record<string, Fila> = {};
  for (const [id, ficha] of Object.entries(s.fichas)) {
    fichas[id] = quitarVolatiles(ficha);
  }
  return createHash('sha256')
    .update(stableStringify({ organigrama, fichas }))
    .digest('hex');
}

function texto(v: unknown): string | null {
  if (typeof v === 'string') return v;
  return typeof v === 'number' ? String(v) : null;
}

function ref(fila: Fila): UnidadRef {
  return {
    id: Number(fila.id),
    codigo: texto(fila.codigo),
    nombre: texto(fila.nombre),
    sigla: texto(fila.sigla),
  };
}

function parentId(fila: Fila): number | null {
  const p = fila.parent;
  if (p == null) return null;
  if (typeof p === 'object') {
    const id = (p as { id?: unknown }).id;
    return id == null ? null : Number(id);
  }
  return Number(p);
}

function porId(organigrama: Fila[]): Map<number, Fila> {
  return new Map(organigrama.map((f) => [Number(f.id), f]));
}

/** Ficha completa de una unidad: los campos de la lista y los del detalle. */
function contenido(s: SnapshotMof, fila: Fila): Fila {
  return { ...fila, ...(s.fichas[String(fila.id)] ?? {}) };
}

/** Clave para juntar alias: `es_troncal`, `esTroncal` → `estroncal`. */
function claveCampo(campo: string): string {
  return campo.replace(/_/g, '').toLowerCase();
}

/**
 * Campos que difieren entre dos fichas, uno por campo lógico: de los alias
 * (`res_creacion` / `resCreacion`) se informa el que no lleva guion bajo.
 */
export function camposModificados(antes: Fila, despues: Fila): string[] {
  const elegido = new Map<string, string>();
  const claves = new Set([...Object.keys(antes), ...Object.keys(despues)]);
  for (const campo of claves) {
    if (CAMPOS_DERIVADOS.has(campo) || CAMPOS_VOLATILES.includes(campo)) {
      continue;
    }
    if (stableStringify(antes[campo]) === stableStringify(despues[campo])) {
      continue;
    }
    const clave = claveCampo(campo);
    const previo = elegido.get(clave);
    if (!previo || (previo.includes('_') && !campo.includes('_'))) {
      elegido.set(clave, campo);
    }
  }
  return [...elegido.values()].sort((a, b) => a.localeCompare(b));
}

function porCodigo(a: UnidadRef, b: UnidadRef): number {
  return (a.codigo ?? '').localeCompare(b.codigo ?? '', 'es', {
    numeric: true,
  });
}

/** Qué cambió de `anterior` a `nuevo`. Con `anterior` nulo, todo es alta. */
export function diffSnapshots(
  anterior: SnapshotMof | null,
  nuevo: SnapshotMof,
): ResumenCambios {
  const antes = porId(anterior?.organigrama ?? []);
  const despues = porId(nuevo.organigrama);

  const altas: UnidadRef[] = [];
  const bajas: UnidadRef[] = [];
  const movimientos: MovimientoUnidad[] = [];
  const modificaciones: ModificacionUnidad[] = [];

  const refEn = (mapa: Map<number, Fila>, id: number | null) => {
    if (id == null) return null;
    const fila = mapa.get(id);
    return fila ? ref(fila) : { id, codigo: null, nombre: null, sigla: null };
  };

  for (const [id, filaNueva] of despues) {
    const filaVieja = antes.get(id);
    if (!filaVieja) {
      altas.push(ref(filaNueva));
      continue;
    }
    const pAntes = parentId(filaVieja);
    const pDespues = parentId(filaNueva);
    if (pAntes !== pDespues) {
      movimientos.push({
        unidad: ref(filaNueva),
        parentAnterior: refEn(antes, pAntes),
        parentNuevo: refEn(despues, pDespues),
      });
    }
    const campos = camposModificados(
      contenido(anterior!, filaVieja),
      contenido(nuevo, filaNueva),
    );
    if (campos.length) modificaciones.push({ unidad: ref(filaNueva), campos });
  }
  for (const [id, filaVieja] of antes) {
    if (!despues.has(id)) bajas.push(ref(filaVieja));
  }

  altas.sort(porCodigo);
  bajas.sort(porCodigo);
  movimientos.sort((a, b) => porCodigo(a.unidad, b.unidad));
  modificaciones.sort((a, b) => porCodigo(a.unidad, b.unidad));

  return {
    altas,
    bajas,
    movimientos,
    modificaciones,
    totalCambios:
      altas.length + bajas.length + movimientos.length + modificaciones.length,
    estructural: altas.length + bajas.length + movimientos.length > 0,
  };
}

/**
 * MAYOR si el organigrama cambió de forma (altas, bajas o movimientos);
 * MENOR si solo cambió el contenido de las fichas.
 */
export function tipoCambioSugerido(r: ResumenCambios): 'MAYOR' | 'MENOR' {
  return r.estructural ? 'MAYOR' : 'MENOR';
}

export interface NumeroVersion {
  mayor: number;
  menor: number;
  numero: string;
}

/** Número de la versión siguiente. Sin versión previa siempre es 1.0. */
export function siguienteNumero(
  actual: { mayor: number; menor: number } | null,
  tipo: 'MAYOR' | 'MENOR',
): NumeroVersion {
  if (!actual) return { mayor: 1, menor: 0, numero: '1.0' };
  const mayor = tipo === 'MAYOR' ? actual.mayor + 1 : actual.mayor;
  const menor = tipo === 'MAYOR' ? 0 : actual.menor + 1;
  return { mayor, menor, numero: `${mayor}.${menor}` };
}
