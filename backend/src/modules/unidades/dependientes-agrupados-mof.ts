/**
 * Reglas del formato oficial del MOF para las secciones I, J y K del PDF:
 * ciertas clases (`tipo_unidad`) no se listan unidad por unidad sino con una
 * sola palabra. El Vicerrectorado tiene como dependientes lineales a todos los
 * Decanatos y su MOF dice "Facultades"; en la J dice "Vicedecanatos".
 */

export type ClaseAgrupadaMof = 'DECANATOS' | 'VICEDECANATOS';

/** Clase (descripción normalizada) → etiqueta del grupo en el MOF. */
export const GRUPOS_CLASE_MOF: readonly {
  clase: ClaseAgrupadaMof;
  etiqueta: string;
}[] = [
  { clase: 'DECANATOS', etiqueta: 'Facultades' },
  { clase: 'VICEDECANATOS', etiqueta: 'Vicedecanatos' },
];

/** Con una sola unidad de la clase se muestra su nombre, no el grupo. */
export const MIN_GRUPO_MOF = 2;

export type DependienteMof = {
  id: number;
  nombre?: string | null;
  sigla?: string | null;
  clase?: string | null;
};

export type ItemDependienteMof = {
  nombre?: string | null;
  sigla?: string | null;
};

/** "Vicedecanatos " → "VICEDECANATOS"; sin acentos ni espacios extra. */
export function normalizarClase(clase: string | null | undefined): string {
  return (clase ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function esClaseMof(
  clase: string | null | undefined,
  esperada: ClaseAgrupadaMof,
): boolean {
  return normalizarClase(clase) === esperada;
}

/**
 * Reemplaza las unidades de las clases agrupables por una sola línea al final
 * de la lista (en el orden de `GRUPOS_CLASE_MOF`), conservando el orden del
 * resto. Devuelve además los ids que entraron a cada grupo.
 */
export function agruparDependientesMof<T extends DependienteMof>(
  hijas: readonly T[],
): {
  items: (T | ItemDependienteMof)[];
  agrupadas: Partial<Record<ClaseAgrupadaMof, number[]>>;
} {
  const porClase = new Map<ClaseAgrupadaMof, T[]>();
  for (const h of hijas) {
    const grupo = GRUPOS_CLASE_MOF.find((g) => esClaseMof(h.clase, g.clase));
    if (!grupo) continue;
    if (!porClase.has(grupo.clase)) porClase.set(grupo.clase, []);
    porClase.get(grupo.clase)!.push(h);
  }

  const agrupadas: Partial<Record<ClaseAgrupadaMof, number[]>> = {};
  const colapsadas = new Set<number>();
  const grupos: ItemDependienteMof[] = [];
  for (const g of GRUPOS_CLASE_MOF) {
    const miembros = porClase.get(g.clase) ?? [];
    if (miembros.length < MIN_GRUPO_MOF) continue;
    agrupadas[g.clase] = miembros.map((m) => m.id);
    miembros.forEach((m) => colapsadas.add(m.id));
    grupos.push({ nombre: g.etiqueta, sigla: null });
  }

  return {
    items: [...hijas.filter((h) => !colapsadas.has(h.id)), ...grupos],
    agrupadas,
  };
}
