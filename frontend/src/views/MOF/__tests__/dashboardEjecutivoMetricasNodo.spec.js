import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import DashboardEjecutivo from "../DashboardEjecutivo.vue";
import UnidadDetailsDrawer from "../unidades/UnidadDetailsDrawer.vue";
import { useAllUnidadesMofStore } from "@/stores/unidades_mof";
import { useAllClasesMofStore } from "@/stores/clases_mof";
import { useAllNivelesMofStore } from "@/stores/niveles_mof";
import { useAllTiposMofStore } from "@/stores/tipos_mof";
import { useAllRelacionesMofStore } from "@/stores/relaciones_mof";
import { useAllCargosMofStore } from "@/stores/cargos_mof";

vi.mock("vuetify", () => ({
  useTheme: () => ({
    global: {
      current: {
        value: { dark: false },
      },
    },
  }),
  useDisplay: () => ({
    smAndDown: { value: false },
    xs: { value: false },
    sm: { value: false },
    mdAndUp: { value: true },
    mobile: { value: false },
  }),
}));

const baseVuetifyStubs = {
  MofReportMenu: true,
  UnidadActionsMenu: true,
  highcharts: {
    props: ["options"],
    template: `<div class="highcharts-stub" :data-chart-type="options?.chart?.type" :data-series="JSON.stringify(options?.series)" />`,
  },
  "v-container": { template: "<div><slot /></div>" },
  "v-card": { template: "<div><slot /></div>" },
  "v-card-title": { template: "<div><slot /></div>" },
  "v-card-text": { template: "<div><slot /></div>" },
  "v-row": { template: "<div><slot /></div>" },
  "v-col": { template: "<div><slot /></div>" },
  "v-btn": { template: "<button @click=\"$emit('click')\"><slot /></button>" },
  "v-btn-toggle": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: "<div><slot /></div>",
  },
  "v-select": true,
  "v-autocomplete": {
    props: ["modelValue", "items"],
    emits: ["update:modelValue"],
    template: `<select data-test="metricas-unidad-autocomplete-select" :value="modelValue ?? ''" @change="$emit('update:modelValue', $event.target.value ? Number($event.target.value) : null)">
      <option value=""></option>
      <option v-for="it in items" :key="it.id" :value="it.id">{{ it.title }}</option>
    </select>`,
  },
  "v-alert": { template: "<div><slot /></div>" },
  "v-avatar": { template: "<div><slot /></div>" },
  "v-chip": { template: "<span><slot /></span>" },
  "v-icon": true,
  "v-tooltip": true,
  "v-divider": true,
  "v-spacer": true,
  "v-table": { template: "<table><slot /></table>" },
  "v-list": { template: "<div><slot /></div>" },
  "v-list-item": { template: "<div><slot /></div>" },
  "v-list-item-title": { template: "<div><slot /></div>" },
  "v-expansion-panels": { template: "<div><slot /></div>" },
  "v-expansion-panel": { template: "<div><slot /></div>" },
  "v-expansion-panel-title": { template: "<div><slot /></div>" },
  "v-expansion-panel-text": { template: "<div><slot /></div>" },
  "v-navigation-drawer": { template: "<div><slot /></div>" },
  "v-toolbar": { template: "<div><slot /></div>" },
  "v-toolbar-title": { template: "<div><slot /></div>" },
  "v-progress-linear": true,
  "v-progress-circular": true,
};

