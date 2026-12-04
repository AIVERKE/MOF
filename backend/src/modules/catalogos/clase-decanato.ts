/**
 * Una clase (`tipo_unidad`) es de Decanato cuando su descripción menciona
 * "DECANATO" (ej: "DECANATOS", "VICEDECANATOS"). Se expone como `esDecanato`
 * en `GET /mof/clases`.
 */
export function esClaseDecanato(descripcion?: string | null): boolean {
  if (!descripcion) return false;
  return descripcion
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .includes('DECANATO');
}
