import { describe, it, expect, beforeEach, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import CargoCatalogDialog from "../CargoCatalogDialog.vue";
import { useAllCargosMofStore } from "@/stores/cargos_mof";

const stubs = {
  "v-dialog": { template: "<div><slot /></div>" },
  "v-card": { template: "<div><slot /></div>" },
  "v-card-title": { template: "<div><slot /></div>" },
  "v-card-text": { template: "<div><slot /></div>" },
  "v-card-actions": { template: "<div><slot /></div>" },
  "v-divider": { template: "<hr />" },
  "v-spacer": { template: "<span />" },
  "v-icon": { template: "<i />" },
  "v-text-field": { template: "<input />" },
  "v-textarea": { template: "<textarea />" },
  "v-checkbox": { template: '<input type="checkbox" />' },
  "v-btn": {
    props: ["disabled", "loading"],
    template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
};

describe("CargoCatalogDialog - normalización de nivelOrden (MOF-SONAR-005)", () => {
  let pinia;
  let cargosStore;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    cargosStore = useAllCargosMofStore();
    vi.spyOn(cargosStore, "createCargo").mockResolvedValue(true);
    vi.spyOn(cargosStore, "updateCargo").mockResolvedValue(true);
  });

  function mountDialog(props = {}) {
    return mount(CargoCatalogDialog, {
      props: {
        modelValue: true,
        cargo: null,
        initialName: "Director",
        ...props,
      },
      global: { plugins: [pinia], stubs },
    });
  }

  it("envía nivelOrden como null cuando cargoNivel es null o cadena vacía", async () => {
    const wrapper = mountDialog();

    wrapper.vm.cargoNivel = null;
    await wrapper.vm.saveCargo();
    expect(cargosStore.createCargo).toHaveBeenLastCalledWith("Director", null, true, null, null);

    wrapper.vm.cargoNivel = "";
    await wrapper.vm.saveCargo();
    expect(cargosStore.createCargo).toHaveBeenLastCalledWith("Director", null, true, null, null);

    wrapper.vm.cargoNivel = "   ";
    await wrapper.vm.saveCargo();
    expect(cargosStore.createCargo).toHaveBeenLastCalledWith("Director", null, true, null, null);
  });

  it("envía nivelOrden normalizado como number cuando cargoNivel es número o string numérico", async () => {
    const wrapper = mountDialog({
      cargo: { id: 10, nombre: "Decano", descripcion: "Cargo", activo: true, nivelOrden: 3 },
    });

    wrapper.vm.cargoNivel = "7";
    await wrapper.vm.saveCargo();
    expect(cargosStore.updateCargo).toHaveBeenLastCalledWith(10, "Decano", "Cargo", true, 7);

    wrapper.vm.cargoNivel = 12;
    await wrapper.vm.saveCargo();
    expect(cargosStore.updateCargo).toHaveBeenLastCalledWith(10, "Decano", "Cargo", true, 12);
  });

  it("bloquea el guardado cuando cargoNivel está fuera del rango 1..99", async () => {
    const wrapper = mountDialog();

    wrapper.vm.cargoNivel = 0;
    await wrapper.vm.saveCargo();
    expect(cargosStore.createCargo).not.toHaveBeenCalled();

    wrapper.vm.cargoNivel = 100;
    await wrapper.vm.saveCargo();
    expect(cargosStore.createCargo).not.toHaveBeenCalled();
  });
});
