import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref } from "vue";

const pdfSpies = {
  gStateFactoryCalls: [],
  setGStateCalls: [],
};

vi.mock("jspdf", () => {
  return {
    default: class MockJsPDF {
      constructor() {
        this.internal = {
          pageSize: { getWidth: () => 297, getHeight: () => 210 },
        };
        // Arrow function: NO es constructor; invocar con `new` lanzaría TypeError
        this.GState = (params) => {
          pdfSpies.gStateFactoryCalls.push(params);
          return { __gState: true, ...params };
        };
      }
      setFillColor() {}
      setDrawColor() {}
      setTextColor() {}
      setFont() {}
      setFontSize() {}
      setLineWidth() {}
      setLineDashPattern() {}
      rect() {}
      roundedRect() {}
      line() {}
      circle() {}
      text() {}
      getTextWidth(str) {
        return String(str || "").length * 2;
      }
      splitTextToSize(str) {
        return [String(str || "")];
      }
      saveGraphicsState() {}
      restoreGraphicsState() {}
      setGState(gs) {
        pdfSpies.setGStateCalls.push(gs);
      }
      output() {
        return new Blob(["%PDF-1.4"], { type: "application/pdf" });
      }
    },
  };
});

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: vi.fn().mockResolvedValue(undefined), back: vi.fn() }),
  useRoute: () => ({ query: {} }),
}));

