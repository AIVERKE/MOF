import { describe, it, expect, beforeEach, vi } from "vitest";
import { nextTick } from "vue";
import { mount } from "@vue/test-utils";
import { setActivePinia, createPinia } from "pinia";
import UnidadFormDialog from "../UnidadFormDialog.vue";
import { useAllUnidadesMofStore } from "@/stores/unidades_mof";
import { useAllClasesMofStore } from "@/stores/clases_mof";

vi.mock("@/composables/useResponsive", () => ({
  useResponsive: () => ({ smAndDown: { value: false } }),
}));

const mockMostrar = vi.fn();
vi.mock("@/composables/useSnackbar", () => ({
  useSnackbar: () => ({ mostrar: mockMostrar }),
}));

const stubs = {
  "v-dialog": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="v-dialog-stub" :data-open="modelValue"><slot /></div>`,
  },
  "v-card": { template: `<div class="v-card-stub"><slot /></div>` },
  "v-card-title": { template: `<div class="v-card-title-stub"><slot /></div>` },
  "v-card-text": { template: `<div class="v-card-text-stub"><slot /></div>` },
  "v-card-actions": { template: `<div class="v-card-actions-stub"><slot /></div>` },
  "v-form": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    methods: {
      validate: vi.fn().mockResolvedValue({ valid: true }),
      resetValidation: vi.fn(),
    },
    template: `<form class="v-form-stub"><slot /></form>`,
  },
  "v-row": { template: `<div><slot /></div>` },
  "v-col": { template: `<div><slot /></div>` },
  "v-divider": { template: `<hr />` },
  "v-spacer": { template: `<div />` },
  "v-alert": { template: `<div><slot /></div>` },
  "v-icon": { template: `<i><slot /></i>` },
  "v-tooltip": { template: `<span><slot /></span>` },
  "v-expand-transition": { template: `<div><slot /></div>` },
  "v-table": { template: `<table><slot /></table>` },
  "v-avatar": {
    props: ["color"],
    emits: ["click"],
    template: `<button type="button" class="v-avatar-stub" :data-color="color" @click="$emit('click')"><slot /></button>`,
  },
  "v-chip": {
    emits: ["click", "click:close"],
    template: `<span class="v-chip-stub" @click="$emit('click')"><slot /><button type="button" class="chip-close" @click.stop="$emit('click:close')">x</button></span>`,
  },
  "v-menu": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="v-menu-stub"><slot name="activator" :props="{}" /><slot /></div>`,
  },
  "v-color-picker": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="v-color-picker-stub" :data-color="modelValue" />`,
  },
  "v-btn": {
    props: ["disabled", "loading", "value"],
    emits: ["click"],
    template: `<button type="button" :disabled="disabled" @click="$emit('click')"><slot /></button>`,
  },
  "v-btn-toggle": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="v-btn-toggle-stub" :data-value="modelValue"><slot /></div>`,
  },
  "v-text-field": {
    props: ["modelValue", "label"],
    emits: ["update:modelValue", "click:clear"],
    template: `
      <div class="v-text-field-stub" :data-label="label">
        <input
          :aria-label="label"
          :value="modelValue ?? ''"
          @input="$emit('update:modelValue', $event.target.value)"
        />
      </div>
    `,
  },
  "v-textarea": {
    props: ["modelValue", "label"],
    emits: ["update:modelValue"],
    template: `
      <div class="v-textarea-stub" :data-label="label">
        <textarea
          :aria-label="label"
          :value="modelValue ?? ''"
          @input="$emit('update:modelValue', $event.target.value)"
        />
      </div>
    `,
  },
  "v-date-input": {
    props: ["modelValue", "label"],
    emits: ["update:modelValue"],
    template: `<div class="v-date-input-stub" :data-label="label" />`,
  },
  "v-switch": {
    props: ["modelValue", "label", "disabled"],
    emits: ["update:modelValue"],
    template: `
      <input
        type="checkbox"
        class="v-switch-stub"
        :aria-label="label"
        :checked="Boolean(modelValue)"
        :disabled="disabled"
        @change="$emit('update:modelValue', $event.target.checked)"
      />
    `,
  },
  SelectAllRelaciones: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="select-relaciones-stub" :data-value="modelValue" />`,
  },
  SelectAllTipos: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="select-tipos-stub" :data-value="modelValue" />`,
  },
  SelectAllNiveles: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="select-niveles-stub" :data-value="modelValue" />`,
  },
  SelectAllClases: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="select-clases-stub" :data-value="modelValue" />`,
  },
  SelectAllUnidades: {
    props: ["modelValue", "customTexts", "label"],
    emits: ["update:modelValue", "update:customTexts"],
    template: `<div class="select-unidades-stub" :data-label="label" />`,
  },
  CargosUnidadTable: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="cargos-table-stub" :data-count="(modelValue || []).length" />`,
  },
  UnidadInventarioTable: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    data() {
      return { saveAttempted: false };
    },
    methods: {
      validate: () => true,
    },
    template: `<div class="inventario-table-stub" :data-count="(modelValue || []).length" />`,
  },
  UnidadSiaTable: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<div class="sia-table-stub" :data-count="(modelValue || []).length" />`,
  },
  UnidadProgramaTable: {
    props: ["modelValue", "unidadesDisponibles"],
    emits: ["update:modelValue"],
    data() {
      return { saveAttempted: false };
    },
    methods: {
      validate: () => true,
    },
    template: `<div class="programa-table-stub" :data-count="(modelValue || []).length" />`,
  },
  HelpTooltip: { template: `<span />` },
};

