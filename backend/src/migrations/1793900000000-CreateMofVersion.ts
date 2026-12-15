import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Versionado del MOF.
 *
 * - `mof_version`: una fila por versión aprobada (número, resolución HCU,
 *   estado). Solo una puede estar VIGENTE a la vez (índice único parcial).
 * - `mof_version_snapshot`: el organigrama y las fichas tal como estaban al
 *   aprobar la versión. Va en tabla aparte para que listar versiones no
 *   arrastre el jsonb completo.
 */
export class CreateMofVersion1793900000000 implements MigrationInterface {
  name = 'CreateMofVersion1793900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "mof_version" (
        "id" bigserial NOT NULL,
        "numero" varchar(16) NOT NULL,
        "mayor" integer NOT NULL,
        "menor" integer NOT NULL,
        "tipo_cambio" varchar(8) NOT NULL,
        "estado" varchar(16) NOT NULL,
        "resolucion_hcu" text NOT NULL,
        "fecha_aprobacion" date NOT NULL,
        "observaciones" text,
        "resumen_cambios" jsonb,
        "total_unidades" integer NOT NULL DEFAULT 0,
        "hash" char(64) NOT NULL,
        "aprobado_by" bigint,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_mof_version" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_mof_version_mayor_menor" UNIQUE ("mayor", "menor"),
        CONSTRAINT "CHK_mof_version_estado" CHECK ("estado" IN ('VIGENTE', 'HISTORICA')),
        CONSTRAINT "CHK_mof_version_tipo" CHECK ("tipo_cambio" IN ('INICIAL', 'MAYOR', 'MENOR')),
        CONSTRAINT "FK_mof_version_aprobado_by" FOREIGN KEY ("aprobado_by")
          REFERENCES "usuario"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_mof_version_unica_vigente" ON "mof_version" ("estado") WHERE "estado" = 'VIGENTE'`,
    );

    await queryRunner.query(`
      CREATE TABLE "mof_version_snapshot" (
        "version_id" bigint NOT NULL,
        "snapshot" jsonb NOT NULL,
        CONSTRAINT "PK_mof_version_snapshot" PRIMARY KEY ("version_id"),
        CONSTRAINT "FK_mof_version_snapshot_version" FOREIGN KEY ("version_id")
          REFERENCES "mof_version"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "mof_version_snapshot"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "mof_version"`);
  }
}
