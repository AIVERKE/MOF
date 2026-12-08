import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import ProgramaGruposList from "../ProgramaGruposList.vue";

const stubs = {
  "v-chip": { template: `<span class="v-chip-stub"><slot /></span>` },
  "v-icon": { template: `<i><slot /></i>` },
  "v-divider": { template: `<hr />` },
};

const grupos = [
  {
    tipo: "Programa Investigación",
    cantidad: 1,
    programas: [
      {
        id: 6,
        nombre: "Química Computacional",
        detalle: "Modelado molecular",
        resolucion: "Res. HCF 1/2026",
        unidades: [
          { id: 21, sigla: "INF", nombre: "CARRERA DE INFORMÁTICA" },
          { id: 22, sigla: "-", nombre: "CARRERA DE QUÍMICA" },
        ],
      },
    ],
  },
];

describe("ProgramaGruposList.vue", () => {
  it("muestra tipo, programa y las otras unidades del programa conjunto", () => {
    const wrapper = mount(ProgramaGruposList, {
      props: { grupos, unidadActualId: 21 },
      global: { stubs },
    });
    const texto = wrapper.text();
    expect(texto).toContain("Programa Investigación");
    expect(texto).toContain("Química Computacional");
    expect(texto).toContain("Modelado molecular");
    expect(texto).toContain("Resolución: Res. HCF 1/2026");
    expect(texto).toContain("Programa conjunto con:");

    const chips = wrapper.findAll(".v-chip-stub").map((c) => c.text());
    // Contador del grupo + solo la otra unidad (sin sigla útil: su nombre).
    expect(chips).toEqual(["1", "CARRERA DE QUÍMICA"]);
  });

  it("muestra nombre y sigla cuando la unidad conjunta tiene ambos", () => {
    const wrapper = mount(ProgramaGruposList, {
      props: { grupos, unidadActualId: 22 },
      global: { stubs },
    });
    const chips = wrapper.findAll(".v-chip-stub").map((c) => c.text());
    expect(chips).toEqual(["1", "CARRERA DE INFORMÁTICA (INF)"]);
  });

  it("sin grupos no muestra nada", () => {
    const wrapper = mount(ProgramaGruposList, {
      props: { grupos: [] },
      global: { stubs },
    });
    expect(wrapper.text()).toBe("");
  });
});
