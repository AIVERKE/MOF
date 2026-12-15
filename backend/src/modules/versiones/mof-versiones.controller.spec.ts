import { Reflector } from '@nestjs/core';
import { MofVersionesController } from './mof-versiones.controller';
import { VersionesService } from './versiones.service';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import type { Request } from 'express';

function crear() {
  const service = {
    listar: jest.fn(() => Promise.resolve([{ id: 1 }])),
    vigente: jest.fn(() => Promise.resolve(null)),
    cambiosPendientes: jest.fn(() => Promise.resolve({ hayCambios: true })),
    aprobar: jest.fn(() => Promise.resolve({ id: 2, numero: '1.1' })),
    obtener: jest.fn(() => Promise.resolve({ id: 1 })),
    organigrama: jest.fn(() => Promise.resolve([])),
    ficha: jest.fn(() => Promise.resolve({ id: 5 })),
    comparar: jest.fn(() => Promise.resolve({ totalCambios: 0 })),
  };
  const controller = new MofVersionesController(
    service as unknown as VersionesService,
  );
  return { controller, service };
}

describe('MofVersionesController', () => {
  it('envuelve las respuestas en ResultResponse', async () => {
    const { controller } = crear();
    const r = await controller.listar();
    expect(r.status).toBe(true);
    expect(r.data).toEqual([{ id: 1 }]);
    expect((await controller.vigente()).data).toBeNull();
  });

  it('aprobar pasa el usuario autenticado', async () => {
    const { controller, service } = crear();
    const dto = { resolucionHcu: 'R' };
    const r = await controller.aprobar(
      { user: { userId: '9' } } as unknown as Request,
      dto,
    );
    expect(service.aprobar).toHaveBeenCalledWith(dto, '9');
    expect(r.data).toEqual({ id: 2, numero: '1.1' });
  });

  it('aprobar sin usuario en la request pasa null', async () => {
    const { controller, service } = crear();
    await controller.aprobar({} as Request, { resolucionHcu: 'R' });
    expect(service.aprobar).toHaveBeenCalledWith({ resolucionHcu: 'R' }, null);
  });

  it('delegan los parámetros de ruta', async () => {
    const { controller, service } = crear();
    await controller.ficha(1, 5);
    await controller.comparar(1, 2);
    await controller.organigrama(3);
    expect(service.ficha.mock.calls).toEqual([[1, 5]]);
    expect(service.comparar.mock.calls).toEqual([[1, 2]]);
    expect(service.organigrama.mock.calls).toEqual([[3]]);
  });

  it('solo ADMIN aprueba; ADMIN y OPERADOR ven los cambios pendientes', () => {
    const reflector = new Reflector();
    const roles = (metodo: keyof MofVersionesController): unknown => {
      const handler = Object.getOwnPropertyDescriptor(
        MofVersionesController.prototype,
        metodo,
      )?.value as (...args: unknown[]) => unknown;
      return reflector.get(ROLES_KEY, handler);
    };
    expect(roles('aprobar')).toEqual(['ADMIN']);
    expect(roles('cambiosPendientes')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('listar')).toBeUndefined();
  });
});
