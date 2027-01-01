import { useState } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type Props = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };

// Con control remoto o teclado no hay cursor: el borde muestra dónde está el foco.
export default function Boton({ style, ...props }: Props) {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      style={({ pressed }) => [style, pressed && styles.apretado, foco && styles.foco]}
    />
  );
}

const styles = StyleSheet.create({
  apretado: { opacity: 0.6 },
  foco: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: '#FFD54F', outlineOffset: 2 },
});
