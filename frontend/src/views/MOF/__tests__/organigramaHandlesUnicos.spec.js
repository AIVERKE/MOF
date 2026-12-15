import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref } from "vue";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

const captured = {
  nodes: [],
  edges: [],
};

vi.mock("@vue-flow/core", () => ({
  VueFlow: {
    props: ["nodes", "edges"],
    template: `
      <div class="vue-flow-stub">
        <div v-for="n in nodes" :key="n.id" class="node-wrapper">
          <slot name="node-custom" :data="n.data" :id="n.id" />
        </div>
      </div>
    `,
  },
  Handle: {
    props: ["id", "type", "position"],
    template: '<div class="handle-stub" :data-handleid="id" :data-type="type" :data-pos="position" />',
  },
  BaseEdge: { template: "<div />" },
  getSmoothStepPath: () => ["M0,0"],
  useVueFlow: () => ({
    nodes: ref([]),
    edges: ref([]),
    setNodes: (list) => {
      captured.nodes = list;
    },
    setEdges: (list) => {
      captured.edges = list;
    },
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
  "v-card-text": { template: "<div><slot /></div>" },
  "v-card-actions": { template: "<div><slot /></div>" },
  "v-row": { template: "<div><slot /></div>" },
  "v-col": { template: "<div><slot /></div>" },
  "v-btn": { template: "<button><slot /></button>" },
  "v-btn-toggle": { template: "<div><slot /></div>" },
  "v-icon": { template: "<i />" },
  "v-divider": { template: "<hr />" },
  "v-spacer": { template: "<span />" },
  "v-chip": { template: "<span><slot /></span>" },
  "v-tooltip": { template: "<span><slot /></span>" },
  "v-menu": { template: "<div><slot /></div>" },
  "v-list": { template: "<div><slot /></div>" },
  "v-list-item": { template: "<div><slot /></div>" },
  "v-text-field": { template: "<div />" },
  "v-select": { template: "<div />" },
  "v-autocomplete": { template: "<div />" },
  "v-textarea": { template: "<div />" },
  "v-switch": { template: "<div />" },
  "v-dialog": { template: "<div />" },
  "v-navigation-drawer": { template: "<div />" },
  "v-table": { template: "<table><slot /></table>" },
  "v-alert": { template: "<div><slot /></div>" },
  "v-avatar": { template: "<div><slot /></div>" },
  UnidadFormDialog: { template: "<div />" },
  UnidadDeleteDialog: { template: "<div />" },
  UnidadDetailsDrawer: { template: "<div />" },
  UnidadActionsMenu: { template: "<div />" },
  MofLoadingOverlay: { template: "<div />" },
  HelpTooltip: { template: "<span />" },
};

describe("OrganigramaVueFlow - handles con IDs únicos por nodo (MOF-SONAR-011)", () => {
  beforeEach(() => {
    captured.nodes = [];
    captured.edges = [];
  });

  it("el template de OrganigramaVueFlow.vue no contiene atributos id HTML estáticos duplicados", () => {
    const filePath = resolve(__dirname, "../OrganigramaVueFlow.vue");
    const source = readFileSync(filePath, "utf8");
    const templateMatch = source.match(/<template>[\s\S]*<\/template>/);
    expect(templateMatch).toBeTruthy();

    const staticIds = [...templateMatch[0].matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(staticIds).size).toBe(staticIds.length);
  });

  it("genera sourceHandle y targetHandle únicos por nodo que coinciden con cada Handle", async () => {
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
      { id: 1, codigo: "1", nombre: "Rectorado", parent: null, relacion: 1, oficial: true, isOficial: true },
      { id: 2, codigo: "1.1", nombre: "Vicerrectorado", parent: 1, relacion: 1, oficial: true, isOficial: true },
      { id: 3, codigo: "1.S1", nombre: "Asesoría Jurídica", parent: 1, relacion: 2, oficial: true, isOficial: true },
      { id: 4, codigo: "1.S2", nombre: "Auditoría Interna", parent: 1, relacion: 2, oficial: true, isOficial: true },
    ];
    relacionesStore.relaciones = [
      { id: 1, codigo: "L", nombre: "Lineal" },
      { id: 2, codigo: "S", nombre: "Staff" },
    ];

    vi.spyOn(unidadesStore, "getFetchUnidades").mockResolvedValue(unidadesStore.unidades);
    vi.spyOn(unidadesStore, "getDashboardStats").mockResolvedValue(null);
    vi.spyOn(clasesStore, "getFetchClases").mockResolvedValue([]);
    vi.spyOn(nivelesStore, "getFetchNiveles").mockResolvedValue([]);
    vi.spyOn(tiposStore, "getFetchTipos").mockResolvedValue([]);
    vi.spyOn(relacionesStore, "getFetchRelaciones").mockResolvedValue(relacionesStore.relaciones);
    vi.spyOn(cargosStore, "getFetchCargos").mockResolvedValue([]);
    vi.spyOn(configStore, "fetchConfig").mockResolvedValue(null);

    mount(OrganigramaVueFlow, {
      global: { plugins: [pinia], stubs },
    });
    await flushPromises();
    await new Promise((r) => setTimeout(r, 50));
    await flushPromises();

    expect(captured.edges.length).toBe(3);

    const edgeToRegular = captured.edges.find((e) => e.target === "2");
    expect(edgeToRegular).toBeTruthy();
    expect(edgeToRegular.sourceHandle).toBe("source-bottom-1");
    expect(edgeToRegular.targetHandle).toBe("target-top-2");

    const edgeToStaffRight = captured.edges.find((e) => e.target === "3");
    expect(edgeToStaffRight).toBeTruthy();
    expect(edgeToStaffRight.sourceHandle).toBe("source-bottom-1");
    expect(edgeToStaffRight.targetHandle).toBe("target-left-3");

    const edgeToStaffLeft = captured.edges.find((e) => e.target === "4");
    expect(edgeToStaffLeft).toBeTruthy();
    expect(edgeToStaffLeft.sourceHandle).toBe("source-bottom-1");
    expect(edgeToStaffLeft.targetHandle).toBe("target-right-4");

    const targetHandles = captured.edges.map((e) => e.targetHandle);
    expect(new Set(targetHandles).size).toBe(targetHandles.length);
  });
});
