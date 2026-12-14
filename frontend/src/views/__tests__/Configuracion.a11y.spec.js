import { describe, it, expect, beforeEach, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

vi.mock("vuetify", () => ({
  useTheme: () => ({
    change: vi.fn(),
    global: { current: { value: { dark: false } } },
  }),
}));

import Configuracion from "../Configuracion.vue";
import { useAuthStore } from "@/stores/auth";
import { useConfigMofStore } from "@/stores/config_mof";

const stubs = {
  "v-container": { template: "<div><slot /></div>" },
  "v-row": { template: "<div><slot /></div>" },
  "v-col": { template: "<div><slot /></div>" },
  "v-card": { template: "<div><slot /></div>" },
  "v-card-title": { template: "<div><slot /></div>" },
  "v-card-subtitle": { template: "<div><slot /></div>" },
  "v-card-text": { template: "<div><slot /></div>" },
  "v-card-actions": { template: "<div><slot /></div>" },
  "v-progress-linear": { template: "<div />" },
  "v-avatar": { template: "<div><slot /></div>" },
  "v-divider": { template: "<hr />" },
  "v-spacer": { template: "<span />" },
  "v-icon": { template: "<i />" },
  "v-chip": { template: "<span><slot /></span>" },
  "v-alert": { template: "<div><slot /></div>" },
  "v-tabs": { template: "<div><slot /></div>" },
  "v-tab": { template: "<button><slot /></button>" },
  "v-tabs-window": { template: "<div><slot /></div>" },
  "v-tabs-window-item": { template: "<div><slot /></div>" },
  "v-list": { template: "<div><slot /></div>" },
  "v-list-item": { template: "<div><slot /><slot name='prepend' /><slot name='append' /></div>" },
  "v-list-item-title": { template: "<div><slot /></div>" },
  "v-list-item-subtitle": { template: "<div><slot /></div>" },
  "v-switch": { template: "<div />" },
  "v-text-field": { template: "<div />" },
  "v-select": { template: "<div />" },
  "v-btn": { template: "<button><slot /></button>" },
};

describe("Configuracion.vue - etiquetas accesibles en inputs de color (MOF-SONAR-010)", () => {
  let pinia;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);

    const authStore = useAuthStore();
    authStore.user = { nombre: "Admin", email: "admin@admin.com", roles: ["ADMIN"] };

    const configStore = useConfigMofStore();
    vi.spyOn(configStore, "fetchConfig").mockResolvedValue(null);
    configStore.isLoaded = true;
  });

  it("todos los inputs nativos de color cuentan con aria-label no vacío y actualizan su valor", async () => {
    const wrapper = mount(Configuracion, {
      global: { plugins: [pinia], stubs },
    });
    await flushPromises();

    const colorInputs = wrapper.findAll('input[type="color"]');
    const expectedTotal =
      wrapper.vm.formPaleta.flat().length + wrapper.vm.formPaletaNodos.length;
    expect(colorInputs.length).toBeGreaterThan(0);
    expect(colorInputs.length).toBe(expectedTotal);

    for (const input of colorInputs) {
      const ariaLabel = input.attributes("aria-label");
      expect(ariaLabel).toBeTruthy();
      expect(ariaLabel.trim().length).toBeGreaterThan(0);
    }

    // Verificar actualización funcional en paleta y paleta de nodos
    const paletaCount = wrapper.vm.formPaleta.flat().length;
    await colorInputs[0].setValue("#FF0000");
    expect(wrapper.vm.formPaleta[0][0].toLowerCase()).toBe("#ff0000");

    await colorInputs[paletaCount].setValue("#00FF00");
    expect(wrapper.vm.formPaletaNodos[0].toLowerCase()).toBe("#00ff00");
  });
});
