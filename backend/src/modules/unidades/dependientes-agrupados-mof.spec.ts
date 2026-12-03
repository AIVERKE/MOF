import {
  agruparDependientesMof,
  esClaseMof,
  normalizarClase,
} from './dependientes-agrupados-mof';
import { nombresUnidadesMof } from './unidad-pdf-texto';

/** Hijas lineales del Vicerrectorado (44) en la base, en orden de código. */
const vicerrectorado = [
  { id: 78, nombre: 'SECRETARÍA ACADÉMICA', clase: 'SECRETARIAS' },
  {
    id: 56,
    nombre: 'FA - FACULTAD DE AGRONOMÍA - DECANATO',
    clase: 'DECANATOS',
  },
  { id: 141, nombre: 'DEPARTAMENTO DE INVESTIGACIÓN', clase: 'DEPARTAMENTOS' },
  { id: 57, nombre: 'FACULTAD DE ARQUITECTURA - DECANATO', clase: 'DECANATOS' },
  { id: 215, nombre: 'DIVISIÓN BIBLIOTECA CENTRAL', clase: 'DIVISIONES' },
  {
    id: 70,
    nombre: 'FMENTM - FACULTAD DE MEDICINA - DECANATO',
    clase: 'Decanatos',
  },
  { id: 217, nombre: 'CEPIES', clase: null },
];

describe('agruparDependientesMof (I/J/K del PDF)', () => {
  it('junta los Decanatos en "Facultades" al final y conserva el orden del resto', () => {
    const { items, agrupadas } = agruparDependientesMof(vicerrectorado);
    expect(items.map((i) => i.nombre)).toEqual([
      'SECRETARÍA ACADÉMICA',
      'DEPARTAMENTO DE INVESTIGACIÓN',
      'DIVISIÓN BIBLIOTECA CENTRAL',
      'CEPIES',
      'Facultades',
    ]);
    expect(agrupadas).toEqual({ DECANATOS: [56, 57, 70] });
  });

  it('un solo Decanato se lista por su nombre', () => {
    const hijas = vicerrectorado.filter((h) => h.id !== 57 && h.id !== 70);
    const { items, agrupadas } = agruparDependientesMof(hijas);
    expect(items).toEqual(hijas);
    expect(agrupadas).toEqual({});
  });

  it('no confunde Vicedecanatos con Decanatos', () => {
    const { items, agrupadas } = agruparDependientesMof([
      { id: 80, nombre: 'FMENTM - VICEDECANATO', clase: 'VICEDECANATOS' },
      { id: 84, nombre: 'FI - VICEDECANATO', clase: 'Vicedecanatos ' },
      { id: 221, nombre: 'CENTRO DE SEGUIMIENTO', clase: 'CENTROS' },
    ]);
    expect(items.map((i) => i.nombre)).toEqual([
      'CENTRO DE SEGUIMIENTO',
      'Vicedecanatos',
    ]);
    expect(agrupadas).toEqual({ VICEDECANATOS: [80, 84] });
  });

  it('las demás clases (Carreras de un Decanato) no se agrupan', () => {
    const carreras = [1, 2, 3].map((id) => ({
      id,
      nombre: `CARRERA ${id}`,
      clase: 'CARRERAS',
    }));
    expect(agruparDependientesMof(carreras).items).toEqual(carreras);
  });

  it('normaliza acentos, mayúsculas y espacios de la clase', () => {
    expect(normalizarClase('  Vicedécanatos ')).toBe('VICEDECANATOS');
    expect(esClaseMof('decanatos', 'DECANATOS')).toBe(true);
    expect(esClaseMof('VICEDECANATOS', 'DECANATOS')).toBe(false);
    expect(esClaseMof(null, 'DECANATOS')).toBe(false);
  });

  it('el formato de nombres del PDF deja las etiquetas tal cual', () => {
    expect(nombresUnidadesMof(['Facultades', 'Vicedecanatos'])).toEqual([
      'Facultades',
      'Vicedecanatos',
    ]);
  });
});
