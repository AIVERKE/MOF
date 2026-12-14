<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useTheme } from "vuetify";
import { useAllUnidadesMofStore } from "@/stores/unidades_mof";
import { useAllClasesMofStore } from "@/stores/clases_mof";
import { useAllNivelesMofStore } from "@/stores/niveles_mof";
import { useAllTiposMofStore } from "@/stores/tipos_mof";
import { useAllRelacionesMofStore } from "@/stores/relaciones_mof";
import { getClaseColor, toBoolean, getContrastingTextColor, getCleanSigla } from "@/utils/mofHelpers";
import { useMofResolvers } from "@/composables/useMofResolvers";
import { getHighchartsBaseOptions } from "@/utils/chartHelpers";
import { useAccessibilityStore } from "@/stores/accessibility";
import { usePrefetchCatalogs } from "@/composables/usePrefetchCatalogs";
import MofReportMenu from "./common/MofReportMenu.vue";
import { exportDashboardEjecutivoPdf, exportToCsv } from "@/utils/mofReport";
import { hints } from "@/config/hints";
import { useSnackbar } from "@/composables/useSnackbar";

const { mostrar } = useSnackbar();

const theme = useTheme();
const isDark = computed(() => theme.global.current.value.dark);
const accessibilityStore = useAccessibilityStore();
const isColorblind = computed(() => accessibilityStore.colorblindMode);
const showInfoAlert = ref(true);

import { useResponsiveTable } from "@/composables/useResponsiveTable";
const { isCardView, toggleCardView, smAndDown } = useResponsiveTable();

const unidadesStore = useAllUnidadesMofStore();
const clasesStore = useAllClasesMofStore();
const nivelesStore = useAllNivelesMofStore();
const tiposStore = useAllTiposMofStore();
const relacionesStore = useAllRelacionesMofStore();

const { prefetchCatalogs } = usePrefetchCatalogs({
  clasesStore,
  nivelesStore,
  tiposStore,
  relacionesStore,
});

const {
  resolveNivel,
  resolveTipo,
  resolveRelacion,
  resolveClase,
  resolveClaseColor,
  checkOficial: isUnidadOficialCheck,
} = useMofResolvers(clasesStore, nivelesStore, tiposStore, relacionesStore);

const loading = ref(true);
const dashboardData = ref(null);

// Estados para Filtros
const filtroClase = ref(null);
const filtroNivel = ref(null);
const filtroTipo = ref(null);
const filtroRelacion = ref(null);

// Estado para el tipo de gráfico por cada tarjeta (column o pie)
const chartTypes = ref({
  clase: "column",
  nivel: "column",
  tipo: "column",
  relacion: "column",
});

// Métricas de Uso por Nodo (buscador independiente por unidad)
const selectedUnidadMetricaId = ref(null);
const busquedaUnidadMetrica = ref("");
const unidadMetricaDetalle = ref(null);
const loadingUnidadMetrica = ref(false);
const errorUnidadMetrica = ref(false);
const metricasChartType = ref("column");
let metricasRequestSeq = 0;

const normalizeTextoBusqueda = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const filtrarUnidadMetrica = (value, query, item) => {
  const q = normalizeTextoBusqueda(query);
  if (!q) return true;
  const raw = item?.raw || item || {};
  const searchable = normalizeTextoBusqueda(
    `${raw.nombre || ""} ${raw.sigla || ""} ${raw.codigo || ""} ${raw.clase || ""} ${value || ""}`,
  );
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((token) => searchable.includes(token));
};

const listaUnidadesMetricas = computed(() => {
  return (unidadesStore.unidades || []).map((u) => {
    const nombre = u.nombre || u.denominacion || `Unidad #${u.id}`;
    const sigla = getCleanSigla(u.sigla, u.codigo);
    const codigo = u.codigo || "";
    const parts = [nombre];
    if (sigla && sigla !== "-") parts.push(`(${sigla})`);
    if (codigo) parts.push(`- ${codigo}`);
    return {
      id: u.id,
      nombre,
      sigla,
      codigo,
      clase: resolveClase(u.clase),
      title: parts.join(" "),
    };
  });
});

const cargarMetricasUnidad = async (unidadId) => {
  const reqId = ++metricasRequestSeq;
  errorUnidadMetrica.value = false;

  if (!unidadId) {
    unidadMetricaDetalle.value = null;
    loadingUnidadMetrica.value = false;
    return;
  }

  loadingUnidadMetrica.value = true;
  try {
    const detalle = await unidadesStore.getUnidadById(unidadId);
    if (reqId !== metricasRequestSeq) return;
    if (detalle) {
      unidadMetricaDetalle.value = detalle;
    } else {
      unidadMetricaDetalle.value = null;
      errorUnidadMetrica.value = true;
    }
  } catch (err) {
    console.error("Error al cargar métricas de la unidad:", err);
    if (reqId !== metricasRequestSeq) return;
    unidadMetricaDetalle.value = null;
    errorUnidadMetrica.value = true;
    mostrar(err?.message || "No se pudieron cargar las métricas de la unidad", "error");
  } finally {
    if (reqId === metricasRequestSeq) {
      loadingUnidadMetrica.value = false;
    }
  }
};

watch(selectedUnidadMetricaId, (newId) => {
  cargarMetricasUnidad(newId).catch((err) => {
    console.error("Error inesperado al consultar métricas de la unidad:", err);
    loadingUnidadMetrica.value = false;
    errorUnidadMetrica.value = true;
    mostrar(err?.message || "No se pudieron cargar las métricas de la unidad", "error");
  });
});

