import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref, nextTick } from "vue";
import { useSnackbar } from "@/composables/useSnackbar";

const routerPushMock = vi.fn();
const routerBackMock = vi.fn();

vi.mock("vue-router", () => ({
  useRouter: () => ({
    push: routerPushMock,
    back: routerBackMock,
  }),
  useRoute: () => ({
    query: {},
  }),
}));

vi.mock("vuetify", () => ({
  useTheme: () => ({
    global: {
      current: {
        value: { dark: false },
      },
    },
  }),
  useDisplay: () => ({
    smAndDown: ref(false),
    xs: ref(false),
    sm: ref(false),
    mdAndUp: ref(true),
    mobile: ref(false),
    width: ref(1280),
    height: ref(800),
  }),
}));

const vueFlowMocks = {
  nodes: ref([]),
  edges: ref([]),
  setNodes: vi.fn(),
  setEdges: vi.fn(),
  fitView: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
  onNodeClickHandler: null,
};

vi.mock("@vue-flow/core", () => ({
  VueFlow: { template: '<div class="vue-flow-stub"><slot /></div>' },
  Handle: { template: "<div />" },
  BaseEdge: { template: "<div />" },
  getSmoothStepPath: () => ["M0,0"],
  useVueFlow: () => ({
    nodes: vueFlowMocks.nodes,
    edges: vueFlowMocks.edges,
    setNodes: vueFlowMocks.setNodes,
    setEdges: vueFlowMocks.setEdges,
    fitView: vueFlowMocks.fitView,
    zoomIn: vueFlowMocks.zoomIn,
    zoomOut: vueFlowMocks.zoomOut,
    onNodeClick: (cb) => {
      vueFlowMocks.onNodeClickHandler = cb;
    },
  }),
}));

vi.mock("@vue-flow/background", () => ({
  Background: { template: "<div />" },
}));

vi.mock("@vue-flow/controls", () => ({
  Controls: { template: "<div />" },
}));

const apiFetchMock = vi.fn();
vi.mock("@/config/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    apiFetch: (...args) => apiFetchMock(...args),
  };
});

import Auditoria from "../Auditoria.vue";
import Login from "../Login.vue";
import DashboardEjecutivo from "../MOF/DashboardEjecutivo.vue";
import UnidadFormDialog from "../MOF/unidades/UnidadFormDialog.vue";
import OrganigramaVueFlow from "../MOF/OrganigramaVueFlow.vue";

import { useAuthStore } from "@/stores/auth";
import { useAllUnidadesMofStore } from "@/stores/unidades_mof";
import { useAllClasesMofStore } from "@/stores/clases_mof";
import { useAllNivelesMofStore } from "@/stores/niveles_mof";
import { useAllTiposMofStore } from "@/stores/tipos_mof";
import { useAllRelacionesMofStore } from "@/stores/relaciones_mof";
import { useAllCargosMofStore } from "@/stores/cargos_mof";
import { useConfigMofStore } from "@/stores/config_mof";

