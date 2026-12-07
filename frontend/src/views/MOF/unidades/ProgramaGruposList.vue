<script setup>
/**
 * Programas agrupados por tipo (`programasPorTipo` del backend), en solo
 * lectura. Lo usan los paneles "Programas" y "Programas de unidades
 * dependientes" del panel lateral de detalle.
 */
defineProps({
  /** [{ tipo, cantidad, programas: [{ id, nombre, detalle, resolucion, unidades }] }] */
  grupos: { type: Array, default: () => [] },
  /** Unidad desde la que se mira: se omite de los chips de "Programa conjunto con". */
  unidadActualId: { type: [Number, String], default: null },
});

const etiquetaUnidad = (u) => {
  const nombre = String(u?.nombre || "").trim();
  const sigla = String(u?.sigla || "").trim();
  const tieneSigla = Boolean(sigla && sigla !== "-");
  if (nombre && tieneSigla) {
    return `${nombre} (${sigla})`;
  }
  return nombre || (tieneSigla ? sigla : "");
};
</script>

<template>
  <div class="d-flex flex-column gap-3">
    <div
      v-for="grupo in grupos"
      :key="grupo.tipo"
      class="border rounded-lg pa-3 bg-slate-50"
    >
      <div class="d-flex align-center justify-space-between mb-2">
        <span class="text-caption font-weight-bold text-slate-800 text-uppercase">
          {{ grupo.tipo }}
        </span>
        <v-chip size="x-small" color="primary" variant="flat" class="font-weight-bold">
          {{ grupo.cantidad || grupo.programas?.length || 0 }}
        </v-chip>
      </div>
      <v-divider class="mb-2"></v-divider>
      <div class="d-flex flex-column gap-2">
        <div
          v-for="prog in grupo.programas"
          :key="prog.id || prog.nombre || prog.detalle"
          class="bg-white pa-2 rounded border-thin"
        >
          <div
            v-if="prog.nombre"
            class="text-caption font-weight-bold text-slate-900 line-height-1-4"
          >
            {{ prog.nombre }}
          </div>
          <div
            v-if="prog.detalle"
            class="text-caption text-slate-800 line-height-1-4"
          >
            {{ prog.detalle }}
          </div>
          <div
            v-if="prog.resolucion"
            class="d-flex align-center ga-1 mt-1 text-xxs text-medium-emphasis"
          >
            <v-icon size="12">mdi-file-document-outline</v-icon>
            <span>Resolución: {{ prog.resolucion }}</span>
          </div>
          <div
            v-if="prog.unidades && prog.unidades.length > 1"
            class="d-flex flex-wrap align-center ga-1 mt-1"
          >
            <span class="text-xxs text-medium-emphasis">Programa conjunto con:</span>
            <v-chip
              v-for="u in prog.unidades.filter((un) => String(un.id) !== String(unidadActualId))"
              :key="u.id"
              size="small"
              variant="tonal"
              color="info"
              class="font-weight-medium text-xxs chip-unidad-conjunta"
            >
              {{ etiquetaUnidad(u) }}
            </v-chip>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chip-unidad-conjunta {
  height: auto !important;
  min-height: 22px;
  padding-top: 2px;
  padding-bottom: 2px;
  white-space: normal !important;
  line-height: 1.25;
}
</style>
