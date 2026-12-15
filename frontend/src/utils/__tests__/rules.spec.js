import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { rules, FEC_CREACION_MIN, fecCreacionMax } from "../rules";

const MENSAJE = "La fecha de creación debe estar entre 01/01/1500 y 31/12/2026";

describe("rules.fechaCreacionRango", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("expone los límites del rango", () => {
    expect(FEC_CREACION_MIN).toBe("1500-01-01");
    expect(fecCreacionMax()).toBe("2026-12-31");
  });

  it.each([null, undefined, ""])("acepta un valor vacío (%p)", (value) => {
    expect(rules.fechaCreacionRango(value)).toBe(true);
  });

  it.each(["1500-01-01", "1825-01-01", "1990-05-10", "2026-12-31"])("acepta %p", (value) => {
    expect(rules.fechaCreacionRango(new Date(`${value}T00:00:00`))).toBe(true);
  });

  it.each(["1499-12-31", "1400-05-01", "2027-01-01", "4000-01-01"])("rechaza %p", (value) => {
    expect(rules.fechaCreacionRango(new Date(`${value}T00:00:00`))).toBe(MENSAJE);
  });

  it("acepta un objeto Date del selector (medianoche local)", () => {
    expect(rules.fechaCreacionRango(new Date(1990, 4, 10))).toBe(true);
  });

  it("rechaza una fecha inválida", () => {
    expect(rules.fechaCreacionRango("no es fecha")).toBe(MENSAJE);
  });
});

describe("rules.codigo", () => {
  it("requiere un valor no vacío", () => {
    expect(rules.codigo("")).toBe("El código es requerido");
    expect(rules.codigo(null)).toBe("El código es requerido");
    expect(rules.codigo(undefined)).toBe("El código es requerido");
    expect(rules.codigo("   ")).toBe("El código es requerido");
  });

  it.each([
    "1.2.3",
    "1.2 A/B",
    "COD-01 #2",
    "FAC-CIEN",
    "1.2.3.4 (PROV)",
  ])("acepta texto libre con espacios y símbolos (%p)", (codigo) => {
    expect(rules.codigo(codigo)).toBe(true);
  });
});

describe("rules.email (MOF-SONAR-014)", () => {
  it.each([null, undefined, ""])("requiere valor cuando está vacío (%p)", (val) => {
    expect(rules.email(val)).toBe("Este campo es requerido");
  });

  it.each([
    "admin@admin.com",
    "usuario.prueba@fcpn.edu.bo",
    "nombre+tag@sub.dominio.org",
    "a@b.co",
  ])("acepta correos válidos (%p)", (email) => {
    expect(rules.email(email)).toBe(true);
  });

  it.each([
    "   ",
    "sin-arroba.com",
    "@dominio.com",
    "usuario@",
    "usuario@dominio",
    "usuario@.dominio.com",
    "usuario@dominio.com.",
    "usuario@dom..inio.com",
    "a@b@c.com",
    "con espacio@dominio.com",
    `${"a".repeat(250)}@b.com`,
  ])("rechaza correos inválidos (%p)", (email) => {
    expect(rules.email(email)).toBe("Ingrese un email válido");
  });

  it("evalúa cadenas patológicas largas en tiempo lineal sin ReDoS", () => {
    const adversarial = `a@${".".repeat(100000)} `;
    const start = performance.now();
    const res = rules.email(adversarial);
    const elapsedMs = performance.now() - start;

    expect(res).toBe("Ingrese un email válido");
    expect(elapsedMs).toBeLessThan(50);
  });
});
