<script setup>
import { ref, watch, computed, nextTick } from "vue";
import { rules, FEC_CREACION_MIN, fecCreacionMax } from "@/utils/rules";
import { swatches, getUsedColors, isClaseCarrera } from "@/utils/mofHelpers";
import { getEmptyFormData, toRelId } from "@/utils/mofMappers";
import { useAllUnidadesMofStore } from "@/stores/unidades_mof";
import { useAllClasesMofStore } from "@/stores/clases_mof";

// Componentes de selección
import SelectAllRelaciones from "../relaciones/SelectAllRelaciones.vue";
import SelectAllTipos from "../tipos/SelectAllTipos.vue";
import SelectAllNiveles from "../niveles/SelectAllNiveles.vue";
import SelectAllUnidades from "./SelectAllUnidades.vue";
import CargosUnidadTable from "../cargos/CargosUnidadTable.vue";
import UnidadInventarioTable from "./UnidadInventarioTable.vue";
import UnidadSiaTable from "./UnidadSiaTable.vue";
import UnidadProgramaTable from "./UnidadProgramaTable.vue";
import SelectAllClases from "../clases/SelectAllClases.vue";
import { hints } from "@/config/hints";
import HelpTooltip from "@/components/HelpTooltip.vue";
import { useResponsive } from "@/composables/useResponsive";
import { useSnackbar } from "@/composables/useSnackbar";

const { smAndDown } = useResponsive();
const { mostrar } = useSnackbar();
const inventarioTableRef = ref(null);
const programaTableRef = ref(null);

const props = defineProps({
  modelValue: Boolean,
  formData: Object,
  isEditMode: Boolean,
  selectedNode: Object,
  formValid: Boolean,
  saving: Boolean,
});

const emit = defineEmits([
  "update:modelValue",
  "update:formValid",
  "update:formData",
  "confirm",
  "add-funcion",
  "edit-funcion",
  "remove-funcion",
  "mover-arriba",
  "mover-abajo",
]);

function deepCloneValue(value) {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepCloneValue(item));
  }
  const cloned = {};
  for (const key of Object.keys(value)) {
    cloned[key] = deepCloneValue(value[key]);
  }
  return cloned;
}

function cloneFormData(source) {
  const base = getEmptyFormData();
  if (!source || typeof source !== "object") {
    return base;
  }
  const cloned = deepCloneValue(source);
  for (const key of Object.keys(cloned)) {
    if (cloned[key] !== undefined) {
      base[key] = cloned[key];
    }
  }
  if (base.es_troncal) {
    if (!base.lado) {
      base.lado = "AUTOMATICO";
    }
    base.es_sub_troncal = false;
    base.es_subtroncal = false;
  } else {
    const isSub = Boolean(base.es_sub_troncal || base.es_subtroncal);
    base.es_sub_troncal = isSub;
    base.es_subtroncal = isSub;
  }
  return base;
}

const localForm = ref(cloneFormData(props.formData));
const isHydrating = ref(false);

const unidadesStore = useAllUnidadesMofStore();
const clasesStore = useAllClasesMofStore();

const colorMenu = ref(false);
const modalFuncionDialog = ref(false);
const editingFuncionIndex = ref(null);
const formFuncion = ref({ funcion: "", baseLegal: "" });

// Colores usados en el sistema
const usedColors = computed(() =>
  getUsedColors(unidadesStore.unidades, clasesStore.clases),
);

// Título y texto de apoyo accesible para el encabezado del diálogo
const dialogTitle = computed(() => {
  if (props.isEditMode) {
    const nombre = localForm.value?.nombre || localForm.value?.denominacion || "";
    return {
      prefix: "Editar:",
      target: nombre,
      full: nombre ? `Editar: ${nombre}` : "Editar Unidad",
    };
  }
  if (props.selectedNode) {
    const nombre = props.selectedNode?.nombre || props.selectedNode?.denominacion || "";
    return {
      prefix: "Agregar unidad dependiente (Hija de):",
      target: nombre,
      full: nombre
        ? `Agregar unidad dependiente (Hija de): ${nombre}`
        : "Agregar unidad dependiente",
    };
  }
  return {
    prefix: "Crear Unidad:",
    target: "RAÍZ INSTITUCIONAL",
    full: "Crear Unidad: RAÍZ INSTITUCIONAL",
  };
});

// --- BUSCADOR DE SECCIONES (MOF-071) ---
const searchQuery = ref("");

