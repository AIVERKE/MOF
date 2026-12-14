import { describe, it, expect } from "vitest";
import { getVisibleUnits } from "../organigramaNavigation";

describe("organigramaNavigation - getVisibleUnits (MOF-SONAR-005)", () => {
  const sampleUnits = [
    { id: 1, nombre: "Rectorado", parent: null },
    { id: 2, nombre: "Vicerrectorado", parent: 1 },
    { id: 3, nombre: "Facultad de Ciencias", parent: 2 },
    { id: 4, nombre: "Carrera de Informática", parent: 3 },
  ];

  it("muestra raíz e hijos directos cuando activeNodeId es null o undefined", () => {
    const resNull = getVisibleUnits(sampleUnits, null);
    expect(resNull.isAtRoot).toBe(true);
    expect(resNull.visibleUnits.map((u) => u.id)).toEqual([1, 2]);

    const resUndef = getVisibleUnits(sampleUnits, undefined);
    expect(resUndef.isAtRoot).toBe(true);
    expect(resUndef.visibleUnits.map((u) => u.id)).toEqual([1, 2]);
  });

  it("resuelve correctamente activeNodeId numérico o string con espacios", () => {
    const resNum = getVisibleUnits(sampleUnits, 2);
    expect(resNum.isAtRoot).toBe(false);
    expect(resNum.activeNode?.id).toBe(2);
    expect(resNum.visibleUnits.map((u) => u.id)).toEqual([2, 3]);

    const resStr = getVisibleUnits(sampleUnits, " 2 ");
    expect(resStr.isAtRoot).toBe(false);
    expect(resStr.activeNode?.id).toBe(2);
    expect(resStr.visibleUnits.map((u) => u.id)).toEqual([2, 3]);
  });
});
