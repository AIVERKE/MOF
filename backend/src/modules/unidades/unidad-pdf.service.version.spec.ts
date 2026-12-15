import PDFDocument from 'pdfkit';
import type { Repository } from 'typeorm';
import { UnidadPdfService, type UnidadPdfDetail } from './unidad-pdf.service';
import type { MofVersion } from '../versiones/entities/mof-version.entity';

/** Renderizar con fuentes embebidas es lento cuando corren varias suites a la vez. */
jest.setTimeout(30_000);

/** Encabezado del PDF: la celda derecha muestra la versión vigente del MOF. */
describe('UnidadPdfService: versión del MOF en el encabezado', () => {
  const detail: UnidadPdfDetail = {
    id: 1,
    codigo: '1.1',
    nombre: 'Departamento de Tecnologías de Información',
  };

  /** Lo que devuelve el repo falso en cada prueba (un Error = la consulta falla). */
  let respuesta: Partial<MofVersion> | null | Error;
  const findOne = jest.fn(() =>
    respuesta instanceof Error
      ? Promise.reject(respuesta)
      : Promise.resolve(respuesta),
  );
  // Una sola instancia: el constructor carga y analiza las fuentes.
  const service = new UnidadPdfService({
    findOne,
  } as unknown as Repository<MofVersion>);

  let textos: string[];
  let spy: jest.SpyInstance;

  beforeEach(() => {
    respuesta = null;
    findOne.mockClear();
    textos = [];
    const proto = PDFDocument.prototype as unknown as {
      text: (...args: unknown[]) => unknown;
    };
    const real = proto.text;
    spy = jest.spyOn(proto, 'text').mockImplementation(function (
      this: unknown,
      ...args: unknown[]
    ) {
      if (typeof args[0] === 'string') textos.push(args[0]);
      return real.apply(this, args);
    });
  });

  afterEach(() => spy.mockRestore());

  it('con versión vigente muestra su número y su resolución HCU', async () => {
    respuesta = { numero: '2.1', resolucionHcu: 'Res. HCU N° 45/2026' };
    await service.buildUnidadPdf(detail);
    expect(findOne.mock.calls).toEqual([[{ where: { estado: 'VIGENTE' } }]]);
    expect(textos).toContain('Versión 2.1');
    expect(textos).toContain('Res. HCU N° 45/2026');
    expect(textos).not.toContain('Versión');
  });

  it('sin versión vigente deja los textos de plantilla', async () => {
    await service.buildUnidadPdf(detail);
    expect(textos).toContain('Versión');
    expect(textos).toContain('RESOLUCIÓN HCU\nQUE APRUEBA EL MOF');
  });

  it('si falla la consulta, el PDF sale igual con la plantilla', async () => {
    respuesta = new Error('db caída');
    const pdf = await service.buildUnidadPdf(detail);
    expect(pdf.toString('latin1').startsWith('%PDF-')).toBe(true);
    expect(textos).toContain('Versión');
  });

  it('una versión explícita en el detalle tiene prioridad', async () => {
    respuesta = { numero: '9.9', resolucionHcu: 'X' };
    await service.buildUnidadPdf({
      ...detail,
      versionMof: { numero: '1.0', resolucionHcu: 'Res. 1' },
    });
    expect(findOne).toHaveBeenCalledTimes(0);
    expect(textos).toContain('Versión 1.0');
  });

  it('versionMof: null fuerza la plantilla', async () => {
    respuesta = { numero: '3.0', resolucionHcu: 'X' };
    await service.buildUnidadPdf({ ...detail, versionMof: null });
    expect(textos).toContain('Versión');
  });

  it('sin repositorio (p. ej. fuera de Nest) usa la plantilla', async () => {
    await new UnidadPdfService().buildUnidadPdf(detail);
    expect(textos).toContain('Versión');
  });

  it('una resolución muy larga no rompe el encabezado', async () => {
    respuesta = {
      numero: '1.0',
      resolucionHcu: 'Resolución del Honorable Consejo Universitario '.repeat(
        20,
      ),
    };
    const pdf = await service.buildUnidadPdf(detail);
    expect(pdf.toString('latin1').startsWith('%PDF-')).toBe(true);
  });
});