const metricasUnidadValores = computed(() => {
  const d = unidadMetricaDetalle.value;
  if (!d) return { vistas: 0, descargas: 0, total: 0 };
  const vistas = Number(d.vistasCount ?? d.vistas_count ?? 0);
  const descargas = Number(d.descargasCount ?? d.descargas_count ?? 0);
  return {
    vistas,
    descargas,
    total: vistas + descargas,
  };
});

const metricasUsoChartOptions = computed(() => {
  const { vistas, descargas } = metricasUnidadValores.value;
  const type = metricasChartType.value;
  const vistasColor = isColorblind.value ? "#0072B2" : "#0288D1";
  const descargasColor = isColorblind.value ? "#009E73" : "#00897B";

  const data = [
    {
      name: "Aperturas de la Ficha Técnica",
      y: vistas,
      color: vistasColor,
    },
    {
      name: "Descargas del Reporte PDF",
      y: descargas,
      color: descargasColor,
    },
  ];

  const baseOptions = getHighchartsBaseOptions(
    isDark,
    {
      chart: {
        type,
        height: 320,
      },
      tooltip: {
        headerFormat: '<span style="font-size:11px;font-weight:bold">{point.key}</span><br>',
        pointFormat:
          type === "pie"
            ? '<span style="color:{point.color}">\u25CF</span> <b>{point.y}</b> registros ({point.percentage:.1f}%)'
            : '<span style="color:{point.color}">\u25CF</span> <b>{point.y}</b> registros',
      },
    },
    isColorblind,
  );
  const { textColor, labelColor, gridLineColor, lineColor } = baseOptions._colors;

  if (type === "column") {
    return {
      ...baseOptions,
      xAxis: {
        categories: data.map((d) => d.name),
        labels: { style: { fontSize: "11px", fontWeight: "bold", color: textColor } },
        lineColor,
        tickColor: lineColor,
      },
      yAxis: {
        title: { text: "Cantidad", style: { color: textColor } },
        labels: { style: { color: labelColor } },
        gridLineColor,
        allowDecimals: false,
        min: 0,
      },
      plotOptions: {
        column: {
          colorByPoint: true,
          borderRadius: 6,
          maxPointWidth: 96,
          dataLabels: {
            enabled: true,
            format: "{point.y}",
            style: { fontSize: "12px", fontWeight: "bold", color: textColor, textOutline: "none" },
          },
        },
      },
      series: [
        {
          name: "Métricas de Uso",
          data: data.map((d) => ({ y: d.y, color: d.color })),
          showInLegend: false,
        },
      ],
    };
  }

  return {
    ...baseOptions,
    plotOptions: {
      pie: {
        allowPointSelect: true,
        cursor: "pointer",
        dataLabels: {
          enabled: true,
          format: "<b>{point.name}</b>: {point.y} ({point.percentage:.1f}%)",
          style: { fontSize: "11px", color: textColor, textOutline: "none" },
        },
        showInLegend: true,
      },
    },
    series: [
      {
        name: "Métricas de Uso",
        colorByPoint: true,
        data,
      },
    ],
  };
});

const cargarDashboard = async () => {
  const filters = {};
  if (filtroClase.value) filters.clase = filtroClase.value;
  if (filtroNivel.value) filters.nivel = filtroNivel.value;
  if (filtroTipo.value) filters.tipo = filtroTipo.value;
  if (filtroRelacion.value) filters.relacion = filtroRelacion.value;

  try {
    const data = await unidadesStore.getDashboardStats(filters);
    if (data) {
      dashboardData.value = data;
    } else if (unidadesStore.error) {
      mostrar(unidadesStore.error, "error");
    }
  } catch (err) {
    console.error("Error al cargar los indicadores del reporte ejecutivo:", err);
    mostrar(
      err?.message || "No se pudieron cargar los indicadores del reporte ejecutivo",
      "error",
    );
  }
};

watch([filtroClase, filtroNivel, filtroTipo, filtroRelacion], () => {
  if (dashboardData.value?.resumen) {
    dashboardData.value.resumen.total = unidadesFiltradas.value.length;
  }
  cargarDashboard().catch((err) => {
    console.error("Error al actualizar los indicadores del reporte ejecutivo:", err);
    mostrar(
      err?.message || "No se pudieron actualizar los indicadores del reporte ejecutivo",
      "error",
    );
  });
});

onMounted(async () => {
  loading.value = true;
  try {
    await Promise.all([
      unidadesStore.getFetchUnidades(),
      prefetchCatalogs(),
      cargarDashboard(),
    ]);
    const fetchError =
      unidadesStore.error ||
      clasesStore.error ||
      nivelesStore.error ||
      tiposStore.error ||
      relacionesStore.error;
    if (fetchError) {
      mostrar(fetchError, "error");
    }
  } catch (err) {
    console.error("Error al inicializar el reporte ejecutivo:", err);
    mostrar(err?.message || "No se pudo cargar el reporte ejecutivo", "error");
  } finally {
    loading.value = false;
  }
});

// Listas para los selectores de filtros
const listaClases = computed(() => {
  return clasesStore.clases
    .filter((c) => toBoolean(c.activo))
    .map((c) => ({ title: c.descripcion, value: c.descripcion }));
});
const listaNiveles = computed(() =>
  nivelesStore.niveles
    .filter((n) => toBoolean(n.activo))
    .map((n) => ({
      title: n.descripcion,
      value: n.descripcion,
    })),
);
const listaTipos = computed(() =>
  tiposStore.tipos
    .filter((t) => toBoolean(t.activo))
    .map((t) => ({ title: t.descripcion, value: t.descripcion })),
);
const listaRelaciones = computed(() =>
  relacionesStore.relaciones
    .filter((r) => toBoolean(r.activo))
    .map((r) => ({
      title: r.descripcion,
      value: r.descripcion,
    })),
);

