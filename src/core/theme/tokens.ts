/**
 * Single source of truth for the app palette.
 *
 * Consumed by:
 * - `tailwind.config.js` (NativeWind classes: `text-primary dark:text-primary-dark`)
 * - `core/constants/theme.ts` (imperative consumers via `useTheme()`)
 *
 * Add or change colors here only — both sides stay in sync.
 *
 * Design system: "Profundidad Viva"
 * Primary: Teal-600 (#0D9488) — identidad acuícola, moderna y diferenciada.
 * Accent:  Amber-500 (#F59E0B) — alertas y umbrales críticos.
 */
export const colors = {
  light: {
    // --- Tipografía ---
    text: "#0F172A",              // Slate-900: más neutro y limpio que el azul marino anterior
    textSecondary: "#64748B",     // Slate-500: mejor contraste en fondo claro
    textTertiary: "#94A3B8",      // Slate-400
    textError: "#B91C1C",         // Red-700

    // --- Fondos ---
    background: "#F8FAFB",        // Blanco levemente cálido: más limpio que el gris frío anterior
    backgroundElement: "#FFFFFF",
    backgroundSelected: "#F1F5F9", // Slate-100: más definido, mejor separación visual

    // --- Bordes ---
    border: "#E2E8F0",            // Slate-200: más visible para separar cards

    // --- Marca y estados ---
    primary: "#0D9488",           // Teal-600: identidad acuícola ✦ cambio principal
    primaryForeground: "#FFFFFF",
    success: "#10B981",           // Emerald-500: más vivo que el anterior
    info: "#0EA5E9",              // Sky-500
    warning: "#F59E0B",           // Amber-500: más brillante para alertas de umbral
    danger: "#EF4444",            // Red-500: más visible en fondos claros
  },
  dark: {
    // --- Tipografía ---
    text: "#F1F5F9",              // Slate-100: blanco suave, menos agresivo que #fff puro
    textSecondary: "#94A3B8",     // Slate-400
    textTertiary: "#64748B",      // Slate-500
    textError: "#FCA5A5",         // Red-300

    // --- Fondos ---
    background: "#0C1117",        // Slate casi negro: más profundidad, menos agotador
    backgroundElement: "#161B22", // GitHub-dark: contraste limpio con el fondo
    backgroundSelected: "#1E2A37", // Tono azulado sutil, cohesivo con el teal

    // --- Bordes ---
    border: "#273344",            // Azul-gris oscuro: más definido que el gris neutro anterior

    // --- Marca y estados ---
    primary: "#2DD4BF",           // Teal-300: luminoso en dark mode, pasa WCAG AA
    primaryForeground: "#0F172A",
    success: "#34D399",           // Emerald-400 ✓ se mantiene (ya era correcto)
    info: "#38BDF8",              // Sky-400
    warning: "#FCD34D",           // Amber-300 ✓ se mantiene
    danger: "#F87171",            // Red-400 ✓ se mantiene
  },
} as const;

export type ThemeColor = keyof typeof colors.light & keyof typeof colors.dark;

/**
 * Palette of the animated flow lines on the tank map — mode-aware, kept here
 * with the rest of the color source of truth.
 * Updated to match the new Teal primary palette.
 */
export const flowColors = {
  light: { trunk: "#0D9488", flow: "#0F766E" }, // Teal-600 / Teal-700
  dark:  { trunk: "#2DD4BF", flow: "#5EEAD4" }, // Teal-300 / Teal-200
} as const;
