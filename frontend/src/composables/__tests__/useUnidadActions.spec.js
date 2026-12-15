import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { useUnidadActions } from "../useUnidadActions";

describe("useUnidadActions", () => {
  let unidadesStore;
  let saveUnidad;
  let onRefresh;
  let addDialog;
  let deleteDialog;
  let selectedNode;

  beforeEach(() => {
    addDialog = ref(true);
    deleteDialog = ref(true);
    selectedNode = ref({ id: 10, nombre: "Nodo a Borrar" });
    onRefresh = vi.fn();
    saveUnidad = vi.fn().mockResolvedValue({ success: true });
    unidadesStore = {
      unidades: [
        { id: 10, nombre: "Nodo 10", parent: null },
        { id: 20, nombre: "Nodo 20", parent: 10 },
      ],
      deletePersonalUnidad: vi.fn().mockResolvedValue(true),
      deleteUnidad: vi.fn().mockResolvedValue(true),
      getFetchUnidades: vi.fn().mockResolvedValue([]),
      error: null,
    };
  });

  it("confirmAddItem: guarda exitosamente, cierra diálogo y ejecuta onRefresh con { force: true, targetNodeId }", async () => {
    saveUnidad.mockResolvedValue({ success: true, unidadId: 99 });
    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    const res = await actions.confirmAddItem();
    expect(res.success).toBe(true);
    expect(addDialog.value).toBe(false);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onRefresh).toHaveBeenCalledWith({ force: true, targetNodeId: 99 });
  });

  it("confirmAddItem: reenvía submittedData a saveUnidad cuando el diálogo emite un snapshot", async () => {
    saveUnidad.mockResolvedValue({ success: true, unidadId: 99 });
    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    const snapshot = { id: 10, nombre: "Unidad Editada" };
    const res = await actions.confirmAddItem(snapshot);
    expect(res.success).toBe(true);
    expect(saveUnidad).toHaveBeenCalledWith(snapshot);
  });

  it("confirmAddItem: usa selectedNode.id como fallback de targetNodeId si saveUnidad no retorna unidadId", async () => {
    saveUnidad.mockResolvedValue({ success: true });
    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    const res = await actions.confirmAddItem();
    expect(res.success).toBe(true);
    expect(onRefresh).toHaveBeenCalledWith({ force: true, targetNodeId: 10 });
  });

  it("confirmAddItem: si no hay onRefresh llama a unidadesStore.getFetchUnidades({ force: true })", async () => {
    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    const res = await actions.confirmAddItem();
    expect(res.success).toBe(true);
    expect(unidadesStore.getFetchUnidades).toHaveBeenCalledWith({ force: true });
  });

  it("confirmAddItem: si falla no cierra addDialog", async () => {
    saveUnidad.mockResolvedValue({ success: false, error: "Faltan campos obligatorios" });

    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    const res = await actions.confirmAddItem();
    expect(res.success).toBe(false);
    expect(addDialog.value).toBe(true);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("confirmDelete: previene la eliminación si tiene dependientes", async () => {
    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode, // id: 10 tiene como hijo a id: 20
    });

    await actions.confirmDelete();
    expect(unidadesStore.deleteUnidad).not.toHaveBeenCalled();
    expect(deleteDialog.value).toBe(false);
  });

  it("confirmDelete: elimina exitosamente si no tiene dependientes y llama onRefresh con { force: true }", async () => {
    selectedNode.value = { id: 20, nombre: "Nodo Hoja" }; // id: 20 no tiene hijos

    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    await actions.confirmDelete();
    expect(unidadesStore.deletePersonalUnidad).toHaveBeenCalledWith(20);
    expect(unidadesStore.deleteUnidad).toHaveBeenCalledWith(20);
    expect(deleteDialog.value).toBe(false);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onRefresh).toHaveBeenCalledWith({ force: true, targetNodeId: null });
  });

  it("confirmDelete: pasa parentId como targetNodeId a onRefresh al eliminar un hijo", async () => {
    selectedNode.value = { id: 20, nombre: "Nodo Hoja", parent: 10 };

    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    await actions.confirmDelete();
    expect(onRefresh).toHaveBeenCalledWith({ force: true, targetNodeId: 10 });
  });

  it("confirmDelete: si no hay onRefresh llama a unidadesStore.getFetchUnidades({ force: true })", async () => {
    selectedNode.value = { id: 20, nombre: "Nodo Hoja" };

    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    await actions.confirmDelete();
    expect(unidadesStore.getFetchUnidades).toHaveBeenCalledWith({ force: true });
  });

  it("confirmDelete: cierra deleteDialog si el backend devuelve error al eliminar", async () => {
    selectedNode.value = { id: 20, nombre: "Nodo Hoja" };
    unidadesStore.error = "Error de servidor";

    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog,
      deleteDialog,
      selectedNode,
    });

    await actions.confirmDelete();
    expect(deleteDialog.value).toBe(false);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("tolera refs de diálogo omitidos (undefined/null) sin lanzar error en confirmAddItem y confirmDelete", async () => {
    const itemToDelete = ref({ id: 20, nombre: "Nodo Hoja" });
    const actions = useUnidadActions({
      unidadesStore,
      saveUnidad,
      onRefresh,
      addDialog: undefined,
      deleteDialog: null,
      itemToDelete,
    });

    const addRes = await actions.confirmAddItem();
    expect(addRes.success).toBe(true);

    await expect(actions.confirmDelete()).resolves.toBeUndefined();
    expect(unidadesStore.deleteUnidad).toHaveBeenCalledWith(20);
  });
});