const unidadesFiltradas = computed(() => {
  let data = unidadesStore.unidades || [];
  if (filtroClase.value)
    data = data.filter((u) => resolveClase(u.clase) === filtroClase.value);
  if (filtroNivel.value)
    data = data.filter((u) => resolveNivel(u.nivel) === filtroNivel.value);
  if (filtroTipo.value)
    data = data.filter((u) => resolveTipo(u.tipo) === filtroTipo.value);
  if (filtroRelacion.value)
    data = data.filter((u) => {
      const relVal = u.str_relacion || resolveRelacion(u.relacion);
      return (
        relVal === filtroRelacion.value ||
        resolveRelacion(relVal) === filtroRelacion.value ||
        (u.relacion && resolveRelacion(u.relacion) === filtroRelacion.value)
      );
    });

  return data;
});

const getRowClass = (u) => {
  if (!isUnidadOficialCheck(u)) {
    return "opacity-60 grayscale bg-slate-50";
  }
  return "";
};

const resetFiltros = () => {
  filtroClase.value =
    filtroNivel.value =
    filtroTipo.value =
    filtroRelacion.value =
      null;
};

// Lógica de Agrupación
const agrupar = (campo, resolver) => {
  const groups = {};
  unidadesFiltradas.value.forEach((u) => {
    const val = resolver(u[campo]) || "Sin Especificar";
    if (!groups[val]) groups[val] = [];
    groups[val].push(u);
  });
  return groups;
};

const agrupaciones = computed(() => ({
  clase: {
    title: "TIPO DE INSTANCIA",
    icon: "mdi-office-building",
    color: "primary",
    data: agrupar("clase", resolveClase),
  },
  nivel: {
    title: "NIVEL JERÁRQUICO",
    icon: "mdi-layers-triple",
    color: "teal",
    data: agrupar("nivel", resolveNivel),
  },
  tipo: {
    title: "TIPO DE UNIDAD",
    icon: "mdi-tag-multiple",
    color: "orange",
    data: agrupar("tipo", resolveTipo),
  },
  relacion: {
    title: "TIPO DE RELACIÓN",
    icon: "mdi-vector-line",
    color: "deep-purple",
    data: agrupar("relacion", resolveRelacion),
  },
}));

// Generador dinámico de opciones de Highcharts usando agregaciones nativas del backend
const getChartOptions = (key, chartInfo) => {
  const type = chartTypes.value[key];

  let data = [];
  if (dashboardData.value) {
    if (key === "clase" && dashboardData.value.porClase) {
      data = dashboardData.value.porClase
        .filter((c) => c.count > 0 || !filtroClase.value)
        .map((c) => ({
          name: c.descripcion,
          y: c.count,
          color: isColorblind.value
            ? getClaseColor(c.descripcion, clasesStore.clases, true)
            : c.color || getClaseColor(c.descripcion, clasesStore.clases, false),
        }));
    } else if (key === "nivel" && dashboardData.value.porNivel) {
      data = dashboardData.value.porNivel
        .filter((n) => n.count > 0 || !filtroNivel.value)
        .map((n) => ({
          name: n.descripcion,
          y: n.count,
        }));
    } else if (key === "tipo" && dashboardData.value.porTipo) {
      data = dashboardData.value.porTipo
        .filter((t) => t.count > 0 || !filtroTipo.value)
        .map((t) => ({
          name: t.descripcion,
          y: t.count,
        }));
    } else if (key === "relacion" && dashboardData.value.porRelacion) {
      data = dashboardData.value.porRelacion
        .filter((r) => r.count > 0 || !filtroRelacion.value)
        .map((r) => ({
          name: r.descripcion,
          y: r.count,
        }));
    }
  }

  // Fallback si por alguna razón no ha cargado dashboardData
  if (data.length === 0 && chartInfo?.data) {
    data = Object.entries(chartInfo.data).map(([name, items]) => ({
      name: name,
      y: items.length,
      color:
        key === "clase"
          ? getClaseColor(name, clasesStore.clases, isColorblind.value)
          : undefined,
    }));
  }

  const baseOptions = getHighchartsBaseOptions(
    isDark,
    {
      chart: {
        type: type,
        height: 350,
      },
      tooltip: {
        headerFormat: '<span style="font-size:10px">{point.key}</span><br>',
        pointFormat:
          '<span style="color:{point.color}">\u25CF</span> <b>{point.y}</b> unidades ({point.percentage:.1f}%)',
      },
    },
    isColorblind,
  );
  const { textColor, labelColor } = baseOptions._colors;

  if (type === "column") {
    return {
      ...baseOptions,
      xAxis: {
        categories: data.map((d) => d.name),
        labels: { style: { fontSize: "9px", fontWeight: "bold", color: textColor } },
        lineColor: isDark.value ? "#475569" : "#CCD6EB",
        tickColor: isDark.value ? "#475569" : "#CCD6EB"
      },
      yAxis: {
        title: { text: "Unidades", style: { color: textColor } },
        labels: { style: { color: labelColor } },
        gridLineColor: isDark.value ? "#334155" : "#E6E6E6",
        min: 0
      },
      plotOptions: {
        column: {
          colorByPoint: true,
          borderRadius: 4,
          dataLabels: {
            enabled: true,
            format: "{point.y}",
            style: { fontSize: "10px", color: textColor, textOutline: "none" },
          },
        },
      },
      series: [
        {
          name: chartInfo.title,
          data: data.map((d) => ({ y: d.y, color: d.color })),
          showInLegend: false,
        },
      ],
    };
  } else {
    return {
      ...baseOptions,
      plotOptions: {
        pie: {
          allowPointSelect: true,
          cursor: "pointer",
          dataLabels: {
            enabled: true,
            format: "<b>{point.name}</b>: {point.y}",
            style: { fontSize: "9px", color: textColor, textOutline: "none" },
          },
          showInLegend: true,
        },
      },
      series: [
        {
          name: chartInfo.title,
          colorByPoint: true,
          data: data,
        },
      ],
    };
  }
};

