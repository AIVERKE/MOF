import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditoriaService } from './auditoria.service';
import { VersionesController } from './versiones.controller';
import { MofVersionesController } from './mof-versiones.controller';
import { AuthModule } from '../auth/auth.module';
import { UnidadesModule } from '../unidades/unidades.module';
import { RolesGuard } from '../auth/guards/roles.guard';
import { VersionesService } from './versiones.service';
import { AuditoriaCambio } from './entities/auditoria-cambio.entity';
import { MofVersion } from './entities/mof-version.entity';
import { MofVersionSnapshot } from './entities/mof-version-snapshot.entity';

@Module({
  imports: [
    AuthModule,
    UnidadesModule,
    TypeOrmModule.forFeature([AuditoriaCambio, MofVersion, MofVersionSnapshot]),
  ],
  controllers: [VersionesController, MofVersionesController],
  providers: [AuditoriaService, VersionesService, RolesGuard],
  exports: [AuditoriaService, VersionesService, TypeOrmModule],
})
export class VersionesModule {}
