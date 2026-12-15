import {
  FORMATO_SNAPSHOT,
  type SnapshotMof,
  camposModificados,
  diffSnapshots,
  hashSnapshot,
  quitarVolatiles,
  siguienteNumero,
  stableStringify,
  tipoCambioSugerido,
} from './versiones-diff';

type Unidad = {
  id: number;
  codigo: string;
  nombre: string;
  parent: number | null;
  ficha?: Record<string, unknown>;
};

function snap(unidades: Unidad[]): SnapshotMof {
  return {
    formato: FORMATO_SNAPSHOT,
    generadoEn: new Date().toISOString(),
    organigrama: unidades.map((u) => ({
      id: u.id,
      codigo: u.codigo,
      nombre: u.nombre,
      sigla: null,
      parent: u.parent,
    })),
    fichas: Object.fromEntries(
      unidades.map((u) => [
        String(u.id),
        {
          id: u.id,
          codigo: u.codigo,
          nombre: u.nombre,
          parent: u.parent != null ? { id: u.parent } : null,
          ...(u.ficha ?? {}),
        },
      ]),
    ),
  };
}

const RECTORADO: Unidad = {
  id: 1,
  codigo: '1',
  nombre: 'Rectorado',
  parent: null,
};
const DTIC: Unidad = { id: 2, codigo: '1.1', nombre: 'DTIC', parent: 1 };
const VICE: Unidad = {
  id: 3,
  codigo: '1.2',
  nombre: 'Vicerrectorado',
  parent: 1,
};

describe('stableStringify', () => {
  it('da el mismo texto sin importar el orden de las claves', () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: [3, { f: 1, e: 0 }] } })).toBe(
      stableStringify({ a: { c: [3, { e: 0, f: 1 }], d: 2 }, b: 1 }),
    );
  });

  it('ignora claves undefined y serializa fechas como ISO', () => {
    const d = new Date('2026-01-02T03:04:05.000Z');
    expect(stableStringify({ a: undefined, b: d })).toBe(
      '{"b":"2026-01-02T03:04:05.000Z"}',
    );
  });
});

describe('hashSnapshot', () => {
  it('no depende del orden del organigrama ni de generadoEn', () => {
    const a = snap([RECTORADO, DTIC]);
    const b = snap([DTIC, RECTORADO]);
    b.generadoEn = '2000-01-01T00:00:00.000Z';
    expect(hashSnapshot(a)).toBe(hashSnapshot(b));
  });

  it('no depende de los contadores de uso', () => {
    const a = snap([RECTORADO]);
    const b = snap([RECTORADO]);
    b.organigrama[0].vistasCount = 99;
    b.fichas['1'].descargasCount = 7;
    expect(hashSnapshot(a)).toBe(hashSnapshot(b));
  });

  it('cambia si cambia el contenido', () => {
    const a = snap([RECTORADO]);
    const b = snap([{ ...RECTORADO, ficha: { objetivo: 'Nuevo' } }]);
    expect(hashSnapshot(a)).not.toBe(hashSnapshot(b));
  });
});

describe('quitarVolatiles', () => {
  it('quita vistasCount y descargasCount sin tocar el original', () => {
    const fila = { id: 1, vistasCount: 3, descargasCount: 4 };
    expect(quitarVolatiles(fila)).toEqual({ id: 1 });
    expect(fila.vistasCount).toBe(3);
  });
});

describe('camposModificados', () => {
  it('informa un solo nombre por campo, el que no lleva guion bajo', () => {
    expect(
      camposModificados(
        { res_creacion: 'A', resCreacion: 'A', es_troncal: false },
        { res_creacion: 'B', resCreacion: 'B', es_troncal: true },
      ),
    ).toEqual(['es_troncal', 'resCreacion']);
  });

  it('ignora campos derivados de otras unidades y contadores', () => {
    expect(
      camposModificados(
        { hijasLineales: [], parent: { id: 1 }, vistasCount: 1 },
        { hijasLineales: [{ id: 9 }], parent: { id: 2 }, vistasCount: 5 },
      ),
    ).toEqual([]);
  });

  it('compara listas y objetos por contenido', () => {
    expect(
      camposModificados(
        { funciones: [{ funcion: 'a' }] },
        { funciones: [{ funcion: 'a' }, { funcion: 'b' }] },
      ),
    ).toEqual(['funciones']);
    expect(
      camposModificados({ x: { a: 1, b: 2 } }, { x: { b: 2, a: 1 } }),
    ).toEqual([]);
  });

  it('detecta campos que aparecen o desaparecen', () => {
    expect(camposModificados({}, { objetivo: 'x' })).toEqual(['objetivo']);
  });
});