const loadingReport = ref(false);

const activeFiltersList = computed(() => {
  const filters = [];
  if (filtroClase.value) filters.push({ label: "Tipo de Instancia", value: filtroClase.value });
  if (filtroNivel.value) filters.push({ label: "Nivel Jerárquico", value: filtroNivel.value });
  if (filtroTipo.value) filters.push({ label: "Tipo de Unidad", value: filtroTipo.value });
  if (filtroRelacion.value) filters.push({ label: "Relación", value: filtroRelacion.value });
  return filters;
});

const handleExportPdf = () => {
  try {
    loadingReport.value = true;
    const formattedUnits = unidadesFiltradas.value.map((u) => ({
      ...u,
      claseNombre: resolveClase(u.clase),
      nivelNombre: resolveNivel(u.nivel),
      relacionNombre: resolveRelacion(u.relacion),
      isOficial: isUnidadOficialCheck(u),
    }));

    exportDashboardEjecutivoPdf({
      title: "Reporte Ejecutivo - Consolidado Institucional",
      resumen: dashboardData.value?.resumen || { total: unidadesFiltradas.value.length },
      agrupaciones: agrupaciones.value,
      unidades: formattedUnits,
      activeFilters: activeFiltersList.value,
      resolveClaseColor,
      isColorblind: isColorblind.value,
    });
  } catch (err) {
    console.error("Error al exportar reporte ejecutivo PDF:", err);
    mostrar(err?.message || "No se pudo exportar el reporte PDF", "error");
  } finally {
    loadingReport.value = false;
  }
};

const handleExportCsv = () => {
  try {
    loadingReport.value = true;
    const columns = [
      { header: "CÓDIGO", key: "codigo" },
      { header: "UNIDAD ADMINISTRATIVA", getter: (u) => u.nombre || u.denominacion || "" },
      { header: "SIGLA", getter: (u) => getCleanSigla(u.sigla, u.codigo) },
      { header: "TIPO DE INSTANCIA", getter: (u) => resolveClase(u.clase) || "-" },
      { header: "NIVEL", getter: (u) => resolveNivel(u.nivel) || "-" },
      { header: "RELACIÓN", getter: (u) => resolveRelacion(u.relacion) || "-" },
      { header: "ESTADO", getter: (u) => (isUnidadOficialCheck(u) ? "OFICIAL" : "NO OFICIAL") },
    ];

    exportToCsv({
      filename: "Reporte_Ejecutivo_Unidades_MOF.csv",
      title: "Reporte Ejecutivo - Consolidado Institucional",
      activeFilters: activeFiltersList.value,
      columns,
      rows: unidadesFiltradas.value,
    });
  } catch (err) {
    console.error("Error al exportar reporte ejecutivo CSV:", err);
    mostrar(err?.message || "No se pudo exportar el archivo CSV", "error");
  } finally {
    loadingReport.value = false;
  }
};
</script>

