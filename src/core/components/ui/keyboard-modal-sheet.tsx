import { useKeyboardHeight } from "@/core/hooks/use-keyboard-height";
import { useState, type ReactNode } from "react";
import {
  Keyboard,
  Modal,
  Pressable,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface KeyboardModalSheetProps {
  visible: boolean;
  onRequestClose?: () => void;
  /** Si es false, tocar el fondo oscuro no cierra el modal (útil durante cargas). */
  dismissable?: boolean;
  /** Padding horizontal interno de la hoja (por defecto `px-5`). */
  contentClassName?: string;
  children: ReactNode;
}

/**
 * Bottom sheet modal resistente al teclado en todos los dispositivos Android e iOS.
 *
 * Detecta si la ventana del Modal ya fue redimensionada por el sistema (tablets /
 * algunos Android con adjustResize) o si permaneció a pantalla completa (Huawei,
 * OPPO, Xiaomi, Android Edge-to-Edge) y aplica únicamente el desplazamiento faltante,
 * acotando además `maxHeight` al espacio visible real sobre el teclado.
 */
export default function KeyboardModalSheet({
  visible,
  onRequestClose,
  dismissable = true,
  contentClassName = "px-5",
  children,
}: KeyboardModalSheetProps) {
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const [containerHeight, setContainerHeight] = useState(0);
  const [baselineHeight, setBaselineHeight] = useState(0);

  function handleContainerLayout(event: LayoutChangeEvent) {
    const nextHeight = event.nativeEvent.layout.height;
    setContainerHeight(nextHeight);
    if (keyboardHeight === 0 && nextHeight > 0) {
      setBaselineHeight(nextHeight);
    }
  }

  // Cuánto redujo ya el sistema operativo la altura de la ventana al abrir el teclado.
  const systemShrunk =
    baselineHeight > 0 && containerHeight > 0
      ? Math.max(0, baselineHeight - containerHeight)
      : 0;

  // Desplazamiento adicional necesario para que el sheet quede justo encima del teclado.
  const effectiveKeyboardOffset =
    keyboardHeight > 0 ? Math.max(0, keyboardHeight - systemShrunk) : 0;

  const availableHeight =
    containerHeight > 0
      ? Math.max(220, containerHeight - effectiveKeyboardOffset - insets.top - 16)
      : undefined;

  const sheetBottomPadding =
    keyboardHeight > 0 ? 16 : Math.max(insets.bottom, 16) + 12;

  function handleBackdropPress() {
    if (!dismissable) return;
    Keyboard.dismiss();
    onRequestClose?.();
  }

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={dismissable ? onRequestClose : undefined}
    >
      <View
        onLayout={handleContainerLayout}
        style={{ paddingBottom: effectiveKeyboardOffset }}
        className="flex-1 justify-end bg-black/50"
      >
        <Pressable
          className="absolute inset-0"
          onPress={handleBackdropPress}
        />

        <View
          style={{
            maxHeight: availableHeight ?? "90%",
            paddingBottom: sheetBottomPadding,
          }}
          className={`overflow-hidden rounded-t-3xl bg-backgroundElement pt-3 dark:bg-backgroundElement-dark ${contentClassName}`}
        >
          {children}
        </View>
      </View>
    </Modal>
  );
}
