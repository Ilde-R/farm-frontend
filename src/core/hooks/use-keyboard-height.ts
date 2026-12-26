import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

/**
 * Devuelve la altura actual del teclado en pantalla (0 cuando está oculto).
 * Funciona de forma consistente en Android (incluyendo Huawei EMUI/HarmonyOS,
 * ColorOS/OPPO y Edge-to-Edge) e iOS.
 */
export function useKeyboardHeight(): number {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      const height = event.endCoordinates?.height ?? 0;
      setKeyboardHeight(height);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return keyboardHeight;
}
