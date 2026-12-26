import { Text as RNText, type TextProps } from "react-native";

/**
 * Límite global de escalado tipográfico para respetar accesibilidad (letra más
 * cómoda para productores) sin que tamaños extremos de Android (150%–200%)
 * rompan tarjetas, tablas, encabezados ni la barra de navegación.
 */
export const DEFAULT_MAX_FONT_SCALE = 1.25;

export default function Text({
  maxFontSizeMultiplier = DEFAULT_MAX_FONT_SCALE,
  ...props
}: TextProps) {
  return <RNText maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}