const commonStubs = {
  "v-container": { template: "<div><slot /></div>" },
  "v-row": { template: "<div><slot /></div>" },
  "v-col": { template: "<div><slot /></div>" },
  "v-card": { template: "<div><slot /></div>" },
  "v-card-title": { template: "<div><slot /></div>" },
  "v-card-subtitle": { template: "<div><slot /></div>" },
  "v-card-item": { template: "<div><slot /></div>" },
  "v-card-text": { template: "<div><slot /></div>" },
  "v-card-actions": { template: "<div><slot /></div>" },
  "v-btn": {
    props: ["loading", "disabled", "icon"],
    template:
      '<button :data-loading="String(!!loading)" :data-icon="icon || \'\'" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  "v-btn-toggle": { template: "<div><slot /></div>" },
  "v-icon": { template: "<i />" },
  "v-divider": { template: "<hr />" },
  "v-spacer": { template: "<span />" },
  "v-chip": { template: "<span><slot /></span>" },
  "v-avatar": { template: "<div><slot /></div>" },
  "v-tooltip": { template: "<span />" },
  "v-alert": {
    props: ["type"],
    template: '<div class="v-alert-stub" :data-type="type"><slot /></div>',
  },
  "v-fade-transition": { template: "<div><slot /></div>" },
  "v-expand-transition": { template: "<div><slot /></div>" },
  "v-empty-state": { template: "<div><slot /></div>" },
  "v-btn-group": { template: "<div><slot /></div>" },
  "v-progress-circular": { template: '<div class="v-progress-stub" />' },
  "v-progress-linear": { template: "<div />" },
  "v-text-field": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template:
      '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  "v-textarea": { template: "<textarea />" },
  "v-select": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template:
      '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>',
  },
  "v-autocomplete": {
    props: ["modelValue", "items"],
    emits: ["update:modelValue"],
    template:
      '<select data-test="metricas-unidad-autocomplete-select" :value="modelValue ?? \'\'" @change="$emit(\'update:modelValue\', $event.target.value ? Number($event.target.value) : null)"><option value=""></option><option v-for="it in items" :key="it.id" :value="it.id">{{ it.title }}</option></select>',
  },
  "v-data-table": {
    props: ["loading", "items"],
    template:
      '<div data-test="auditoria-table" :data-loading="String(!!loading)"><slot name="bottom" /></div>',
  },
  "v-pagination": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template:
      '<button data-test="next-page-btn" @click="$emit(\'update:modelValue\', 2)">Next</button>',
  },
  "v-expansion-panels": { template: "<div><slot /></div>" },
  "v-expansion-panel": { template: "<div><slot /></div>" },
  "v-expansion-panel-title": { template: "<div><slot /></div>" },
  "v-expansion-panel-text": { template: "<div><slot /></div>" },
  "v-list": { template: "<div><slot /></div>" },
  "v-list-item": { template: "<div><slot /></div>" },
  "v-list-item-title": { template: "<div><slot /></div>" },
  "v-table": { template: "<table><slot /></table>" },
  "v-dialog": { template: "<div><slot /></div>" },
  "v-menu": { template: "<div><slot /><slot name=\"activator\" :props=\"{}\" /></div>" },
  "v-switch": { template: '<input type="checkbox" />' },
  "v-date-input": { template: "<input />" },
  "v-color-picker": { template: "<div />" },
  "v-navigation-drawer": { template: "<div><slot /></div>" },
  MofReportMenu: true,
  MofLoadingOverlay: {
    props: ["modelValue"],
    template: '<div data-test="graph-loading-overlay" :data-loading="String(!!modelValue)" />',
  },
  highcharts: true,
  SelectAllRelaciones: true,
  SelectAllTipos: true,
  SelectAllNiveles: true,
  SelectAllUnidades: true,
  SelectAllClases: true,
  CargosUnidadTable: true,
  UnidadInventarioTable: {
    template: "<div />",
    methods: { validate: () => true },
  },
  UnidadSiaTable: true,
  UnidadProgramaTable: {
    template: "<div />",
    methods: { validate: () => true },
  },
  HelpTooltip: true,
  HierarchyManagerDrawer: true,
  UnidadFormDialog: true,
  UnidadDetailsDrawer: true,
  UnidadDeleteDialog: true,
  UnidadDependencyDialog: true,
  UnidadActionsMenu: true,
  HighlightedText: true,
};