function normalizeText(text) {
  if (!text) return "";
  return text
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

const sectionsConfig = [
  {
    id: "section-datos-generales",
    name: "Datos Generales",
    keywords: [
      "datos generales",
      "nombre",
      "nombre de la unidad",
      "sigla",
      "codigo",
      "resolucion",
      "nro de resolucion",
      "fecha",
      "fecha de creacion",
      "objetivo",
      "objetivo institucional",
    ],
  },
  {
    id: "section-funciones",
    name: "Funciones",
    keywords: [
      "funciones",
      "funciones de la unidad",
      "funcion",
      "base legal",
      "legal",
      "agregar funcion",
      "atribuciones",
    ],
  },
  {
    id: "section-desconcentrada",
    name: "Unidad Desconcentrada",
    keywords: [
      "desconcentrada",
      "unidad desconcentrada",
      "es unidad desconcentrada",
      "dependencias funcionales",
      "coordinacion transversal",
      "transversal",
    ],
  },
  {
    id: "section-clasificacion",
    name: "Clasificación e Instancia",
    keywords: [
      "tipo",
      "tipo de unidad",
      "nivel",
      "nivel jerarquico",
      "jerarquia",
      "relacion",
      "linea de dependencia",
      "instancia",
      "clase",
      "clasificacion",
    ],
  },
  {
    id: "section-cargos",
    name: "Cargos",
    keywords: [
      "cargos",
      "cargo",
      "cargos de la unidad",
      "tabla de cargos",
      "asignacion de cargos",
      "puestos",
      "items",
      "nivel",
      "nivel en la unidad",
      "nivel de cargo",
      "nivel del cargo",
      "nivel de los cargos",
      "nivel orden",
      "nivel sugerido",
      "jerarquia de cargo",
    ],
  },
  {
    id: "section-inventarios",
    name: "Inventarios",
    keywords: [
      "inventario",
      "inventarios",
      "bienes",
      "activos",
      "equipos",
      "materiales",
      "cantidad",
      "descripcion",
    ],
  },
  {
    id: "section-organigrama",
    name: "Disposición en el Organigrama",
    keywords: [
      "organigrama",
      "disposicion en el organigrama",
      "troncal",
      "troncal principal",
      "sub-troncal",
      "subtroncal",
      "lado",
      "ala izquierda",
      "ala derecha",
      "centro",
      "automatico",
      "estructura",
    ],
  },
  {
    id: "section-planificacion-estrategica",
    name: "Planificación Estratégica",
    keywords: [
      "planificacion",
      "planificacion estrategica",
      "estrategica",
      "meta",
      "pei",
      "porcentaje",
      "decimal",
      "float",
      "switch",
      "corresponde",
      "aplica",
    ],
  },
  {
    id: "section-operativa",
    name: "Información Operativa (POA)",
    keywords: [
      "poa",
      "ejecucion poa",
      "informacion operativa",
      "operativa",
      "recursos",
      "s-mau",
      "smau",
      "presupuesto",
      "presupuestaria",
      "ejecucion presupuestaria",
      "carga horaria",
      "programada",
      "ejecutada",
      "ubicacion",
      "infraestructura",
      "tramites",
      "tramites atendidos",
    ],
  },
  {
    id: "section-relacionamiento",
    name: "Relacionamiento y Coordinación",
    keywords: [
      "relacionamiento",
      "coordinacion",
      "coordinacion interna",
      "coordinaciones internas",
      "texto libre",
      "coordinacion externa",
      "relaciones externas",
      "coordinacion interinstitucional",
      "interinstitucional",
      "entidades",
    ],
  },
  {
    id: "section-personalizacion",
    name: "Personalización y Estado Oficial",
    keywords: [
      "color",
      "personalizar color",
      "colores en uso",
      "paleta institucional",
      "paleta",
      "oficial",
      "no oficial",
      "estado oficial",
    ],
  },
];

const STOP_WORDS = new Set([
  "de",
  "la",
  "los",
  "las",
  "el",
  "en",
  "del",
  "y",
  "a",
  "al",
  "por",
  "para",
  "un",
  "una",
  "unos",
  "unas",
]);

const isCarrera = computed(() => {
  const claseId = localForm.value?.clase;
  if (!claseId) return false;
  const found = clasesStore.clases.find(
    (c) => String(c.id) === String(claseId),
  );
  if (found) {
    if (found.esCarrera !== undefined && found.esCarrera !== null) {
      return Boolean(found.esCarrera);
    }
    return isClaseCarrera(found.descripcion || found.nombre);
  }
  return isClaseCarrera(claseId);
});

// Unidades conjuntas de un programa: cualquier unidad salvo la actual.
const unidadesParaProgramas = computed(() => {
  const currentId = props.selectedNode?.id || localForm.value?.id;
  return (unidadesStore.unidades || []).filter(
    (u) => String(u.id) !== String(currentId),
  );
});

const activeSectionsConfig = computed(() => {
  const base = [...sectionsConfig];
  if (isCarrera.value) {
    const cargosIdx = base.findIndex((s) => s.id === "section-cargos");
    const siaSection = {
      id: "section-sia",
      name: "Métricas Académicas (SIA)",
      keywords: [
        "sia",
        "tabla sia",
        "academicas",
        "academicos",
        "aprobados",
        "reprobados",
        "matriculados",
        "estudiantes",
        "carrera",
      ],
    };
    if (cargosIdx !== -1) {
      base.splice(cargosIdx + 1, 0, siaSection);
    } else {
      base.push(siaSection);
    }
  }

  // Cualquier unidad puede registrar programas.
  const insertIdx = base.findIndex((s) => s.id === "section-sia" || s.id === "section-inventarios");
  const programasSection = {
    id: "section-programas",
    name: "Programas de Unidad",
    keywords: [
      "programas",
      "programa",
      "investigacion",
      "investigación",
      "interaccion",
      "interacción social",
      "academico",
      "académico",
      "tipo libre",
    ],
  };
  if (insertIdx !== -1) {
    base.splice(insertIdx + 1, 0, programasSection);
  } else {
    base.push(programasSection);
  }
  return base;
});

const matchingSections = computed(() => {
  const q = normalizeText(searchQuery.value);
  if (!q) return activeSectionsConfig.value;

  const words = q
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));

  return activeSectionsConfig.value.filter((sec) => {
    const secNameNorm = normalizeText(sec.name);
    // 1. Coincidencia directa en el nombre de la sección
    if (secNameNorm.includes(q)) return true;

    // 2. Coincidencia si alguna keyword contiene el término buscado
    if (sec.keywords.some((kw) => normalizeText(kw).includes(q))) {
      return true;
    }

    // 3. Coincidencia multi-palabra (ej: "nivel de los cargos", "nivel cargo")
    if (words.length > 1) {
      const combined =
        secNameNorm +
        " " +
        sec.keywords.map((kw) => normalizeText(kw)).join(" ");
      if (words.every((w) => combined.includes(w))) {
        return true;
      }
    }

    return false;
  });
});

const matchingSectionKeys = computed(() =>
  new Set(matchingSections.value.map((s) => s.id)),
);

const isSectionVisible = (sectionId) => {
  if (!searchQuery.value.trim()) return true;
  if (matchingSections.value.length === 0) return true;
  return matchingSectionKeys.value.has(sectionId);
};

const isSectionHighlighted = (sectionId) => {
  if (!searchQuery.value.trim()) return false;
  return matchingSectionKeys.value.has(sectionId);
};