describe("Métricas de uso movidas del drawer a Reporte Ejecutivo por nodo", () => {
  let pinia;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    vi.clearAllMocks();
  });

  it("UnidadDetailsDrawer ya no muestra ni los chips ni el acordeón de MÉTRICAS DE USO", () => {
    const wrapper = mount(UnidadDetailsDrawer, {
      props: {
        modelValue: true,
        loading: false,
        detailData: {
          id: 10,
          nombre_display: "UNIDAD DE PRUEBA",
          codigo: "1.0.0.1",
          sigla: "UPR",
          vistasCount: 12,
          descargasCount: 4,
        },
      },
      global: {
        plugins: [pinia],
        stubs: baseVuetifyStubs,
      },
    });

    expect(wrapper.find('[data-test="metric-vistas-chip"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="metric-descargas-chip"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("MÉTRICAS DE USO");
    expect(wrapper.text()).not.toContain("Aperturas de la Ficha Técnica");
    expect(wrapper.text()).not.toContain("Descargas del Reporte PDF");
  });

  it("DashboardEjecutivo muestra estado vacío inicial y grafica métricas del nodo al seleccionarlo", async () => {
    const unidadesStore = useAllUnidadesMofStore();
    const clasesStore = useAllClasesMofStore();
    const nivelesStore = useAllNivelesMofStore();
    const tiposStore = useAllTiposMofStore();
    const relacionesStore = useAllRelacionesMofStore();
    const cargosStore = useAllCargosMofStore();

    unidadesStore.unidades = [
      { id: 101, nombre: "DIRECCIÓN DE PLANIFICACIÓN", sigla: "DPL", codigo: "1.0.1", clase: "DIRECCIÓN" },
      { id: 102, nombre: "UNIDAD DE SISTEMAS", sigla: "USIS", codigo: "1.0.2", clase: "UNIDAD" },
    ];
    vi.spyOn(unidadesStore, "getFetchUnidades").mockResolvedValue(unidadesStore.unidades);
    vi.spyOn(unidadesStore, "getDashboardStats").mockResolvedValue({
      resumen: { total: 2, oficiales: 2, noOficiales: 0, staff: 0 },
      porClase: [],
      porNivel: [],
      porTipo: [],
      porRelacion: [],
      recientes: [],
    });
    const getByIdSpy = vi.spyOn(unidadesStore, "getUnidadById").mockResolvedValue({
      id: 101,
      nombre: "DIRECCIÓN DE PLANIFICACIÓN",
      sigla: "DPL",
      codigo: "1.0.1",
      vistasCount: 15,
      descargasCount: 6,
    });
    vi.spyOn(clasesStore, "getFetchClases").mockResolvedValue([]);
    vi.spyOn(nivelesStore, "getFetchNiveles").mockResolvedValue([]);
    vi.spyOn(tiposStore, "getFetchTipos").mockResolvedValue([]);
    vi.spyOn(relacionesStore, "getFetchRelaciones").mockResolvedValue([]);
    vi.spyOn(cargosStore, "getFetchCargos").mockResolvedValue([]);

    const wrapper = mount(DashboardEjecutivo, {
      global: {
        plugins: [pinia],
        stubs: baseVuetifyStubs,
      },
    });

    await flushPromises();

    // Estado inicial: sin nodo seleccionado no hay gráfico de métricas todavía
    expect(wrapper.find('[data-test="metricas-uso-nodo-card"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="metricas-empty-state"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="metricas-nodo-resultado"]').exists()).toBe(false);

    // Seleccionar nodo 101 en el buscador por nodo
    const select = wrapper.find('[data-test="metricas-unidad-autocomplete"]');
    await select.setValue("101");
    await flushPromises();

    expect(getByIdSpy).toHaveBeenCalledWith(101);
    expect(wrapper.find('[data-test="metricas-empty-state"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="metricas-nodo-resultado"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="metricas-nodo-vistas"]').text()).toContain("15");
    expect(wrapper.find('[data-test="metricas-nodo-descargas"]').text()).toContain("6");

    const chart = wrapper.find('[data-test="metricas-nodo-resultado"] .highcharts-stub');
    expect(chart.exists()).toBe(true);
    expect(chart.attributes("data-chart-type")).toBe("column");
    const series = JSON.parse(chart.attributes("data-series"));
    expect(series[0].data.map((p) => p.y)).toEqual([15, 6]);
  });
});