describe("Manejo explícito de Promises y errores en frontend (MOF-SONAR-001)", () => {
  let pinia;
  let consoleErrorSpy;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    vi.clearAllMocks();
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const snackbar = useSnackbar();
    snackbar.cerrar();
    snackbar.text.value = "";
    snackbar.color.value = "success";
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("Auditoria.vue maneja errores de red en carga inicial, paginación y búsqueda sin bloquear loading", async () => {
    apiFetchMock.mockRejectedValue(new Error("Fallo de red 500"));

    const wrapper = mount(Auditoria, {
      global: { plugins: [pinia], stubs: commonStubs },
    });
    await flushPromises();

    const snackbar = useSnackbar();
    expect(snackbar.color.value).toBe("error");
    expect(snackbar.text.value).toContain("Fallo de red 500");
    expect(wrapper.find('[data-test="auditoria-table"]').attributes("data-loading")).toBe("false");
    expect(consoleErrorSpy).toHaveBeenCalled();

    // Cambio de página también atrapa el error y apaga loading
    snackbar.cerrar();
    await wrapper.find('[data-test="next-page-btn"]').trigger("click");
    await flushPromises();
    expect(snackbar.color.value).toBe("error");
    expect(wrapper.find('[data-test="auditoria-table"]').attributes("data-loading")).toBe("false");

    // Botón Filtrar también atrapa el error
    snackbar.cerrar();
    const filterBtn = wrapper.findAll("button").find((b) => b.text().includes("Filtrar"));
    await filterBtn.trigger("click");
    await flushPromises();
    expect(snackbar.color.value).toBe("error");
    expect(wrapper.find('[data-test="auditoria-table"]').attributes("data-loading")).toBe("false");
  });

  it("Login.vue captura fallos al cargar política de contraseña y al fallar router.push en handleLogin", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("API caída"));
    routerPushMock.mockRejectedValue(new Error("Error de navegación"));

    const authStore = useAuthStore();
    vi.spyOn(authStore, "login").mockResolvedValue(true);

    const wrapper = mount(Login, {
      global: {
        plugins: [pinia],
        stubs: {
          ...commonStubs,
          "v-form": {
            props: ["modelValue"],
            emits: ["update:modelValue", "submit"],
            template: '<form @submit.prevent="$emit(\'submit\', $event)"><slot /></form>',
          },
        },
      },
    });
    await flushPromises();

    // Fallo de password policy registrado en consola sin romper pantalla
    expect(consoleErrorSpy).toHaveBeenCalled();

    // Simular formulario válido y envío de login donde router.push falla
    wrapper.vm.formValid = true;
    wrapper.vm.email = "admin@admin.com";
    wrapper.vm.password = "admin123";
    await nextTick();
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(routerPushMock).toHaveBeenCalledWith("/dashboard");
    expect(wrapper.find(".v-alert-stub").text()).toContain("Error de navegación");
    expect(wrapper.vm.loading).toBe(false);

    fetchSpy.mockRestore();
  });

  it("DashboardEjecutivo.vue apaga loading y muestra snackbar ante rechazo en montaje, filtros y métricas por nodo", async () => {
    const unidadesStore = useAllUnidadesMofStore();
    const clasesStore = useAllClasesMofStore();
    const nivelesStore = useAllNivelesMofStore();
    const tiposStore = useAllTiposMofStore();
    const relacionesStore = useAllRelacionesMofStore();

    vi.spyOn(unidadesStore, "getFetchUnidades").mockRejectedValue(new Error("Servidor no disponible"));
    vi.spyOn(unidadesStore, "getDashboardStats").mockRejectedValue(new Error("Error stats 500"));
    vi.spyOn(unidadesStore, "getUnidadById").mockRejectedValue(new Error("Timeout métricas"));
    vi.spyOn(clasesStore, "getFetchClases").mockResolvedValue([]);
    vi.spyOn(nivelesStore, "getFetchNiveles").mockResolvedValue([]);
    vi.spyOn(tiposStore, "getFetchTipos").mockResolvedValue([]);
    vi.spyOn(relacionesStore, "getFetchRelaciones").mockResolvedValue([]);

    const wrapper = mount(DashboardEjecutivo, {
      global: { plugins: [pinia], stubs: commonStubs },
    });
    await flushPromises();

    const snackbar = useSnackbar();
    // loading debe haberse apagado en finally (no bloquea la pantalla)
    expect(wrapper.find(".v-progress-stub").exists()).toBe(false);
    expect(snackbar.color.value).toBe("error");
    expect(consoleErrorSpy).toHaveBeenCalled();

    // Cambio en filtro dispara watcher cargarDashboard().catch(...) sin unhandled rejection
    snackbar.cerrar();
    wrapper.vm.filtroClase = "DIRECCIÓN";
    await flushPromises();
    expect(snackbar.color.value).toBe("error");

    // Selección de unidad dispara watcher cargarMetricasUnidad().catch(...) sin unhandled rejection
    snackbar.cerrar();
    wrapper.vm.selectedUnidadMetricaId = 101;
    await flushPromises();
    expect(wrapper.vm.loadingUnidadMetrica).toBe(false);
    expect(wrapper.vm.errorUnidadMetrica).toBe(true);
    expect(snackbar.color.value).toBe("error");
  });

  it("UnidadFormDialog.vue atrapa errores de scroll en búsqueda y rechazos en validación de confirm()", async () => {
    const scrollSpy = vi
      .spyOn(document, "getElementById")
      .mockReturnValue({
        scrollIntoView: () => {
          throw new Error("Fallo scrollIntoView");
        },
      });

    const wrapper = mount(UnidadFormDialog, {
      props: {
        modelValue: true,
        formData: {
          nombre: "Unidad Prueba",
          funciones: [],
          relacionesInternas: [],
          relacionesExternas: [],
          dependenciasFuncionales: [],
        },
        isEditMode: false,
        selectedNode: null,
        formValid: true,
        saving: false,
      },
      global: {
        plugins: [pinia],
        stubs: {
          ...commonStubs,
          "v-form": {
            template: "<form><slot /></form>",
            methods: {
              validate: () => Promise.reject(new Error("Fallo interno de validación")),
            },
          },
        },
      },
    });

    const snackbar = useSnackbar();

    // 1. Disparar búsqueda que falla dentro del nextTick().then(...)
    wrapper.vm.searchQuery = "cargos";
    await flushPromises();
    expect(snackbar.color.value).toBe("error");
    expect(snackbar.text.value).toContain("sección buscada");

    // 2. Disparar confirm() con validate() rechazando
    snackbar.cerrar();
    await wrapper.vm.confirm();
    await flushPromises();
    expect(snackbar.color.value).toBe("error");
    expect(snackbar.text.value).toContain("Fallo interno de validación");

    scrollSpy.mockRestore();
  });

  it("OrganigramaVueFlow.vue atrapa rechazos de API, cámara VueFlow y router sin bloquear el overlay", async () => {
    const unidadesStore = useAllUnidadesMofStore();
    const clasesStore = useAllClasesMofStore();
    const nivelesStore = useAllNivelesMofStore();
    const tiposStore = useAllTiposMofStore();
    const relacionesStore = useAllRelacionesMofStore();
    const cargosStore = useAllCargosMofStore();
    const configStore = useConfigMofStore();

    vi.spyOn(unidadesStore, "getFetchUnidades").mockRejectedValue(new Error("Red caída organigrama"));
    vi.spyOn(unidadesStore, "getDashboardStats").mockResolvedValue(null);
    vi.spyOn(clasesStore, "getFetchClases").mockResolvedValue([]);
    vi.spyOn(nivelesStore, "getFetchNiveles").mockResolvedValue([]);
    vi.spyOn(tiposStore, "getFetchTipos").mockResolvedValue([]);
    vi.spyOn(relacionesStore, "getFetchRelaciones").mockResolvedValue([]);
    vi.spyOn(cargosStore, "getFetchCargos").mockResolvedValue([]);
    vi.spyOn(configStore, "fetchConfig").mockResolvedValue(null);

    vueFlowMocks.zoomIn.mockRejectedValue(new Error("zoomIn failed"));
    vueFlowMocks.zoomOut.mockRejectedValue(new Error("zoomOut failed"));
    vueFlowMocks.fitView.mockRejectedValue(new Error("fitView failed"));
    routerPushMock.mockRejectedValue(new Error("router push failed"));

    const wrapper = mount(OrganigramaVueFlow, {
      global: { plugins: [pinia], stubs: commonStubs },
    });
    await flushPromises();

    const snackbar = useSnackbar();
    // Overlay de carga debe apagarse incluso ante error de montaje
    expect(wrapper.find('[data-test="graph-loading-overlay"]').attributes("data-loading")).toBe("false");
    expect(snackbar.color.value).toBe("error");

    // Probar controles de cámara rechazando
    snackbar.cerrar();
    wrapper.vm.handleZoomIn();
    await flushPromises();
    expect(snackbar.text.value).toContain("acercar el organigrama");

    snackbar.cerrar();
    wrapper.vm.handleZoomOut();
    await flushPromises();
    expect(snackbar.text.value).toContain("alejar el organigrama");

    snackbar.cerrar();
    wrapper.vm.handleResetZoom();
    await flushPromises();
    expect(snackbar.text.value).toContain("restablecer el zoom");

    // Probar router.push fallando en handleVolver
    snackbar.cerrar();
    const originalHistoryLength = window.history.length;
    Object.defineProperty(window.history, "length", { value: 1, configurable: true });
    wrapper.vm.handleVolver();
    await flushPromises();
    expect(snackbar.text.value).toContain("volver al listado");
    Object.defineProperty(window.history, "length", { value: originalHistoryLength, configurable: true });

    // Probar resetFilters con fitView rechazando
    snackbar.cerrar();
    consoleErrorSpy.mockClear();
    wrapper.vm.resetFilters();
    await flushPromises();
    expect(snackbar.color.value).toBe("error");
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[OrganigramaVueFlow] resetFilters:",
      expect.any(Error),
    );

    // Probar cambiarDependencia cuando updateNodo rechaza
    snackbar.cerrar();
    vi.spyOn(unidadesStore, "updateNodo").mockRejectedValue(new Error("Error 500 updateNodo"));
    wrapper.vm.unidadACambiar = 10;
    wrapper.vm.unidadDestino = 1;
    wrapper.vm.unidadRazon = "Reorganización aprobada por resolución";
    await wrapper.vm.cambiarDependencia();
    await flushPromises();
    expect(snackbar.color.value).toBe("error");
    expect(snackbar.text.value).toContain("Error 500 updateNodo");
  });
});