function createSampleFormData(overrides = {}) {
  return {
    id: 10,
    nombre: "Carrera de Informática",
    sigla: "INF",
    codigo: "FCPN-INF",
    resCreacion: "RES-001",
    fecCreacion: new Date("2020-05-15T00:00:00.000Z"),
    objetivo: "Formar profesionales",
    funciones: [
      { id: 101, tempId: "101", funcion: "Docencia", baseLegal: "Art. 1", orden: 1 },
      { id: 102, tempId: "102", funcion: "Investigación", baseLegal: "Art. 2", orden: 2 },
    ],
    es_desconcentrada: true,
    dependenciasFuncionales: [20, 30],
    tipo: 1,
    nivel: 2,
    relacion: 1,
    clase: 28,
    cargos: [{ assignmentId: "1", cargoId: "5", nombre: "DIRECTOR", nivelOrden: 5 }],
    inventarios: [{ id: 1, descripcion: "Servidor", cantidad: 2 }],
    sia: [{ id: 1, aprobados: 100, reprobados: 10, matriculados: 110 }],
    programas: [
      {
        id: 1,
        tipoId: 1,
        tipo: "Académico",
        nombre: "Programa Base",
        detalle: "Detalle inicial",
        resolucion: "RES-10",
        unidadIds: [20],
      },
    ],
    es_troncal: false,
    es_sub_troncal: true,
    es_subtroncal: true,
    lado: "IZQUIERDA",
    ejecucionPoa: "85%",
    ejecucionPresupuestaria: "80%",
    cargaHorariaProgramada: "100",
    cargaHorariaEjecutada: "95",
    ubicacion: "Monoblock",
    infraestructura: "Edificio A",
    tramitesAtendidos: "500",
    planificacionEstrategicaAplica: true,
    planificacionEstrategicaValor: 75.5,
    planificacionEstrategica: "Plan 2026",
    relacionesInternas: [{ id: 1, relacionadaId: 20, nombre: "Decanato", sigla: "DEC" }],
    coordinacionesInternas: [{ id: 1, descripcion: "Comité Académico" }],
    relacionesExternas: [{ id: 1, descripcion: "Ministerio de Educación" }],
    color: "#1976D2",
    oficial: true,
    ...overrides,
  };
}