function scrollToSection(sectionId) {
  const el = document.getElementById(sectionId);
  if (el && typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function clearSearch() {
  searchQuery.value = "";
}

// Scroll automático a la primera coincidencia
watch(searchQuery, (newVal) => {
  const q = normalizeText(newVal);
  if (!q) return;
  nextTick()
    .then(() => {
      if (matchingSections.value.length > 0) {
        scrollToSection(matchingSections.value[0].id);
      }
    })
    .catch((err) => {
      console.error("Error al desplazar a la sección buscada:", err);
      mostrar("No se pudo enfocar la sección buscada", "error");
    });
});

const formRef = ref(null);
const nuevaRelacionExterna = ref("");

// Sincronizar formValid con el padre
const localFormValid = ref(props.formValid);
watch(
  () => props.formValid,
  (val) => {
    localFormValid.value = val;
  },
);
watch(localFormValid, (val) => {
  if (isHydrating.value) return;
  emit("update:formValid", val);
});

function hydrateLocalForm(source) {
  isHydrating.value = true;
  localForm.value = cloneFormData(source);
  searchQuery.value = "";
  nuevaRelacionExterna.value = "";
  colorMenu.value = false;
  modalFuncionDialog.value = false;
  editingFuncionIndex.value = null;
  formFuncion.value = { funcion: "", baseLegal: "" };
  localFormValid.value = props.formValid;
  if (inventarioTableRef.value) {
    inventarioTableRef.value.saveAttempted = false;
  }
  if (programaTableRef.value) {
    programaTableRef.value.saveAttempted = false;
  }
  nextTick()
    .then(() => {
      formRef.value?.resetValidation?.();
      localFormValid.value = props.formValid;
      isHydrating.value = false;
    })
    .catch((err) => {
      isHydrating.value = false;
      console.error("Error al hidratar el formulario de unidad:", err);
    });
}

// Re-hidratar copia local al abrir el modal o cuando el padre reemplaza formData
watch(
  [() => props.modelValue, () => props.formData],
  ([isOpen, newFormData]) => {
    if (isOpen) {
      hydrateLocalForm(newFormData);
    }
  },
  { immediate: true },
);

const selectedClaseObj = computed(() => {
  if (!localForm.value?.clase) return null;
  return clasesStore.clases.find(
    (c) => String(c.id) === String(localForm.value.clase),
  );
});

const claseColor = computed(() => selectedClaseObj.value?.color || null);

const effectiveFormColor = computed(() => {
  return localForm.value?.color || claseColor.value || "#1976D2";
});

/**
 * Si se selecciona que es Unidad Troncal, desactiva sub-troncal.
 */
watch(
  () => localForm.value.es_troncal,
  (val) => {
    if (isHydrating.value) return;
    if (val) {
      if (!localForm.value.lado) {
        localForm.value.lado = "AUTOMATICO";
      }
      localForm.value.es_sub_troncal = false;
      localForm.value.es_subtroncal = false;
    }
  },
);

watch(
  () => localForm.value.es_sub_troncal || localForm.value.es_subtroncal,
  (val) => {
    if (isHydrating.value) return;
    localForm.value.es_sub_troncal = !!val;
    localForm.value.es_subtroncal = !!val;
    if (val && localForm.value.es_troncal) {
      localForm.value.es_troncal = false;
    }
  },
);

/**
 * Si se desmarca "¿Es Unidad Desconcentrada?", limpiar dependencias funcionales
 */
watch(
  () => localForm.value?.es_desconcentrada,
  (val) => {
    if (isHydrating.value) return;
    if (!val && localForm.value?.dependenciasFuncionales?.length) {
      localForm.value.dependenciasFuncionales = [];
    }
  },
);

const internalRelUnitIds = computed({
  get: () => [
    ...new Set(
      (localForm.value.relacionesInternas || [])
        .map((r) => toRelId(typeof r === "object" && r !== null ? r.relacionadaId : r))
        .filter((id) => id != null),
    ),
  ],
  set: (ids) => {
    const uniqueIds = [
      ...new Set(
        (ids || [])
          .map((id) => toRelId(typeof id === "object" && id !== null ? (id.id ?? id.value) : id))
          .filter((id) => id != null),
      ),
    ];
    const currentRels = localForm.value.relacionesInternas || [];
    localForm.value.relacionesInternas = uniqueIds.map((idNum) => {
      const encontrada = (unidadesStore.unidades || []).find(
        (u) => Number(u.id) === idNum,
      );
      const existing = currentRels.find(
        (r) => toRelId(typeof r === "object" && r !== null ? r.relacionadaId : r) === idNum,
      );
      return {
        id: existing?.id,
        relacionadaId: idNum,
        codigo: encontrada?.codigo || existing?.codigo || "",
        nombre:
          encontrada?.nombre ||
          encontrada?.denominacion ||
          existing?.nombre ||
          existing?.denominacion ||
          `Unidad ${idNum}`,
        sigla: encontrada?.sigla || existing?.sigla || "",
        tipo: existing?.tipo || null,
      };
    });
  },
});

function agregarRelacionExterna() {
  const desc = (nuevaRelacionExterna.value || "").trim();
  if (!desc) return;
  localForm.value.relacionesExternas = [
    ...(localForm.value.relacionesExternas || []),
    { descripcion: desc },
  ];
  nuevaRelacionExterna.value = "";
}

function eliminarRelacionExterna(index) {
  if (localForm.value.relacionesExternas) {
    localForm.value.relacionesExternas = localForm.value.relacionesExternas.filter(
      (_, i) => i !== index,
    );
  }
}

function close() {
  emit("update:modelValue", false);
}

async function confirm() {
  if (props.saving) return;

  try {
    if (inventarioTableRef.value && !inventarioTableRef.value.validate()) {
      mostrar("En inventarios, la cantidad debe ser un número entero mayor o igual a 1", "warning");
      const inventarioEl = document.getElementById("section-inventarios");
      if (inventarioEl) {
        inventarioEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (programaTableRef.value && !programaTableRef.value.validate()) {
      mostrar("Por favor completa los campos de los programas registrados", "warning");
      const progEl = document.getElementById("section-programas");
      if (progEl) {
        progEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    if (formRef.value) {
      const result = await formRef.value.validate();
      const isValid = typeof result === "object" && result !== null ? !!result.valid : !!localFormValid.value;

      if (!isValid) {
        mostrar("Por favor corrige los campos marcados en rojo antes de guardar", "warning");

        // Si hay un filtro de búsqueda activo en el modal, limpiarlo para garantizar que la sección del error sea visible
        if (searchQuery.value) {
          searchQuery.value = "";
        }
        await nextTick();

        setTimeout(() => {
          const formEl = formRef.value?.$el || (typeof formRef.value?.querySelector === "function" ? formRef.value : document);
          const errorEl =
            (result?.errors?.[0]?.id && document.getElementById(result.errors[0].id)) ||
            formEl?.querySelector?.(".v-input--error, .v-field--error");

          if (errorEl) {
            errorEl.scrollIntoView({ behavior: "smooth", block: "center" });
            const focusable = errorEl.matches?.("input, textarea, select")
              ? errorEl
              : errorEl.querySelector?.(
                  "input:not([type='hidden']):not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex='0']"
                );
            if (focusable && typeof focusable.focus === "function") {
              focusable.focus();
            }
          }
        }, 50);
        return;
      }
      localFormValid.value = true;
      emit("update:formValid", true);
    } else if (!localFormValid.value) {
      mostrar("Por favor completa los campos requeridos antes de guardar", "warning");
      return;
    }

    const snapshot = cloneFormData(localForm.value);
    emit("confirm", snapshot);
  } catch (err) {
    console.error("Error al validar el formulario de unidad:", err);
    mostrar(err?.message || "No se pudo validar el formulario de unidad", "error");
  }
}

// --- GESTIÓN DE FUNCIONES (Local UI) ---
function abrirModalFuncion(index = null) {
  if (index !== null && localForm.value.funciones?.[index]) {
    formFuncion.value = { ...localForm.value.funciones[index] };
    editingFuncionIndex.value = index;
  } else {
    formFuncion.value = { funcion: "", baseLegal: "" };
    editingFuncionIndex.value = null;
  }
  modalFuncionDialog.value = true;
}

function guardarFuncion() {
  const currentList = Array.isArray(localForm.value.funciones)
    ? [...localForm.value.funciones]
    : [];
  if (
    editingFuncionIndex.value !== null &&
    editingFuncionIndex.value >= 0 &&
    editingFuncionIndex.value < currentList.length
  ) {
    currentList[editingFuncionIndex.value] = {
      ...currentList[editingFuncionIndex.value],
      funcion: formFuncion.value.funcion,
      baseLegal: formFuncion.value.baseLegal || "",
    };
  } else {
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    currentList.push({
      id: null,
      tempId,
      funcion: formFuncion.value.funcion,
      baseLegal: formFuncion.value.baseLegal || "",
    });
  }
  localForm.value.funciones = currentList;
  modalFuncionDialog.value = false;
}

function eliminarFuncion(index) {
  if (!Array.isArray(localForm.value.funciones)) return;
  localForm.value.funciones = localForm.value.funciones.filter((_, i) => i !== index);
}

function moverArriba(index) {
  const currentList = localForm.value.funciones || [];
  if (index <= 0 || index >= currentList.length) return;
  const nextList = [...currentList];
  const current = nextList[index];
  const prev = nextList[index - 1];
  nextList[index] = prev;
  nextList[index - 1] = current;
  localForm.value.funciones = nextList;

  if (props.isEditMode && current?.id && prev?.id) {
    emit("mover-arriba", { index, funcionId: current.id });
  }
}

function moverAbajo(index) {
  const currentList = localForm.value.funciones || [];
  if (index < 0 || index >= currentList.length - 1) return;
  const nextList = [...currentList];
  const current = nextList[index];
  const next = nextList[index + 1];
  nextList[index] = next;
  nextList[index + 1] = current;
  localForm.value.funciones = nextList;

  if (props.isEditMode && current?.id && next?.id) {
    emit("mover-abajo", { index, funcionId: current.id });
  }
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    @update:model-value="(val) => emit('update:modelValue', val)"
    :fullscreen="smAndDown"
    :max-width="smAndDown ? '100vw' : '800px'"
    :transition="smAndDown ? 'dialog-bottom-transition' : 'dialog-transition'"
    scrollable
    persistent
  >
    <v-card>
      <v-card-title
        class="unidad-dialog-header d-flex align-start justify-space-between py-3 px-4 border-b text-wrap"
      >
        <div
          class="unidad-dialog-title-wrapper flex-grow-1 pr-2 min-width-0"
          tabindex="0"
          role="heading"
          aria-level="2"
          :aria-label="dialogTitle.full"
        >
          <span
            class="text-subtitle-1 font-weight-bold unidad-dialog-title-text"
            data-test="dialog-header-title"
          >
            {{ dialogTitle.prefix }}
            <strong class="text-primary ml-1">{{ dialogTitle.target }}</strong>
          </span>
          <v-tooltip
            activator="parent"
            location="bottom start"
            max-width="500"
            open-delay="200"
          >
            <span>{{ dialogTitle.full }}</span>
          </v-tooltip>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          class="flex-shrink-0 ml-1"
          @click="close"
        >
          <v-icon size="20">mdi-close</v-icon>
          <v-tooltip activator="parent" location="top">
            Cerrar formulario
          </v-tooltip>
        </v-btn>
      </v-card-title>
      <v-card-text class="pt-4">
        <!-- BUSCADOR FIJO DE SECCIONES (MOF-071) -->
        <div class="unidad-form-search-sticky">
          <v-text-field
            v-model="searchQuery"
            placeholder="Buscar sección o campo (ej. poa, cargos, instancia, coordinación)..."
            prepend-inner-icon="mdi-magnify"
            clearable
            density="compact"
            variant="outlined"
            hide-details
            class="unidad-search-input"
            autocomplete="off"
            data-test="unidad-form-search-input"
            @click:clear="clearSearch"
          >
            <template #append-inner v-if="searchQuery.trim()">
              <span class="text-caption text-grey font-weight-medium">
                {{ matchingSections.length }} {{ matchingSections.length === 1 ? 'sección' : 'secciones' }}
              </span>
            </template>
          </v-text-field>

          <!-- Aviso informativo cuando no hay coincidencias -->
          <v-alert
            v-if="searchQuery.trim() && matchingSections.length === 0"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-2 text-caption"
            icon="mdi-information-outline"
            data-test="search-no-results-alert"
          >
            No se encontraron secciones que coincidan con <strong>"{{ searchQuery }}"</strong>. Se muestra el formulario completo para no afectar tus datos.
          </v-alert>

          <!-- Accesos rápidos a secciones filtradas si hay más de una coincidencia -->
          <div
            v-if="searchQuery.trim() && matchingSections.length > 1"
            class="d-flex flex-wrap gap-1 mt-2"
          >
            <v-chip
              v-for="sec in matchingSections"
              :key="sec.id"
              size="x-small"
              color="primary"
              variant="outlined"
              class="cursor-pointer"
              @click="scrollToSection(sec.id)"
            >
              {{ sec.name }}
            </v-chip>
          </div>
        </div>

        <v-form ref="formRef" v-model="localFormValid" autocomplete="off">
          <div
            id="section-datos-generales"
            v-show="isSectionVisible('section-datos-generales')"
            :class="{ 'section-search-match': isSectionHighlighted('section-datos-generales') }"
            class="mb-2"
          >
          <v-row>
            <v-col cols="12" md="8">
              <v-text-field
                v-model="localForm.nombre"
                label="Nombre de la Unidad"
                :hint="hints.unidadForm.nombre"
                :persistent-hint="false"
                :rules="[rules.required, rules.minLength(4)]"
                variant="underlined"
                autocomplete="off"
              />
            </v-col>
            <v-col cols="12" md="4">
              <v-text-field
                v-model="localForm.sigla"
                label="Sigla (ej: FCPN)"
                :hint="hints.unidadForm.sigla"
                :persistent-hint="false"
                :rules="[rules.required, rules.siglaNotCodigo(localForm.codigo), rules.siglaValida]"

                variant="underlined"
                autocomplete="off"
              />
            </v-col>
            <v-col cols="12" md="4">
              <v-text-field
                v-model="localForm.codigo"
                label="Código"
                :hint="hints.unidadForm.codigo"
                :persistent-hint="false"
                :rules="[rules.codigo, rules.minLength(2)]"
                variant="underlined"
                autocomplete="off"
              />
            </v-col>
            <v-col cols="12" md="4">
              <v-text-field
                v-model="localForm.resCreacion"
                label="Nro de Resolución"
                :hint="hints.unidadForm.resCreacion"
                :persistent-hint="false"
                variant="underlined"
                autocomplete="off"
              />
            </v-col>
            <v-col cols="12" md="4">
              <v-date-input
                v-model="localForm.fecCreacion"
                label="Fecha de Creación"
                persistent-placeholder
                :min="FEC_CREACION_MIN"
                :max="fecCreacionMax()"
                :rules="[rules.fechaCreacionRango]"
                :hint="hints.unidadForm.fecCreacion"
                :persistent-hint="false"
                variant="underlined"
                autocomplete="off"
              />
            </v-col>
            <v-col cols="12">
              <v-textarea
                v-model="localForm.objetivo"
                label="Objetivo Institucional"
                :hint="hints.unidadForm.objetivo"
                :persistent-hint="false"
                variant="underlined"
                rows="2"
                auto-grow
                autocomplete="off"
                class="unidad-objetivo-textarea"
                data-test="unidad-objetivo-textarea"
              />
            </v-col>
          </v-row>
          </div>

          <div
            id="section-funciones"
            v-show="isSectionVisible('section-funciones')"
            :class="{ 'section-search-match': isSectionHighlighted('section-funciones') }"
            class="mb-2"
          >
          <v-divider class="my-6" />
          <div class="d-flex justify-space-between align-center mb-4">
            <h3 class="text-h6">Funciones de la Unidad</h3>
            <v-btn
              size="small"
              prepend-icon="mdi-plus"
              color="primary"
              variant="flat"
              class="rounded-lg font-weight-bold"
              @click="abrirModalFuncion()"
            >
              Agregar Función
              <v-tooltip activator="parent" location="top"
                >Agregar nueva función institucional</v-tooltip
              >
            </v-btn>
          </div>

          <v-card
            v-if="localForm.funciones?.length"
            variant="outlined"
            class="rounded-md border-slate-200 overflow-hidden mb-8"
          >
            <v-table density="compact" fixed-header style="max-height: 280px;">
              <thead>
                <tr class="bg-slate-100 border-b-slate">
                  <th scope="col" class="text-caption font-weight-bold px-3 border-r-slate" style="width: 40%">
                    <v-icon size="14" color="primary" class="mr-1">mdi-cog-outline</v-icon>
                    Función
                  </th>
                  <th scope="col" class="text-caption font-weight-bold px-3 border-r-slate" style="width: 40%">
                    <v-icon size="14" color="primary" class="mr-1">mdi-scale-balance</v-icon>
                    Base Legal
                  </th>
                  <th scope="col" class="text-caption font-weight-bold px-3 text-right" style="width: 20%">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(f, i) in localForm.funciones" :key="f.id || f.tempId || i" class="border-b-slate">
                  <td class="px-3 py-2 border-r-slate" style="width: 40%">{{ f.funcion }}</td>
                  <td class="px-3 py-2 border-r-slate" style="width: 40%">{{ f.baseLegal }}</td>
                  <td class="text-right px-3 py-1 text-no-wrap" style="width: 20%">
                    <v-btn
                      icon="mdi-arrow-up"
                      size="x-small"
                      variant="text"
                      color="primary"
                      :disabled="i === 0"
                      @click="moverArriba(i)"
                    >
                      <v-icon size="16">mdi-arrow-up</v-icon>
                      <v-tooltip activator="parent" location="top"
                        >Subir posición</v-tooltip
                      >
                    </v-btn>
                    <v-btn
                      icon="mdi-arrow-down"
                      size="x-small"
                      variant="text"
                      color="primary"
                      :disabled="i === localForm.funciones.length - 1"
                      @click="moverAbajo(i)"
                    >
                      <v-icon size="16">mdi-arrow-down</v-icon>
                      <v-tooltip activator="parent" location="top"
                        >Bajar posición</v-tooltip
                      >
                    </v-btn>
                    <v-btn
                      icon="mdi-pencil"
                      size="x-small"
                      variant="text"
                      color="warning"
                      @click="abrirModalFuncion(i)"
                    >
                      <v-icon size="16">mdi-pencil</v-icon>
                      <v-tooltip activator="parent" location="top"
                        >Editar función</v-tooltip
                      >
                    </v-btn>
                    <v-btn
                      icon="mdi-delete"
                      size="x-small"
                      variant="text"
                      color="error"
                      @click="eliminarFuncion(i)"
                    >
                      <v-icon size="16">mdi-delete</v-icon>
                      <v-tooltip activator="parent" location="top"
                        >Eliminar función</v-tooltip
                      >
                    </v-btn>
                  </td>
                </tr>
              </tbody>
            </v-table>
          </v-card>
          <v-alert v-else type="info" variant="tonal" class="mb-8"
            >Sin funciones registradas.</v-alert
          >
          </div>

          <div
            id="section-desconcentrada"
            v-show="isSectionVisible('section-desconcentrada')"
            :class="{ 'section-search-match': isSectionHighlighted('section-desconcentrada') }"
            class="my-3"
          >
            <v-card
              variant="outlined"
              class="pa-3 rounded-lg border-opacity-25 mb-2"
              style="border-color: rgba(var(--v-theme-primary), 0.35);"
            >
              <div class="d-flex align-center justify-space-between flex-wrap gap-2">
                <div class="d-flex align-center">
                  <v-icon color="primary" class="mr-2" size="22">mdi-domain-plus</v-icon>
                  <div>
                    <div class="d-flex align-center text-subtitle-2 font-weight-bold text-primary">
                      ¿Es Unidad Desconcentrada?
                      <HelpTooltip :text="hints.conceptos.es_desconcentrada" />
                    </div>
                    <div class="text-caption text-grey-darken-1">
                      {{ hints.unidadForm.es_desconcentrada }}
                    </div>
                  </div>
                </div>
                <v-switch
                  v-model="localForm.es_desconcentrada"
                  color="primary"
                  hide-details
                  inset
                  density="compact"
                >
                  <v-tooltip activator="parent" location="top">
                    {{ localForm.es_desconcentrada ? 'Desactivar condición de unidad desconcentrada' : 'Marcar como unidad desconcentrada' }}
                  </v-tooltip>
                </v-switch>
              </div>

              <v-expand-transition>
                <div v-if="localForm.es_desconcentrada" class="mt-3 pt-2">
                  <SelectAllUnidades
                    v-model="localForm.dependenciasFuncionales"
                    type="autocomplete"
                    label="Dependencias Funcionales (Coordinación transversal)"
                    :hint="hints.unidadForm.dependenciasFuncionales"
                    :persistent-hint="false"
                    multiple
                    :exclude-id="localForm.id"
                  />
                </div>
              </v-expand-transition>
            </v-card>
          </div>

          <div
            id="section-clasificacion"
            v-show="isSectionVisible('section-clasificacion')"
            :class="{ 'section-search-match': isSectionHighlighted('section-clasificacion') }"
            class="my-2"
          >
            <v-row class="mt-2">
              <v-col cols="12" md="4" class="pt-3">
                <SelectAllTipos
                  v-model="localForm.tipo"
                  label="Tipo de Unidad"
                  :hint="hints.unidadForm.tipo"
                  :persistent-hint="false"
                  :rules="[rules.required]"
                />
              </v-col>
              <v-col cols="12" md="4" class="pt-3">
                <SelectAllNiveles
                  v-model="localForm.nivel"
                  label="Nivel Jerárquico"
                  :hint="hints.unidadForm.nivel"
                  :persistent-hint="false"
                  :rules="[rules.required]"
                />
              </v-col>
              <v-col cols="12" md="4" class="pt-3">
                <SelectAllRelaciones
                  v-model="localForm.relacion"
                  :hint="hints.unidadForm.relacion"
                  :persistent-hint="false"
                  :rules="[rules.required]"
                />
              </v-col>
              <v-col cols="12" md="6" class="pt-3">
                <SelectAllClases
                  v-model="localForm.clase"
                  label="Instancia"
                  :hint="hints.unidadForm.clase"
                  :persistent-hint="false"
                  :rules="[rules.required]"
                />
              </v-col>
            </v-row>
          </div>

          <div
            id="section-cargos"
            v-show="isSectionVisible('section-cargos')"
            :class="{ 'section-search-match': isSectionHighlighted('section-cargos') }"
            class="my-3"
          >
            <CargosUnidadTable
              v-model="localForm.cargos"
              :hint="hints.unidadForm.cargos"
            />
          </div>

          <!-- INVENTARIOS DE LA UNIDAD (MOF-074) -->
          <div
            id="section-inventarios"
            v-show="isSectionVisible('section-inventarios')"
            :class="{ 'section-search-match': isSectionHighlighted('section-inventarios') }"
            class="my-3"
          >
            <UnidadInventarioTable
              ref="inventarioTableRef"
              v-model="localForm.inventarios"
            />
          </div>

          <!-- MÉTRICAS ACADÉMICAS (SIA) - SOLO EN CARRERAS (MOF-075) -->
          <div
            v-if="isCarrera"
            id="section-sia"
            v-show="isSectionVisible('section-sia')"
            :class="{ 'section-search-match': isSectionHighlighted('section-sia') }"
            class="my-3"
          >
            <UnidadSiaTable
              v-model="localForm.sia"
            />
          </div>

          <!-- PROGRAMAS DE LA UNIDAD (cualquier unidad) (MOF-085) -->
          <div
            id="section-programas"
            v-show="isSectionVisible('section-programas')"
            :class="{ 'section-search-match': isSectionHighlighted('section-programas') }"
            class="my-3"
          >
            <UnidadProgramaTable
              ref="programaTableRef"
              v-model="localForm.programas"
              :unidades-disponibles="unidadesParaProgramas"
            />
          </div>

          <!-- ESTRUCTURA Y DISPOSICIÓN EN EL ORGANIGRAMA -->
          <div
            id="section-organigrama"
            v-show="isSectionVisible('section-organigrama')"
            :class="{ 'section-search-match': isSectionHighlighted('section-organigrama') }"
          >
          <v-card variant="outlined" class="pa-4 my-4 rounded-lg border-primary">
            <div class="text-subtitle-2 font-weight-bold text-primary mb-3 d-flex align-center">
              <v-icon start size="18">mdi-sitemap</v-icon>
              Disposición en el Organigrama
            </div>
            <v-row dense class="mb-3">
              <v-col cols="12" md="6" class="pr-md-2 mb-2 mb-md-0">
                <div class="pa-3 rounded-lg border bg-surface">
                  <v-switch
                    v-model="localForm.es_troncal"
                    color="primary"
                    hide-details
                    density="comfortable"
                    label="¿Troncal Principal?"
                    :disabled="!!(localForm.es_sub_troncal || localForm.es_subtroncal)"
                  />
                  <div class="text-caption text-grey-darken-1 mt-1 pl-1">
                    Columna institucional central (Rectorado, Vicerrectorado)
                  </div>
                </div>
              </v-col>
              <v-col cols="12" md="6" class="pl-md-2">
                <div class="pa-3 rounded-lg border bg-surface">
                  <v-switch
                    v-model="localForm.es_sub_troncal"
                    color="teal-darken-1"
                    hide-details
                    density="comfortable"
                    label="¿Es Sub-troncal?"
                    :disabled="!!localForm.es_troncal"
                  />
                  <div class="text-caption text-grey-darken-1 mt-1 pl-1">
                    Columna vertical local de su facultad o dirección (ej. Vicedecanato)
                  </div>
                </div>
              </v-col>
            </v-row>
            <v-row dense>
              <v-col cols="12">
                <div class="text-caption font-weight-bold mb-2 text-grey-darken-2">
                  {{
                    localForm.es_troncal
                      ? 'Lado de salida de sus dependencias (Troncal Principal):'
                      : 'Lado de preferencia en el Organigrama:'
                  }}
                </div>
                <v-btn-toggle
                  v-model="localForm.lado"
                  mandatory
                  color="primary"
                  density="comfortable"
                  variant="outlined"
                  rounded="lg"
                  class="d-flex flex-wrap w-100"
                >
                  <v-btn value="IZQUIERDA" class="flex-grow-1 text-caption">
                    <v-icon start size="16">mdi-arrow-left-bold</v-icon>
                    {{ localForm.es_troncal ? 'Ala Izquierda' : 'Izquierda' }}
                  </v-btn>
                  <v-btn value="CENTRO" class="flex-grow-1 text-caption">
                    <v-icon start size="16">mdi-format-align-center</v-icon>
                    {{ localForm.es_troncal ? 'Ambas Alas' : 'Centro' }}
                  </v-btn>
                  <v-btn value="DERECHA" class="flex-grow-1 text-caption">
                    <v-icon start size="16">mdi-arrow-right-bold</v-icon>
                    {{ localForm.es_troncal ? 'Ala Derecha' : 'Derecha' }}
                  </v-btn>
                  <v-btn value="AUTOMATICO" class="flex-grow-1 text-caption">
                    <v-icon start size="16">mdi-auto-fix</v-icon> Automático
                  </v-btn>
                </v-btn-toggle>
                <div v-if="localForm.es_troncal" class="text-caption text-grey mt-1 pl-1">
                  Define hacia qué ala se desplegarán las dependencias directas de esta unidad troncal.
                </div>
              </v-col>
            </v-row>
          </v-card>
          </div>

          <!-- INFORMACIÓN OPERATIVA Y RECURSOS (S-MAU) -->
          <div
            id="section-operativa"
            v-show="isSectionVisible('section-operativa')"
            :class="{ 'section-search-match': isSectionHighlighted('section-operativa') }"
          >
          <v-card variant="outlined" class="pa-4 my-4 rounded-lg border-teal">
            <div class="text-subtitle-2 font-weight-bold text-teal mb-3 d-flex align-center">
              <v-icon start size="18">mdi-clipboard-text-clock-outline</v-icon>
              Información Operativa y Recursos (S-MAU)
            </div>
            <v-row dense>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="localForm.ejecucionPoa"
                  label="Ejecución POA"
                  :hint="hints.unidadForm.ejecucionPoa"
                  :persistent-hint="false"

                  variant="underlined"
                  density="compact"
                  autocomplete="off"
                />
              </v-col>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="localForm.ejecucionPresupuestaria"
                  label="Ejecución Presupuestaria"
                  :hint="hints.unidadForm.ejecucionPresupuestaria"
                  :persistent-hint="false"

                  variant="underlined"
                  density="compact"
                  autocomplete="off"
                />
              </v-col>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="localForm.cargaHorariaProgramada"
                  label="Carga Horaria Programada"
                  :hint="hints.unidadForm.cargaHorariaProgramada"
                  :persistent-hint="false"

                  variant="underlined"
                  density="compact"
                  autocomplete="off"
                />
              </v-col>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="localForm.cargaHorariaEjecutada"
                  label="Carga Horaria Ejecutada"
                  :hint="hints.unidadForm.cargaHorariaEjecutada"
                  :persistent-hint="false"

                  variant="underlined"
                  density="compact"
                  autocomplete="off"
                />
              </v-col>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="localForm.ubicacion"
                  label="Ubicación"
                  :hint="hints.unidadForm.ubicacion"
                  :persistent-hint="false"

                  variant="underlined"
                  density="compact"
                  autocomplete="off"
                />
              </v-col>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="localForm.infraestructura"
                  label="Infraestructura Física Utilizada"
                  :hint="hints.unidadForm.infraestructura"
                  :persistent-hint="false"

                  variant="underlined"
                  density="compact"
                  autocomplete="off"
                />
              </v-col>
              <v-col cols="12">
                <v-textarea
                  v-model="localForm.tramitesAtendidos"
                  label="Trámites Atendidos"
                  :hint="hints.unidadForm.tramitesAtendidos"
                  :persistent-hint="false"

                  variant="underlined"
                  rows="2"
                  density="compact"
                  auto-grow
                  autocomplete="off"
                />
              </v-col>
            </v-row>
          </v-card>
          </div>

          <!-- PLANIFICACIÓN ESTRATÉGICA (MOF-073) -->
          <div
            id="section-planificacion-estrategica"
            v-show="isSectionVisible('section-planificacion-estrategica')"
            :class="{ 'section-search-match': isSectionHighlighted('section-planificacion-estrategica') }"
          >
            <v-card variant="outlined" class="pa-4 my-4 rounded-lg border-indigo">
              <div class="d-flex align-center justify-space-between mb-3">
                <div class="text-subtitle-2 font-weight-bold text-indigo d-flex align-center">
                  <v-icon start size="18">mdi-chart-timeline-variant</v-icon>
                  Planificación Estratégica
                </div>
                <div class="d-flex align-center">
                  <span class="text-caption font-weight-bold mr-2 text-slate-700">
                    ¿Corresponde a esta unidad?
                  </span>
                  <v-switch
                    v-model="localForm.planificacionEstrategicaAplica"
                    color="indigo"
                    density="compact"
                    hide-details
                    inset
                    data-test="switch-planificacion-estrategica"
                  />
                </div>
              </div>

              <div v-if="localForm.planificacionEstrategicaAplica">
                <v-row dense>
                  <v-col cols="12" md="4">
                    <v-text-field
                      v-model="localForm.planificacionEstrategicaValor"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      label="Valor numérico decimal (%)"
                      :hint="hints.unidadForm.planificacionEstrategicaValor"
                      :persistent-hint="false"
                      :rules="[
                        rules.required,
                        rules.porcentajePlanificacion,
                      ]"
                      variant="underlined"
                      density="compact"
                      autocomplete="off"
                      data-test="input-planificacion-estrategica-valor"
                    />
                  </v-col>
                  <v-col cols="12">
                    <v-textarea
                      v-model="localForm.planificacionEstrategica"
                      label="Descripción de Planificación Estratégica"
                      :hint="hints.unidadForm.planificacionEstrategica"
                      :persistent-hint="false"
                      :rules="[rules.required]"
                      variant="underlined"
                      rows="2"
                      auto-grow
                      density="compact"
                      autocomplete="off"
                      data-test="textarea-planificacion-estrategica"
                    />
                  </v-col>
                </v-row>
              </div>
              <div v-else class="text-caption text-slate-500 font-italic py-1">
                La sección de Planificación Estratégica está deshabilitada para esta unidad. Active el switch si corresponde ingresar indicadores.
              </div>
            </v-card>
          </div>

          <!-- RELACIONAMIENTO Y COORDINACIÓN (S-MAU) -->
          <div
            id="section-relacionamiento"
            v-show="isSectionVisible('section-relacionamiento')"
            :class="{ 'section-search-match': isSectionHighlighted('section-relacionamiento') }"
          >
          <v-card variant="outlined" class="pa-4 my-4 rounded-lg border-indigo">
            <div class="text-subtitle-2 font-weight-bold text-indigo mb-3 d-flex align-center">
              <v-icon start size="18">mdi-transit-connection-variant</v-icon>
              Relacionamiento y Coordinación (S-MAU)
            </div>
            <v-row dense>
              <v-col cols="12">
                <SelectAllUnidades
                  v-model="internalRelUnitIds"
                  v-model:custom-texts="localForm.coordinacionesInternas"
                  allow-custom-text
                  type="autocomplete"
                  label="Coordinación Interna"
                  placeholder="Buscar unidad en catálogo o escribir texto libre y presionar Enter..."
                  :hint="hints.unidadForm.coordinacionInterna"
                  :persistent-hint="false"
                  multiple
                  :enable-batch-groups="true"
                  :exclude-id="localForm.id"
                />
              </v-col>
              <v-col cols="12">
                <div class="text-caption font-weight-bold text-grey-darken-2 mb-1">
                  Coordinación Interinstitucional (Relaciones Externas)
                </div>
                <div class="d-flex align-center gap-2 mb-2">
                  <v-text-field
                    v-model="nuevaRelacionExterna"
                    label="Nueva entidad o coordinación externa..."
                    :hint="hints.unidadForm.coordinacionExterna"
                    :persistent-hint="false"
                    variant="underlined"
                    density="compact"
                    autocomplete="off"
                    @keydown.enter.prevent="agregarRelacionExterna"
                  />
                  <v-btn
                    color="indigo"
                    size="small"
                    prepend-icon="mdi-plus"
                    :disabled="!nuevaRelacionExterna?.trim()"
                    @click="agregarRelacionExterna"
                  >
                    Agregar
                  </v-btn>
                </div>
                <div v-if="localForm.relacionesExternas?.length" class="d-flex flex-wrap gap-1">
                  <v-chip
                    v-for="(rel, idx) in localForm.relacionesExternas"
                    :key="idx"
                    closable
                    color="indigo-darken-1"
                    variant="tonal"
                    size="small"
                    @click:close="eliminarRelacionExterna(idx)"
                  >
                    <v-icon start size="14">mdi-domain</v-icon>
                    {{ typeof rel === 'object' ? rel.descripcion : rel }}
                  </v-chip>
                </div>
                <span v-else class="text-caption text-grey font-italic">
                  Sin coordinaciones interinstitucionales registradas.
                </span>
              </v-col>
            </v-row>
          </v-card>
          </div>

          <div
            id="section-personalizacion"
            v-show="isSectionVisible('section-personalizacion')"
            :class="{ 'section-search-match': isSectionHighlighted('section-personalizacion') }"
          >
          <v-row justify="end" class="mt-4 px-4 align-center">
            <v-menu v-model="colorMenu" :close-on-content-click="false">
              <template v-slot:activator="{ props }">
                <div
                  v-bind="props"
                  class="d-flex align-center mr-4"
                  style="cursor: pointer"
                >
                  <v-icon :color="effectiveFormColor" size="large" class="mr-2"
                    >mdi-palette</v-icon
                  >
                  <span class="text-caption font-weight-bold"
                    >PERSONALIZAR COLOR</span
                  >
                  <span
                    v-if="!localForm.color"
                    class="text-xxs text-medium-emphasis ml-1"
                  >
                    (Hereda de clase)
                  </span>
                  <v-tooltip activator="parent" location="top"
                    >Personalizar el color de este nodo</v-tooltip
                  >
                </div>
              </template>
              <v-card min-width="300" class="pa-3">
                <div
                  v-if="localForm.color"
                  class="mb-3 d-flex justify-space-between align-center"
                >
                  <span class="text-caption text-medium-emphasis"
                    >Color propio activo</span
                  >
                  <v-btn
                    size="x-small"
                    variant="text"
                    color="primary"
                    @click="localForm.color = null"
                  >
                    Usar color de la Clase
                  </v-btn>
                </div>
                <div v-else class="mb-3">
                  <span class="text-caption text-medium-emphasis">
                    Usando color de la Clase
                    <strong v-if="claseColor">({{ claseColor }})</strong>
                  </span>
                </div>
                <div v-if="usedColors.length > 0" class="mb-4">
                  <div
                    class="text-caption font-weight-bold mb-2 text-uppercase grey--text"
                  >
                    Colores en uso
                  </div>
                  <div class="d-flex flex-wrap gap-2">
                    <v-avatar
                      v-for="c in usedColors"
                      :key="c"
                      :color="c"
                      size="24"
                      class="cursor-pointer border-sm shadow-sm hover-scale"
                      @click="localForm.color = c"
                    >
                      <v-icon
                        v-if="localForm.color?.toUpperCase() === c.toUpperCase()"
                        size="14"
                        color="white"
                        >mdi-check</v-icon
                      >
                    </v-avatar>
                  </div>
                </div>
                <v-divider
                  v-if="usedColors.length > 0"
                  class="mb-3"
                ></v-divider>
                <div
                  class="text-caption font-weight-bold mb-2 text-uppercase grey--text"
                >
                  Paleta Institucional
                </div>
                <v-color-picker
                  :model-value="localForm.color || effectiveFormColor"
                  mode="hex"
                  :swatches="swatches"
                  show-swatches
                  hide-inputs
                  flat
                  @update:model-value="(val) => (localForm.color = val)"
                />
              </v-card>
            </v-menu>

            <span :class="localForm.oficial ? '' : 'text-red'">{{
              localForm.oficial ? "OFICIAL" : "NO OFICIAL"
            }}</span>
            <v-switch
              v-model="localForm.oficial"
              color="primary"
              hide-details
              inset
              class="ml-2"
            >
              <v-tooltip activator="parent" location="top"
                >Alternar estado oficial de la unidad</v-tooltip
              >
            </v-switch>
          </v-row>
          </div>
        </v-form>
      </v-card-text>
      <v-card-actions class="pa-4">
        <v-spacer />
        <v-btn variant="text" class="rounded-lg font-weight-medium px-4" @click="close">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" class="rounded-lg font-weight-bold px-4" :disabled="saving" :loading="saving" @click="confirm">
          Guardar Unidad
          <v-tooltip activator="parent" location="top"
            >Persistir cambios en el manual</v-tooltip
          >
        </v-btn>
      </v-card-actions>
    </v-card>

    <!-- MODAL INTERNO: AGREGAR/EDITAR FUNCIÓN -->
    <v-dialog v-model="modalFuncionDialog" max-width="600">
      <v-card>
        <v-card-title class="font-weight-bold">
          {{
            editingFuncionIndex !== null ? "Editar Función" : "Agregar Función"
          }}
        </v-card-title>
        <v-card-text class="pt-4">
          <v-text-field
            v-model="formFuncion.funcion"
            label="Función"
            :hint="hints.unidadForm.funcion"
            :persistent-hint="false"
            variant="underlined"
            autocomplete="off"
          />
          <v-text-field
            v-model="formFuncion.baseLegal"
            label="Base Legal"
            :hint="hints.unidadForm.baseLegal"
            :persistent-hint="false"
            variant="underlined"
            class="mt-4"
            autocomplete="off"
          >
            <template #label>
              <span class="d-inline-flex align-center" style="pointer-events: auto;">
                Base Legal
                <HelpTooltip :text="hints.conceptos.baseLegal" />
              </span>
            </template>
          </v-text-field>
        </v-card-text>
        <v-card-actions class="pa-4">
          <v-spacer />
          <v-btn variant="text" class="rounded-lg font-weight-medium px-4" @click="modalFuncionDialog = false">Cancelar</v-btn>
          <v-btn color="primary" variant="flat" class="rounded-lg font-weight-bold px-4" @click="guardarFuncion">Guardar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-dialog>
</template>

<style scoped>
.unidad-dialog-header {
  white-space: normal !important;
  word-break: break-word;
  overflow-wrap: anywhere;
  line-height: 1.4;
}

.unidad-dialog-title-wrapper {
  min-width: 0;
  cursor: default;
}

.unidad-dialog-title-wrapper:focus-visible {
  outline: 2px solid var(--v-theme-primary, #007bff);
  outline-offset: 2px;
  border-radius: 4px;
}

.unidad-dialog-title-text {
  white-space: normal !important;
  word-break: break-word;
  overflow-wrap: anywhere;
  line-height: 1.4;
  display: inline;
}

.unidad-form-search-sticky {
  position: sticky;
  top: -16px;
  margin-top: -16px;
  padding-top: 16px;
  padding-bottom: 12px;
  z-index: 10;
  background-color: var(--mof-surface, #ffffff);
  border-bottom: 1px solid var(--mof-border-nav, rgba(0, 0, 0, 0.08));
  margin-bottom: 16px;
}

.section-search-match {
  position: relative;
  box-shadow: 0 0 0 2px rgba(var(--v-theme-primary, 25, 118, 210), 0.45) !important;
  border-radius: 8px;
  transition: box-shadow 0.25s ease-in-out;
}

/* MOF-080: Ajuste de línea, sin máscara superior y auto-grow del objetivo institucional */
.unidad-objetivo-textarea,
.unidad-objetivo-textarea :deep(.v-field) {
  --v-field-padding-top: 10px !important;
  --v-field-padding-bottom: 6px !important;
}

.unidad-objetivo-textarea :deep(textarea),
.unidad-objetivo-textarea :deep(.v-field__input),
.unidad-objetivo-textarea :deep(.v-field--variant-underlined .v-field__input),
.unidad-objetivo-textarea :deep(.v-textarea__sizer) {
  -webkit-mask-image: none !important;
  mask-image: none !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
  width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  line-height: 1.5 !important;
  padding-top: 10px !important;
  padding-bottom: 6px !important;
  overflow-x: hidden !important;
  overflow-y: hidden !important;
}

.unidad-objetivo-textarea :deep(.v-field__field),
.unidad-objetivo-textarea :deep(.v-field) {
  width: 100%;
  max-width: 100%;
  min-width: 0;
}
</style>
