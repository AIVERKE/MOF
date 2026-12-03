import { UnidadesService } from './unidades.service';

type Hija = {
  id: number;
  codigo?: string;
  nombre: string;
  sigla?: string | null;
  clase: string | null;
};

type HijaBd = {
  id: string;
  codigo: string;
  nombre: string;
  sigla: string | null;
  parentId: string;
  tipoUnidad: { descripcion: string };
};

/**
 * Servicio con los repos mínimos que usa `findEntityForPdf`:
 * - `mapDetail` devuelve las hijas indicadas;
 * - `unidadRepo.query` da los descendientes lineales (filtro de la J);
 * - `unidadRepo.find` da las hijas de los Decanatos agrupados.
 */
function buildService(opts: {
  id: number;
  hijasLineales: Hija[];
  hijasFuncionales?: Hija[];
  descendientes?: number[];
  hijasDeDecanatos?: HijaBd[];
}) {
  const unidadRepo = {
    findOne: jest.fn(() =>
      Promise.resolve({ id: String(opts.id), nombre: 'X', parentId: null }),
    ),
    query: jest.fn(() =>
      Promise.resolve(
        (opts.descendientes ?? []).map((id) => ({ id: String(id) })),
      ),
    ),
    find: jest.fn(() => Promise.resolve(opts.hijasDeDecanatos ?? [])),
  };
  const service = Object.create(UnidadesService.prototype) as UnidadesService;
  Object.assign(service, {
    unidadRepo,
    mapDetail: jest.fn(() =>
      Promise.resolve({
        id: opts.id,
        hijasLineales: opts.hijasLineales,
        hijasFuncionales: opts.hijasFuncionales ?? [],
        relacionesInternas: [],
      }),
    ),
    facultadDeUnidad: jest.fn(() => Promise.resolve('ADMINISTRACIÓN CENTRAL')),
  });
  return { service, unidadRepo };
}

const nombres = (items: { nombre?: string | null }[]) =>
  items.map((i) => i.nombre);

const vicedecanato = (id: number, parentId: number): HijaBd => ({
  id: String(id),
  codigo: `VIDEC.${id}`,
  nombre: `F${id} - VICEDECANATO`,
  sigla: null,
  parentId: String(parentId),
  tipoUnidad: { descripcion: 'VICEDECANATOS' },
});

describe('UnidadesService.findEntityForPdf: Facultades y Vicedecanatos', () => {
  it('Vicerrectorado: I termina en "Facultades" y la J dice "Vicedecanatos"', async () => {
    const { service, unidadRepo } = buildService({
      id: 44,
      hijasLineales: [
        { id: 78, nombre: 'SECRETARÍA ACADÉMICA', clase: 'SECRETARIAS' },
        {
          id: 70,
          nombre: 'FACULTAD DE MEDICINA - DECANATO',
          clase: 'DECANATOS',
        },
        {
          id: 141,
          nombre: 'DEPARTAMENTO DE INVESTIGACIÓN',
          clase: 'DEPARTAMENTOS',
        },
        {
          id: 83,
          nombre: 'FACULTAD DE INGENIERÍA - DECANATO',
          clase: 'DECANATOS',
        },
      ],
      // Registradas en la base: las hijas del Vicerrectorado y una nieta.
      hijasFuncionales: [
        { id: 78, nombre: 'SECRETARÍA ACADÉMICA', clase: 'SECRETARIAS' },
        {
          id: 250,
          nombre: 'CARRERA DE INGENIERÍA ELÉCTRICA',
          clase: 'CARRERAS',
        },
      ],
      descendientes: [78, 70, 141, 83, 80, 84, 222, 250],
      hijasDeDecanatos: [
        vicedecanato(80, 70),
        {
          ...vicedecanato(222, 70),
          nombre: 'UNIDAD DE ADMINISTRACIÓN DESCONCENTRADA',
          tipoUnidad: { descripcion: 'UNIDADES' },
        },
        vicedecanato(84, 83),
      ],
    });

    const detail = await service.findEntityForPdf(44);

    expect(nombres(detail.hijasLineales)).toEqual([
      'SECRETARÍA ACADÉMICA',
      'DEPARTAMENTO DE INVESTIGACIÓN',
      'Facultades',
    ]);
    expect(nombres(detail.hijasFuncionales)).toEqual(['Vicedecanatos']);
    expect(unidadRepo.find).toHaveBeenCalledTimes(1);
  });

  it('Decanato: su Vicedecanato sigue en la I por nombre y la J queda vacía', async () => {
    const { service, unidadRepo } = buildService({
      id: 70,
      hijasLineales: [
        { id: 80, nombre: 'FMENTM - VICEDECANATO', clase: 'VICEDECANATOS' },
        { id: 221, nombre: 'CENTRO DE SEGUIMIENTO', clase: 'CENTROS' },
      ],
      hijasFuncionales: [
        { id: 80, nombre: 'FMENTM - VICEDECANATO', clase: 'VICEDECANATOS' },
        { id: 221, nombre: 'CENTRO DE SEGUIMIENTO', clase: 'CENTROS' },
      ],
      descendientes: [80, 221],
    });

    const detail = await service.findEntityForPdf(70);

    expect(nombres(detail.hijasLineales)).toEqual([
      'FMENTM - VICEDECANATO',
      'CENTRO DE SEGUIMIENTO',
    ]);
    expect(detail.hijasFuncionales).toEqual([]);
    expect(unidadRepo.find).not.toHaveBeenCalled();
  });
});