describe('diffSnapshots', () => {
  it('sin versión anterior, todo es alta', () => {
    const r = diffSnapshots(null, snap([RECTORADO, DTIC]));
    expect(r.altas.map((u) => u.id)).toEqual([1, 2]);
    expect(r.totalCambios).toBe(2);
    expect(r.estructural).toBe(true);
  });

  it('sin cambios devuelve un resumen vacío', () => {
    const r = diffSnapshots(snap([RECTORADO, DTIC]), snap([RECTORADO, DTIC]));
    expect(r).toEqual({
      altas: [],
      bajas: [],
      movimientos: [],
      modificaciones: [],
      totalCambios: 0,
      estructural: false,
    });
  });

  it('detecta altas y bajas', () => {
    const r = diffSnapshots(snap([RECTORADO, DTIC]), snap([RECTORADO, VICE]));
    expect(r.altas).toEqual([
      { id: 3, codigo: '1.2', nombre: 'Vicerrectorado', sigla: null },
    ]);
    expect(r.bajas.map((u) => u.id)).toEqual([2]);
    expect(r.estructural).toBe(true);
  });

  it('detecta movimientos con el padre anterior y el nuevo', () => {
    const r = diffSnapshots(
      snap([RECTORADO, DTIC, VICE]),
      snap([RECTORADO, { ...DTIC, parent: 3 }, VICE]),
    );
    expect(r.movimientos).toEqual([
      {
        unidad: { id: 2, codigo: '1.1', nombre: 'DTIC', sigla: null },
        parentAnterior: {
          id: 1,
          codigo: '1',
          nombre: 'Rectorado',
          sigla: null,
        },
        parentNuevo: {
          id: 3,
          codigo: '1.2',
          nombre: 'Vicerrectorado',
          sigla: null,
        },
      },
    ]);
    // Moverse no es "modificar la ficha": `parent` es un campo derivado.
    expect(r.modificaciones).toEqual([]);
    expect(r.estructural).toBe(true);
  });

  it('detecta cambios de contenido sin marcarlos estructurales', () => {
    const r = diffSnapshots(
      snap([RECTORADO, { ...DTIC, ficha: { funciones: ['a'] } }]),
      snap([
        RECTORADO,
        { ...DTIC, nombre: 'DTIC UMSA', ficha: { funciones: ['a', 'b'] } },
      ]),
    );
    expect(r.modificaciones).toEqual([
      {
        unidad: { id: 2, codigo: '1.1', nombre: 'DTIC UMSA', sigla: null },
        campos: ['funciones', 'nombre'],
      },
    ]);
    expect(r.estructural).toBe(false);
    expect(r.totalCambios).toBe(1);
  });

  it('ordena por código con orden numérico', () => {
    const u = (id: number, codigo: string): Unidad => ({
      id,
      codigo,
      nombre: codigo,
      parent: null,
    });
    const r = diffSnapshots(snap([]), snap([u(1, '1.10'), u(2, '1.2')]));
    expect(r.altas.map((a) => a.codigo)).toEqual(['1.2', '1.10']);
  });

  it('un padre que ya no existe queda como referencia sin datos', () => {
    const r = diffSnapshots(
      snap([RECTORADO, DTIC]),
      snap([{ ...DTIC, parent: null }]),
    );
    expect(r.movimientos[0].parentAnterior).toEqual({
      id: 1,
      codigo: '1',
      nombre: 'Rectorado',
      sigla: null,
    });
    expect(r.movimientos[0].parentNuevo).toBeNull();
    expect(r.bajas.map((b) => b.id)).toEqual([1]);
  });
});

describe('tipoCambioSugerido', () => {
  it('MAYOR si hay cambios estructurales, MENOR si no', () => {
    const base = diffSnapshots(snap([RECTORADO]), snap([RECTORADO]));
    expect(tipoCambioSugerido({ ...base, estructural: true })).toBe('MAYOR');
    expect(tipoCambioSugerido(base)).toBe('MENOR');
  });
});

describe('siguienteNumero', () => {
  it('la primera versión es la 1.0', () => {
    expect(siguienteNumero(null, 'MENOR')).toEqual({
      mayor: 1,
      menor: 0,
      numero: '1.0',
    });
  });

  it('MAYOR sube el primer número y reinicia el segundo', () => {
    expect(siguienteNumero({ mayor: 1, menor: 3 }, 'MAYOR').numero).toBe('2.0');
  });

  it('MENOR sube el segundo número', () => {
    expect(siguienteNumero({ mayor: 2, menor: 0 }, 'MENOR').numero).toBe('2.1');
    expect(siguienteNumero({ mayor: 2, menor: 9 }, 'MENOR').numero).toBe(
      '2.10',
    );
  });
});