<template>
  <v-container fluid class="pa-0">
    <!-- Header & Breadcrumb -->
    <div class="mb-6 d-flex justify-space-between align-center flex-wrap gap-2">
      <div>
        <h1 class="text-h4 font-weight-black mb-1 text-slate-800">
          Reporte Ejecutivo
        </h1>
        <div class="text-body-2 d-flex align-center text-slate-500">
          <v-icon size="18" class="mr-2">mdi-chart-bar</v-icon>
          <span>Reportes</span>
          <v-icon size="16" class="mx-1">mdi-chevron-right</v-icon>
          <span class="font-weight-bold text-primary"
            >Consolidado Institucional</span
          >
        </div>
      </div>
      <MofReportMenu
        :loading="loadingReport"
        :has-pdf="true"
        :has-csv="true"
        @export-pdf="handleExportPdf"
        @export-csv="handleExportCsv"
      />
    </div>

    <!-- Nota informativa descartable -->
    <v-alert
      v-if="showInfoAlert"
      type="info"
      variant="tonal"
      closable
      class="mb-6 rounded-xl border-info"
      density="comfortable"
      :title="hints.dashboards.ejecutivo.title"
      :text="hints.dashboards.ejecutivo.text"
      @click:close="showInfoAlert = false"
    />

    <!-- Filtros de Entrada -->
    <v-card class="mb-6 rounded-xl border-0 shadow-sm" elevation="3">
      <v-card-text class="pa-5">
        <v-row align="center" dense>
          <v-col cols="12" md="2">
            <v-select
              v-model="filtroClase"
              :items="listaClases"
              label="TIPO DE INSTANCIA"
              variant="outlined"
              hide-details
              clearable
              density="compact"
              class="text-caption font-weight-bold"
            ></v-select>
          </v-col>
          <v-col cols="12" md="2">
            <v-select
              v-model="filtroNivel"
              :items="listaNiveles"
              label="NIVEL JERARQUICO"
              variant="outlined"
              hide-details
              clearable
              density="compact"
              class="text-caption font-weight-bold"
            ></v-select>
          </v-col>
          <v-col cols="12" md="3">
            <v-select
              v-model="filtroTipo"
              :items="listaTipos"
              label="TIPO DE UNIDAD"
              variant="outlined"
              hide-details
              clearable
              density="compact"
              class="text-caption font-weight-bold"
            ></v-select>
          </v-col>
          <v-col cols="12" md="3">
            <v-select
              v-model="filtroRelacion"
              :items="listaRelaciones"
              label="RELACIÓN"
              variant="outlined"
              hide-details
              clearable
              density="compact"
              class="text-caption font-weight-bold"
            ></v-select>
          </v-col>
          <v-col cols="12" md="2">
            <v-btn
              color="primary"
              variant="flat"
              block
              @click="resetFiltros"
              prepend-icon="mdi-filter-off"
              class="rounded-lg font-weight-bold"
            >
              LIMPIAR
            </v-btn>
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>

    <v-row v-if="loading">
      <v-col cols="12" class="text-center pa-12">
        <v-progress-circular
          indeterminate
          color="primary"
          size="64"
          width="6"
        ></v-progress-circular>
        <div class="mt-4 text-h6 font-weight-bold text-grey">
          Procesando indicadores...
        </div>
      </v-col>
    </v-row>

    <template v-else>
      <!-- Resumen Global -->
      <v-row class="mb-6">
        <v-col cols="12" md="3">
          <v-card
            theme="dark"
            color="primary"
            elevation="4"
            class="rounded-xl h-100 text-center py-8 d-flex flex-column justify-center shadow-lg"
          >
            <div class="text-overline font-weight-black opacity-80 mb-2">
              UNIVERSO DE UNIDADES
            </div>
            <div class="text-h1 font-weight-black line-height-1">
              {{ dashboardData?.resumen?.total ?? unidadesFiltradas.length }}
            </div>
            <div class="text-caption mt-2 font-weight-bold opacity-70 italic">
              Según filtros aplicados
            </div>
          </v-card>
        </v-col>

        <!-- Agrupaciones por Categoría -->
        <v-col cols="12" md="9">
          <v-row dense>
            <v-col
              cols="12"
              md="6"
              v-for="(group, key) in agrupaciones"
              :key="key"
            >
              <v-card
                elevation="2"
                class="rounded-xl h-100 shadow-sm border overflow-hidden"
                style="max-height: 400px; display: flex; flex-direction: column"
              >
                <v-card-title
                  class="pa-4 d-flex align-center bg-indigo-lighten-5 border-b"
                >
                  <v-avatar
                    :color="group.color + '-lighten-4'"
                    size="32"
                    class="mr-3"
                  >
                    <v-icon :color="group.color" size="18">{{
                      group.icon
                    }}</v-icon>
                  </v-avatar>
                  <span
                    class="text-subtitle-2 font-weight-black text-slate-700 uppercase"
                    >{{ group.title }}</span
                  >
                </v-card-title>
                <v-card-text class="pa-0 overflow-y-auto">
                  <v-expansion-panels variant="accordion">
                    <v-expansion-panel
                      v-for="(items, label) in group.data"
                      :key="label"
                      elevation="0"
                      class="border-b-thin"
                    >
                      <v-expansion-panel-title
                        class="py-3 px-4 min-height-unset"
                      >
                        <div
                          class="d-flex justify-space-between align-center w-100 pr-2"
                        >
                          <span
                            class="text-caption font-weight-black text-slate-600"
                            >{{ label }}</span
                          >
                          <v-chip
                            size="x-small"
                            :color="group.color"
                            variant="flat"
                            class="font-weight-black px-2"
                            >{{ items.length }}</v-chip
                          >
                        </div>
                      </v-expansion-panel-title>
                      <v-expansion-panel-text class="pa-0">
                        <v-list density="compact" class="pa-0 bg-slate-50">
                          <v-list-item
                            v-for="u in items"
                            :key="u.id"
                            class="px-6 border-b py-0"
                          >
                            <v-list-item-title
                              class="text-xxs font-weight-bold d-flex align-center"
                            >
                              <div
                                :style="{
                                  backgroundColor:
                                    isColorblind
                                      ? resolveClaseColor(u.clase)
                                      : u.color || resolveClaseColor(u.clase),
                                  width: '6px',
                                  height: '6px',
                                }"
                                class="mr-2 rounded-circle"
                              ></div>
                              {{ u.nombre || u.denominacion }}
                            </v-list-item-title>
                          </v-list-item>
                        </v-list>
                      </v-expansion-panel-text>
                    </v-expansion-panel>
                  </v-expansion-panels>
                </v-card-text>
              </v-card>
            </v-col>
          </v-row>
        </v-col>
      </v-row>

      <!-- Sección de Gráficos -->
      <v-card
        class="rounded-xl border-0 shadow-sm mb-6 overflow-hidden"
        elevation="3"
      >
        <v-card-title class="pa-5 d-flex align-center bg-indigo-lighten-5 border-b">
          <v-icon color="primary" class="mr-3">mdi-chart-areaspline</v-icon>
          <span class="text-h6 font-weight-black text-slate-800"
            >ANÁLISIS ESTADÍSTICO</span
          >
        </v-card-title>
        <v-card-text class="pa-6">
          <v-row>
            <v-col
              cols="12"
              md="6"
              v-for="(chart, key) in agrupaciones"
              :key="key"
            >
              <v-card
                variant="outlined"
                class="rounded-xl border-slate-200 overflow-hidden shadow-xs"
              >
                <v-card-title
                  class="pa-4 d-flex align-center justify-space-between bg-indigo-lighten-5 border-b"
                >
                  <div class="d-flex align-center">
                    <v-icon :color="chart.color" size="20" class="mr-2">{{
                      chart.icon
                    }}</v-icon>
                    <span class="text-caption font-weight-black uppercase">{{
                      chart.title
                    }}</span>
                  </div>
                  <v-btn-toggle
                    v-model="chartTypes[key]"
                    mandatory
                    density="compact"
                    color="primary"
                    variant="tonal"
                    rounded="pill"
                  >
                    <v-btn value="column">
                      <v-icon size="18">mdi-chart-bar</v-icon>
                      <v-tooltip activator="parent" location="top"
                        >Gráfico de Barras</v-tooltip
                      >
                    </v-btn>
                    <v-btn value="pie">
                      <v-icon size="18">mdi-chart-pie</v-icon>
                      <v-tooltip activator="parent" location="top"
                        >Gráfico Circular</v-tooltip
                      >
                    </v-btn>
                  </v-btn-toggle>
                </v-card-title>
                <v-card-text class="pa-2">
                  <highcharts
                    :options="getChartOptions(key, chart)"
                  ></highcharts>
                </v-card-text>
              </v-card>
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>

      <!-- Sección de Métricas de Uso por Nodo -->
      <v-card
        class="rounded-xl border-0 shadow-sm mb-6 overflow-hidden"
        elevation="3"
        data-test="metricas-uso-nodo-card"
      >
        <v-card-title
          class="pa-5 d-flex align-center justify-space-between flex-wrap gap-2 bg-indigo-lighten-5 border-b"
        >
          <div class="d-flex align-center">
            <v-icon color="info" class="mr-3">mdi-chart-line</v-icon>
            <div>
              <span class="text-h6 font-weight-black text-slate-800">
                MÉTRICAS DE USO POR UNIDAD
              </span>
              <div class="text-caption text-slate-500 font-weight-medium">
                Aperturas de la ficha técnica y descargas de PDF por nodo
              </div>
            </div>
          </div>

          <div class="d-flex align-center gap-2">
            <v-btn
              v-if="selectedUnidadMetricaId"
              icon
              size="small"
              variant="tonal"
              color="primary"
              :loading="loadingUnidadMetrica"
              @click="cargarMetricasUnidad(selectedUnidadMetricaId)"
            >
              <v-icon size="18">mdi-refresh</v-icon>
              <v-tooltip activator="parent" location="top">
                Actualizar métricas del nodo
              </v-tooltip>
            </v-btn>

            <v-btn-toggle
              v-model="metricasChartType"
              mandatory
              density="compact"
              color="primary"
              variant="tonal"
              rounded="pill"
            >
              <v-btn value="column">
                <v-icon size="18">mdi-chart-bar</v-icon>
                <v-tooltip activator="parent" location="top">
                  Gráfico de Barras
                </v-tooltip>
              </v-btn>
              <v-btn value="pie">
                <v-icon size="18">mdi-chart-pie</v-icon>
                <v-tooltip activator="parent" location="top">
                  Gráfico Circular
                </v-tooltip>
              </v-btn>
            </v-btn-toggle>
          </div>
        </v-card-title>

        <v-card-text class="pa-6">
          <v-row align="center" class="mb-4">
            <v-col cols="12" md="8" lg="6">
              <label
                for="metricas-unidad-search"
                class="text-caption font-weight-black text-slate-700 d-block mb-1"
              >
                BUSCAR UNIDAD / NODO
              </label>
              <v-autocomplete
                id="metricas-unidad-search"
                v-model="selectedUnidadMetricaId"
                v-model:search="busquedaUnidadMetrica"
                :items="listaUnidadesMetricas"
                :custom-filter="filtrarUnidadMetrica"
                item-title="title"
                item-value="id"
                placeholder="Escriba nombre, sigla o código de la unidad..."
                prepend-inner-icon="mdi-magnify"
                variant="outlined"
                density="comfortable"
                hide-details
                clearable
                auto-select-first
                :menu-props="{ maxHeight: 320 }"
                no-data-text="No se encontraron unidades con ese criterio"
                data-test="metricas-unidad-autocomplete"
              >
                <template #item="{ props: itemProps, item }">
                  <v-list-item v-bind="itemProps" :title="item.raw.nombre">
                    <template #subtitle>
                      <span class="text-caption">
                        {{ item.raw.codigo }}
                        <template v-if="item.raw.sigla && item.raw.sigla !== '-'">
                          · {{ item.raw.sigla }}
                        </template>
                        <template v-if="item.raw.clase">
                          · {{ item.raw.clase }}
                        </template>
                      </span>
                    </template>
                  </v-list-item>
                </template>
              </v-autocomplete>
            </v-col>
          </v-row>

          <!-- Estado sin selección -->
          <div
            v-if="!selectedUnidadMetricaId"
            class="text-center py-10 px-4 rounded-xl bg-slate-50 border"
            data-test="metricas-empty-state"
          >
            <v-icon size="48" color="grey-lighten-1" class="mb-3">
              mdi-chart-box-outline
            </v-icon>
            <div class="text-subtitle-1 font-weight-bold text-slate-700 mb-1">
              Seleccione una unidad para consultar sus métricas de uso
            </div>
            <div class="text-caption text-grey">
              Busque un nodo por nombre, sigla o código para ver el gráfico de aperturas de ficha técnica y descargas de reporte PDF.
            </div>
          </div>

          <!-- Estado cargando -->
          <div
            v-else-if="loadingUnidadMetrica"
            class="text-center py-10"
          >
            <v-progress-circular indeterminate color="primary" size="44" />
            <div class="mt-3 text-caption font-weight-bold text-grey">
              Consultando métricas de la unidad...
            </div>
          </div>

          <!-- Estado error -->
          <v-alert
            v-else-if="errorUnidadMetrica"
            type="error"
            variant="tonal"
            class="rounded-lg"
            density="comfortable"
          >
            No se pudieron cargar las métricas de la unidad seleccionada. Intente nuevamente.
          </v-alert>

          <!-- Resultado y gráfico del nodo -->
          <div v-else-if="unidadMetricaDetalle" data-test="metricas-nodo-resultado">
            <div
              class="d-flex align-center justify-space-between flex-wrap gap-3 pa-4 mb-4 rounded-xl bg-slate-50 border"
            >
              <div>
                <div class="text-subtitle-1 font-weight-black text-slate-800">
                  {{ unidadMetricaDetalle.denominacion || unidadMetricaDetalle.nombre }}
                </div>
                <div class="d-flex align-center flex-wrap gap-2 mt-1">
                  <v-chip
                    v-if="unidadMetricaDetalle.codigo"
                    size="x-small"
                    label
                    color="grey-darken-4"
                    class="font-weight-black"
                  >
                    CÓDIGO: {{ unidadMetricaDetalle.codigo }}
                  </v-chip>
                  <v-chip
                    v-if="getCleanSigla(unidadMetricaDetalle.sigla, unidadMetricaDetalle.codigo) !== '-'"
                    size="x-small"
                    label
                    color="primary"
                    variant="tonal"
                    class="font-weight-black"
                  >
                    SIGLA: {{ getCleanSigla(unidadMetricaDetalle.sigla, unidadMetricaDetalle.codigo) }}
                  </v-chip>
                </div>
              </div>

              <div class="d-flex align-center flex-wrap gap-2">
                <v-chip
                  size="small"
                  variant="tonal"
                  color="info"
                  class="font-weight-bold"
                  data-test="metricas-nodo-vistas"
                >
                  <v-icon start size="16">mdi-eye-outline</v-icon>
                  {{ metricasUnidadValores.vistas }} aperturas de ficha
                </v-chip>
                <v-chip
                  size="small"
                  variant="tonal"
                  color="teal"
                  class="font-weight-bold"
                  data-test="metricas-nodo-descargas"
                >
                  <v-icon start size="16">mdi-download-outline</v-icon>
                  {{ metricasUnidadValores.descargas }} descargas PDF
                </v-chip>
              </div>
            </div>

            <div
              v-if="metricasChartType === 'pie' && metricasUnidadValores.total === 0"
              class="text-center py-8 px-4 rounded-xl bg-slate-50 border"
            >
              <v-icon size="40" color="grey-lighten-1" class="mb-2">
                mdi-chart-pie
              </v-icon>
              <div class="text-body-2 font-weight-bold text-slate-700">
                Esta unidad registra 0 aperturas y 0 descargas PDF
              </div>
              <div class="text-caption text-grey mt-1">
                No hay proporciones para mostrar en el gráfico circular. Cambie a gráfico de barras para ver los valores en 0.
              </div>
            </div>

            <highcharts
              v-else
              :options="metricasUsoChartOptions"
            ></highcharts>
          </div>
        </v-card-text>
      </v-card>

      <!-- Tabla de Detalle Estratégico -->
      <v-card
        elevation="3"
        class="rounded-xl border-0 shadow-sm overflow-hidden mb-6"
      >
        <v-card-title class="pa-5 bg-indigo-lighten-5 d-flex align-center border-b">
          <v-icon start color="primary" class="mr-2"
            >mdi-format-list-bulleted</v-icon
          >
          <span class="text-h6 font-weight-black text-slate-800 uppercase"
            >Detalle Analítico de Unidades</span
          >
          <v-spacer></v-spacer>
          <v-chip
            color="primary"
            variant="flat"
            size="small"
            class="font-weight-black px-4 mr-2"
            >{{ unidadesFiltradas.length }} ITEMS</v-chip
          >
          <v-btn-toggle
            :model-value="isCardView ? 'cards' : 'table'"
            mandatory
            color="primary"
            variant="outlined"
            density="compact"
            rounded="lg"
            @update:model-value="toggleCardView"
          >
            <v-btn value="table" size="small" class="px-2">
              <v-icon size="16">mdi-table</v-icon>
              <v-tooltip activator="parent" location="top">Vista de tabla</v-tooltip>
            </v-btn>
            <v-btn value="cards" size="small" class="px-2">
              <v-icon size="16">mdi-view-grid-outline</v-icon>
              <v-tooltip activator="parent" location="top">Vista de tarjetas (móvil)</v-tooltip>
            </v-btn>
          </v-btn-toggle>
        </v-card-title>

        <!-- VISTA DE TARJETAS PARA DISPOSITIVOS MÓVILES (xs/sm) -->
        <div v-if="isCardView" class="pa-4 bg-slate-50">
          <v-row v-if="unidadesFiltradas.length" dense>
            <v-col
              v-for="u in unidadesFiltradas"
              :key="u.id"
              cols="12"
              sm="6"
              md="4"
            >
              <v-card
                class="rounded-xl border position-relative overflow-hidden"
                elevation="1"
                :class="getRowClass(u)"
              >
                <!-- Indicador de color lateral -->
                <div
                  :style="{
                    backgroundColor: isColorblind
                      ? resolveClaseColor(u.clase)
                      : u.color || resolveClaseColor(u.clase),
                    width: '6px',
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: 0,
                  }"
                ></div>

                <div class="pa-3 pl-4">
                  <div class="d-flex align-center justify-space-between mb-1">
                    <span class="font-weight-black text-caption text-slate-800">
                      {{ u.codigo }}
                    </span>
                    <span
                      :class="
                        isUnidadOficialCheck(u)
                          ? 'text-success font-weight-bold'
                          : 'text-grey'
                      "
                      style="font-size: 10px;"
                    >
                      {{ isUnidadOficialCheck(u) ? 'OFICIAL' : 'NO OFICIAL' }}
                    </span>
                  </div>

                  <div class="text-body-2 font-weight-bold text-slate-900 mb-2">
                    {{ u.nombre || u.denominacion }}
                    <v-chip
                      v-if="getCleanSigla(u.sigla, u.codigo) !== '-'"
                      size="small"
                      label
                      variant="outlined"
                      color="primary"
                      class="font-weight-bold chip-sigla ml-1"
                    >
                      {{ getCleanSigla(u.sigla, u.codigo) }}
                      <v-tooltip activator="parent" location="top">
                        Sigla: {{ getCleanSigla(u.sigla, u.codigo) }}
                      </v-tooltip>
                    </v-chip>
                  </div>

                  <div class="d-flex align-center flex-wrap gap-1 mt-1">
                    <v-chip
                      size="small"
                      label
                      class="font-weight-bold chip-clase"
                      :style="{
                        backgroundColor: resolveClaseColor(u.clase),
                        color: getContrastingTextColor(resolveClaseColor(u.clase)),
                      }"
                    >
                      {{ resolveClase(u.clase) }}
                    </v-chip>
                    <v-chip
                      size="x-small"
                      label
                      variant="tonal"
                      color="teal-darken-2"
                      class="font-weight-bold chip-nivel"
                    >
                      {{ resolveNivel(u.nivel) }}
                    </v-chip>
                    <v-chip
                      size="x-small"
                      label
                      variant="outlined"
                      color="deep-purple"
                      class="font-weight-bold chip-relacion"
                    >
                      {{ resolveRelacion(u.relacion) }}
                    </v-chip>
                  </div>
                </div>
              </v-card>
            </v-col>
          </v-row>
          <div v-else class="text-center py-6 text-grey">
            No hay unidades para mostrar con los filtros aplicados
          </div>
        </div>

        <!-- VISTA DE TABLA HORIZONTAL (DESKTOP) -->
        <v-table v-else density="compact" fixed-header height="500px" hover>
          <thead>
            <tr class="bg-indigo-lighten-5">
              <th scope="col" class="text-xxs font-weight-black px-4">CÓDIGO</th>
              <th scope="col" class="text-xxs font-weight-black">UNIDAD ADMINISTRATIVA</th>
              <th scope="col" class="text-xxs font-weight-black">SIGLA</th>
              <th scope="col" class="text-xxs font-weight-black">
                TIPO DE INSTANCIA
              </th>
              <th scope="col" class="text-xxs font-weight-black">NIVEL</th>
              <th scope="col" class="text-xxs font-weight-black">RELACIÓN</th>
              <th scope="col" class="text-center text-xxs font-weight-black">ESTADO</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="u in unidadesFiltradas"
              :key="u.id"
              :class="getRowClass(u)"
            >
              <td class="px-4">
                <div class="d-flex align-center">
                  <div
                    :style="{
                      backgroundColor:
                        isColorblind
                          ? resolveClaseColor(u.clase)
                          : u.color || resolveClaseColor(u.clase),
                      width: '4px',
                      height: '20px',
                    }"
                    class="mr-2 rounded-pill"
                  ></div>
                  <span class="text-xxs font-weight-black text-slate-500">{{
                    u.codigo
                  }}</span>
                </div>
              </td>
              <td class="text-caption font-weight-bold text-slate-800">
                {{ u.nombre || u.denominacion }}
              </td>
              <td>
                <v-chip
                  size="small"
                  label
                  color="primary"
                  variant="outlined"
                  class="font-weight-bold chip-sigla"
                >
                  {{ getCleanSigla(u.sigla, u.codigo) }}
                  <v-tooltip activator="parent" location="top">
                    Sigla: {{ getCleanSigla(u.sigla, u.codigo) }}
                  </v-tooltip>
                </v-chip>
              </td>
              <td>
                <v-chip
                  size="small"
                  label
                  class="font-weight-bold chip-clase"
                  :style="{
                    backgroundColor: resolveClaseColor(u.clase),
                    color: getContrastingTextColor(resolveClaseColor(u.clase)),
                  }"
                >
                  {{ resolveClase(u.clase) }}
                  <v-tooltip activator="parent" location="top">
                    {{ resolveClase(u.clase) }}
                  </v-tooltip>
                </v-chip>
              </td>
              <td>
                <v-chip
                  size="x-small"
                  label
                  variant="tonal"
                  color="teal-darken-2"
                  class="font-weight-bold chip-nivel"
                >
                  {{ resolveNivel(u.nivel) }}
                </v-chip>
              </td>
              <td>
                <v-chip
                  size="x-small"
                  label
                  variant="outlined"
                  color="deep-purple"
                  class="font-weight-bold chip-relacion"
                >
                  {{ resolveRelacion(u.relacion) }}
                </v-chip>
              </td>
              <td class="text-center">
                <span
                  :class="
                    isUnidadOficialCheck(u)
                      ? 'text-success font-weight-bold'
                      : 'text-grey'
                  "
                  style="font-size: 10px"
                >
                  {{ isUnidadOficialCheck(u) ? "OFICIAL" : "NO OFICIAL" }}
                </span>
              </td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </template>
  </v-container>
</template>

<style scoped>
.line-height-1 {
  line-height: 1;
}
.line-height-1-1 {
  line-height: 1.1;
}
.line-height-1-2 {
  line-height: 1.2;
}
.line-height-1-4 {
  line-height: 1.4;
}
.min-height-unset {
  min-height: unset !important;
}
.text-overline {
  font-size: 0.65rem !important;
  letter-spacing: 1px !important;
}
.shadow-lg {
  box-shadow: 0 10px 30px rgba(99, 102, 241, 0.2) !important;
}
.uppercase {
  text-transform: uppercase;
}
</style>
