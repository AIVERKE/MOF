import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Unidad } from './entities/unidad.entity';
import { UnidadFuncion } from './entities/unidad-funcion.entity';
import { UnidadRelacionExterna } from './entities/unidad-relacion-externa.entity';
import { UnidadRelacionInterna } from './entities/unidad-relacion-interna.entity';
import { UnidadCoordinacionInterna } from './entities/unidad-coordinacion-interna.entity';
import { UnidadDependenciaFuncional } from './entities/unidad-dependencia-funcional.entity';
import { UnidadJerarquiaHist } from './entities/unidad-jerarquia-hist.entity';
import { UnidadInventario } from './entities/unidad-inventario.entity';
import { UnidadSia } from './entities/unidad-sia.entity';
import { Programa } from './entities/programa.entity';
import { ProgramaUnidad } from './entities/programa-unidad.entity';
import { TipoPrograma } from './entities/tipo-programa.entity';
import { CatalogosModule } from '../catalogos/catalogos.module';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UnidadesService } from './unidades.service';
import { UnidadPdfService } from './unidad-pdf.service';
import { MofUnidadesController } from './mof-unidades.controller';
import { CatalogoTipo } from '../catalogos/entities/catalogo-tipo.entity';
import { CatalogoNivel } from '../catalogos/entities/catalogo-nivel.entity';
import { CatalogoRelacion } from '../catalogos/entities/catalogo-relacion.entity';
import { TipoUnidad } from '../catalogos/entities/tipo-unidad.entity';
import { MofConfig } from './entities/mof-config.entity';
import { MofVersion } from '../versiones/entities/mof-version.entity';

@Module({
  imports: [
    AuthModule,
    CatalogosModule,
    TypeOrmModule.forFeature([
      Unidad,
      UnidadFuncion,
      UnidadRelacionExterna,
      UnidadRelacionInterna,
      UnidadCoordinacionInterna,
      UnidadDependenciaFuncional,
      UnidadJerarquiaHist,
      UnidadInventario,
      UnidadSia,
      Programa,
      ProgramaUnidad,
      TipoPrograma,
      CatalogoTipo,
      CatalogoNivel,
      CatalogoRelacion,
      TipoUnidad,
      MofConfig,
      // Solo lectura: el PDF muestra la versión vigente en el encabezado.
      MofVersion,
    ]),
  ],
  controllers: [MofUnidadesController],
  providers: [UnidadesService, UnidadPdfService, RolesGuard],
  exports: [TypeOrmModule, UnidadesService, UnidadPdfService],
})
export class UnidadesModule {}