vi.mock("vuetify", () => ({
  useTheme: () => ({ global: { current: { value: { dark: false } } } }),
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

const flowNodesRef = ref([]);

vi.mock("@vue-flow/core", () => ({
  VueFlow: { template: '<div class="vue-flow-stub"><slot /></div>' },
  Handle: { template: "<div />" },
  BaseEdge: { template: "<div />" },
  getSmoothStepPath: () => ["M0,0"],
  useVueFlow: () => ({
    nodes: flowNodesRef,
    edges: ref([]),
    setNodes: (list) => {
      flowNodesRef.value = list;
    },
    setEdges: vi.fn(),
    fitView: vi.fn().mockResolvedValue(true),
    zoomIn: vi.fn().mockResolvedValue(true),
    zoomOut: vi.fn().mockResolvedValue(true),
    onNodeClick: vi.fn(),
  }),
}));

vi.mock("@vue-flow/background", () => ({
  Background: { template: "<div />" },
}));

vi.mock("@vue-flow/controls", () => ({
  Controls: { template: "<div />" },
}));

import OrganigramaVueFlow from "../OrganigramaVueFlow.vue";
import { useAllUnidadesMofStore } from "@/stores/unidades_mof";
import { useAllClasesMofStore } from "@/stores/clases_mof";
import { useAllNivelesMofStore } from "@/stores/niveles_mof";
import { useAllTiposMofStore } from "@/stores/tipos_mof";
import { useAllRelacionesMofStore } from "@/stores/relaciones_mof";
import { useAllCargosMofStore } from "@/stores/cargos_mof";
import { useConfigMofStore } from "@/stores/config_mof";

const stubs = {
  "v-card": { template: "<div><slot /></div>" },
  "v-card-title": { template: "<div><slot /></div>" },
  "v-card-subtitle": { template: "<div><slot /></div>" },
  "v-card-item": { template: "<div><slot /></div>" },
  "v-card-text": { template: "<div><slot /></div>" },
  "v-card-actions": { template: "<div><slot /></div>" },
  "v-row": { template: "<div><slot /></div>" },
  "v-col": { template: "<div><slot /></div>" },
  "v-btn": { template: "<button><slot /></button>" },
  "v-btn-toggle": { template: "<div><slot /></div>" },
  "v-btn-group": { template: "<div><slot /></div>" },
  "v-icon": { template: "<i />" },
  "v-divider": { template: "<hr />" },
  "v-spacer": { template: "<span />" },
  "v-chip": { template: "<span><slot /></span>" },
  "v-tooltip": { template: "<span><slot /></span>" },
  "v-menu": { template: "<div><slot /></div>" },
  "v-list": { template: "<div><slot /></div>" },
  "v-list-item": { template: "<div><slot /></div>" },
  "v-list-item-title": { template: "<div><slot /></div>" },
  "v-text-field": { template: "<div />" },
  "v-select": { template: "<div />" },
  "v-autocomplete": { template: "<div />" },
  "v-textarea": { template: "<div />" },
  "v-switch": { template: "<div />" },
  "v-dialog": { template: "<div><slot /></div>" },
  "v-navigation-drawer": { template: "<div><slot /></div>" },
  "v-table": { template: "<table><slot /></table>" },
  "v-alert": { template: "<div><slot /></div>" },
  "v-avatar": { template: "<div><slot /></div>" },
  "v-expansion-panels": { template: "<div><slot /></div>" },
  "v-expansion-panel": { template: "<div><slot /></div>" },
  "v-expansion-panel-title": { template: "<div><slot /></div>" },
  "v-expansion-panel-text": { template: "<div><slot /></div>" },
  "v-progress-linear": { template: "<div />" },
  "v-empty-state": { template: "<div><slot /></div>" },
  "v-container": { template: "<div><slot /></div>" },
  "v-form": { template: "<form><slot /></form>" },
  "v-color-picker": { template: "<div />" },
  UnidadFormDialog: { template: "<div />" },
  UnidadDeleteDialog: { template: "<div />" },
  UnidadDetailsDrawer: { template: "<div />" },
  UnidadActionsMenu: { template: "<div />" },
  MofLoadingOverlay: { template: "<div />" },
  HelpTooltip: { template: "<span />" },
};

describe("OrganigramaVueFlow - exportación PDF sin `new` sobre pdf.GState (MOF-SONAR-013)", () => {
  beforeEach(() => {
    pdfSpies.gStateFactoryCalls = [];
    pdfSpies.setGStateCalls = [];
    flowNodesRef.value = [];
    URL.createObjectURL = vi.fn(() => "blob:pdf-test");
    URL.revokeObjectURL = vi.fn();
    const originalCreateElement = Document.prototype.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag) => {
      if (tag === "a") {
        return { href: "", download: "", style: {}, click: vi.fn() };
      }
      return originalCreateElement(tag);
    });
    vi.spyOn(document.body, "appendChild").mockImplementation(() => {});
    vi.spyOn(document.body, "removeChild").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("invoca pdf.GState como método fábrica sin lanzar TypeError al exportar nodos no oficiales", async () => {
    const pinia = createPinia();
    setActivePinia(pinia);

    const unidadesStore = useAllUnidadesMofStore();
    const clasesStore = useAllClasesMofStore();
    const nivelesStore = useAllNivelesMofStore();
    const tiposStore = useAllTiposMofStore();
    const relacionesStore = useAllRelacionesMofStore();
    const cargosStore = useAllCargosMofStore();
    const configStore = useConfigMofStore();

    unidadesStore.unidades = [
      { id: 1, codigo: "1", nombre: "Rectorado", parent: null, oficial: true, isOficial: true },
      { id: 2, codigo: "1.1", nombre: "Unidad No Oficial", parent: 1, oficial: false, isOficial: false },
    ];

    vi.spyOn(unidadesStore, "getFetchUnidades").mockResolvedValue(unidadesStore.unidades);
    vi.spyOn(unidadesStore, "getDashboardStats").mockResolvedValue(null);
    vi.spyOn(clasesStore, "getFetchClases").mockResolvedValue([]);
    vi.spyOn(nivelesStore, "getFetchNiveles").mockResolvedValue([]);
    vi.spyOn(tiposStore, "getFetchTipos").mockResolvedValue([]);
    vi.spyOn(relacionesStore, "getFetchRelaciones").mockResolvedValue([]);
    vi.spyOn(cargosStore, "getFetchCargos").mockResolvedValue([]);
    vi.spyOn(configStore, "fetchConfig").mockResolvedValue(null);

    const wrapper = mount(OrganigramaVueFlow, {
      global: { plugins: [pinia], stubs },
    });
    await flushPromises();
    await new Promise((r) => setTimeout(r, 50));
    await flushPromises();

    // Activar modo analítico para que el nodo no oficial sea isGhost
    wrapper.vm.vistaModo = "analitico";
    await flushPromises();

    await wrapper.vm.exportarOrganigrama();

    expect(pdfSpies.gStateFactoryCalls.length).toBeGreaterThan(0);
    expect(pdfSpies.gStateFactoryCalls[0]).toEqual({ opacity: 0.45 });
    expect(pdfSpies.setGStateCalls[0]).toEqual({ __gState: true, opacity: 0.45 });
  });
});