function deepFreeze(obj) {
  if (obj === null || typeof obj !== "object" || obj instanceof Date) return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

describe("UnidadFormDialog.vue - inmutabilidad de props (MOF-SONAR-002)", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockMostrar.mockReset();

    const unidadesStore = useAllUnidadesMofStore();
    unidadesStore.unidades = [
      { id: 10, nombre: "Carrera de Informática", sigla: "INF", codigo: "FCPN-INF" },
      { id: 20, nombre: "Decanato FCPN", sigla: "DEC", codigo: "FCPN" },
      { id: 30, nombre: "Instituto de Investigaciones", sigla: "IIF", codigo: "FCPN-IIF" },
    ];

    const clasesStore = useAllClasesMofStore();
    clasesStore.clases = [
      { id: 24, descripcion: "Facultad", esCarrera: false, color: "#1565C0" },
      { id: 28, descripcion: "Carrera", esCarrera: true, color: "#2E7D32" },
    ];
  });

  it("no muta props.formData (ni objetos/arrays anidados) al editar múltiples secciones y cancelar", async () => {
    const parentFormData = deepFreeze(createSampleFormData());
    const originalSnapshot = JSON.stringify(parentFormData);

    const wrapper = mount(UnidadFormDialog, {
      props: {
        modelValue: true,
        formData: parentFormData,
        isEditMode: true,
        formValid: true,
        saving: false,
      },
      global: { stubs },
    });
    await nextTick();

    // 1. Datos generales
    await wrapper.find('input[aria-label="Nombre de la Unidad"]').setValue("Nombre Editado");
    await wrapper.find('input[aria-label="Sigla (ej: FCPN)"]').setValue("EDIT");
    await wrapper.find('textarea[aria-label="Objetivo Institucional"]').setValue("Objetivo cambiado");

    // 2. Inventarios, SIA, Programas, Cargos (emitiendo update:modelValue desde tablas hijas)
    wrapper.findComponent(stubs.UnidadInventarioTable).vm.$emit("update:modelValue", [
      { id: 1, descripcion: "Servidor Editado", cantidad: 9 },
      { id: null, descripcion: "Nuevo ítem", cantidad: 3 },
    ]);
    wrapper.findComponent(stubs.UnidadSiaTable).vm.$emit("update:modelValue", [
      { id: 1, aprobados: 200, reprobados: 5, matriculados: 205 },
    ]);
    wrapper.findComponent(stubs.UnidadProgramaTable).vm.$emit("update:modelValue", [
      { id: null, tipoId: 1, nombre: "Nuevo Programa", detalle: "", resolucion: "", unidadIds: [30] },
    ]);
    wrapper.findComponent(stubs.CargosUnidadTable).vm.$emit("update:modelValue", []);

    // 3. Relaciones externas (agregar y quitar)
    await wrapper
      .find('input[aria-label="Nueva entidad o coordinación externa..."]')
      .setValue("CEUB");
    const addRelBtn = wrapper.findAll("button").find((b) => b.text().trim() === "Agregar");
    await addRelBtn.trigger("click");

    // 4. Desconcentrada OFF (watcher debe limpiar dependenciasFuncionales SOLO en copia local)
    const switches = wrapper.findAll(".v-switch-stub");
    await switches[0].setValue(false); // es_desconcentrada
    await nextTick();

    // 5. Troncal ON (watcher debe desactivar sub_troncal SOLO en copia local)
    await wrapper.find('input[aria-label="¿Troncal Principal?"]').setValue(true);
    await nextTick();

    // 6. Color y oficial
    const clearColorBtn = wrapper
      .findAll("button")
      .find((b) => b.text().includes("Usar color de la Clase"));
    await clearColorBtn.trigger("click");

    // 7. Cancelar
    const cancelBtn = wrapper.findAll("button").find((b) => b.text().trim() === "Cancelar");
    await cancelBtn.trigger("click");

    expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
    expect(wrapper.emitted("confirm")).toBeFalsy();
    // Verificación estricta de inmutabilidad profunda del objeto del padre
    expect(JSON.stringify(parentFormData)).toBe(originalSnapshot);
    expect(parentFormData.fecCreacion).toBeInstanceOf(Date);
    expect(parentFormData.dependenciasFuncionales).toEqual([20, 30]);
    expect(parentFormData.inventarios).toHaveLength(1);
    expect(parentFormData.programas).toHaveLength(1);
    expect(parentFormData.relacionesExternas).toHaveLength(1);

    // 8. Reabrir el diálogo → los campos vuelven a los valores originales del padre
    await wrapper.setProps({ modelValue: false });
    await wrapper.setProps({ modelValue: true });
    await nextTick();

    expect(wrapper.find('input[aria-label="Nombre de la Unidad"]').element.value).toBe(
      "Carrera de Informática",
    );
    expect(wrapper.find(".inventario-table-stub").attributes("data-count")).toBe("1");
    expect(wrapper.find(".cargos-table-stub").attributes("data-count")).toBe("1");
  });

  it("emite en confirm un snapshot clonado con los cambios (preservando Date) sin mutar props.formData", async () => {
    const parentFormData = deepFreeze(createSampleFormData());

    const wrapper = mount(UnidadFormDialog, {
      props: {
        modelValue: true,
        formData: parentFormData,
        isEditMode: true,
        formValid: true,
        saving: false,
      },
      global: { stubs },
    });
    await nextTick();

    await wrapper.find('input[aria-label="Nombre de la Unidad"]').setValue("Carrera Actualizada");
    wrapper.findComponent(stubs.UnidadInventarioTable).vm.$emit("update:modelValue", [
      { id: 1, descripcion: "Servidor", cantidad: 2 },
      { id: null, descripcion: "Proyector", cantidad: 4 },
    ]);
    await nextTick();

    const saveBtn = wrapper.findAll("button").find((b) => b.text().includes("Guardar Unidad"));
    await saveBtn.trigger("click");
    await nextTick();

    const confirmEvents = wrapper.emitted("confirm");
    expect(confirmEvents).toBeTruthy();
    expect(confirmEvents).toHaveLength(1);

    const emittedPayload = confirmEvents[0][0];
    expect(emittedPayload.nombre).toBe("Carrera Actualizada");
    expect(emittedPayload.inventarios).toHaveLength(2);
    expect(emittedPayload.inventarios[1].descripcion).toBe("Proyector");
    expect(emittedPayload.fecCreacion).toBeInstanceOf(Date);
    expect(emittedPayload.fecCreacion.toISOString()).toBe("2020-05-15T00:00:00.000Z");
    expect(emittedPayload.fecCreacion).not.toBe(parentFormData.fecCreacion);

    // El padre nunca fue mutado
    expect(parentFormData.nombre).toBe("Carrera de Informática");
    expect(parentFormData.inventarios).toHaveLength(1);
  });

  it("re-hidrata correctamente en aperturas consecutivas con distintas unidades y oculta SIA si cambia de Carrera a Facultad", async () => {
    const carreraData = deepFreeze(createSampleFormData({ id: 10, nombre: "Informática", clase: 28 }));
    const facultadData = deepFreeze(
      createSampleFormData({ id: 20, nombre: "Facultad FCPN", clase: 24, sia: [] }),
    );

    const wrapper = mount(UnidadFormDialog, {
      props: {
        modelValue: true,
        formData: carreraData,
        isEditMode: true,
        formValid: true,
        saving: false,
      },
      global: { stubs },
    });
    await nextTick();

    expect(wrapper.find("#section-sia").exists()).toBe(true);
    expect(wrapper.find('input[aria-label="Nombre de la Unidad"]').element.value).toBe("Informática");

    // Cerrar y abrir con otra unidad (Facultad)
    await wrapper.setProps({ modelValue: false });
    await wrapper.setProps({ formData: facultadData, modelValue: true });
    await nextTick();

    expect(wrapper.find("#section-sia").exists()).toBe(false);
    expect(wrapper.find('input[aria-label="Nombre de la Unidad"]').element.value).toBe("Facultad FCPN");
  });

  it("permite agregar y eliminar funciones localmente (descartables al cancelar) y emite mover-arriba con funcionId para persistencia inmediata", async () => {
    const parentFormData = deepFreeze(createSampleFormData());

    const wrapper = mount(UnidadFormDialog, {
      props: {
        modelValue: true,
        formData: parentFormData,
        isEditMode: true,
        formValid: true,
        saving: false,
      },
      global: { stubs },
    });
    await nextTick();

    // Mover segunda función (id: 102) hacia arriba → actualiza orden local y emite mover-arriba con funcionId
    const rowsBefore = wrapper.findAll("tbody tr");
    expect(rowsBefore).toHaveLength(2);
    expect(rowsBefore[0].text()).toContain("Docencia");
    expect(rowsBefore[1].text()).toContain("Investigación");

    const moveUpBtnSecondRow = rowsBefore[1].findAll("button")[0];
    await moveUpBtnSecondRow.trigger("click");
    await nextTick();

    expect(wrapper.emitted("mover-arriba")).toEqual([[{ index: 1, funcionId: 102 }]]);
    const rowsAfterMove = wrapper.findAll("tbody tr");
    expect(rowsAfterMove[0].text()).toContain("Investigación");
    expect(rowsAfterMove[1].text()).toContain("Docencia");

    // Eliminar primera fila localmente (no emite remove-funcion ni muta props.formData)
    const deleteBtnFirstRow = rowsAfterMove[0].findAll("button")[3];
    await deleteBtnFirstRow.trigger("click");
    await nextTick();

    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(wrapper.emitted("remove-funcion")).toBeFalsy();
    expect(parentFormData.funciones).toHaveLength(2);
  });

  it("el encabezado del diálogo no usa tabindex sobre elemento no interactivo (MOF-SONAR-012)", async () => {
    const wrapper = mount(UnidadFormDialog, {
      props: {
        modelValue: true,
        formData: createSampleFormData(),
        isEditMode: true,
        formValid: true,
        saving: false,
      },
      global: { stubs },
    });
    await nextTick();

    const heading = wrapper.find(".unidad-dialog-title-wrapper");
    expect(heading.exists()).toBe(true);
    expect(heading.attributes("role")).toBe("heading");
    expect(heading.attributes("aria-level")).toBe("2");
    expect(heading.attributes("tabindex")).toBeUndefined();
    expect(wrapper.findAll("[tabindex]").length).toBe(0);
  });
});
