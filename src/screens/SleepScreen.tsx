import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Modal, Animated,
} from 'react-native';
import { Audio } from 'expo-av';
import { useReloj } from '../hooks/useReloj';

const OPCIONES_SLEEP = [
  { label: '15 min', segundos: 15 * 60 },
  { label: '30 min', segundos: 30 * 60 },
  { label: '45 min', segundos: 45 * 60 },
  { label: '1 hora', segundos: 60 * 60 },
  { label: '1:30 hs', segundos: 90 * 60 },
  { label: '2 horas', segundos: 120 * 60 },
];

export default function SleepScreen() {
  const { horas, minutos, segundos, fecha } = useReloj();
  const [tiempoRestante, setTiempoRestante] = useState<number | null>(null);
  const [activo, setActivo] = useState(false);
  const [mostrarPantallaOscura, setMostrarPantallaOscura] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const soundRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      soundRef.current?.unloadAsync();
    };
  }, []);

  const iniciarSleep = (seg: number) => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setTiempoRestante(seg);
    setActivo(true);

    intervalRef.current = setInterval(() => {
      setTiempoRestante(prev => {
        if (prev === null || prev <= 1) {
          clearInterval(intervalRef.current!);
          setActivo(false);
          activarPantallaOscura();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const cancelarSleep = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setTiempoRestante(null);
    setActivo(false);
  };

  const activarPantallaOscura = async () => {
    setMostrarPantallaOscura(true);
    Animated.timing(fadeAnim, { toValue: 1, duration: 3000, useNativeDriver: true }).start();
    // Sonido suave de aviso
    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri: 'https://assets.mixkit.co/sfx/preview/mixkit-software-interface-start-2574.mp3' },
        { shouldPlay: true, volume: 0.5 }
      );
      soundRef.current = sound;
    } catch {}
  };

  const formatTiempo = (seg: number) => {
    const h = Math.floor(seg / 3600);
    const m = Math.floor((seg % 3600) / 60);
    const s = seg % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <View style={styles.container}>
      {/* Reloj principal — grande para la tele */}
      <Text style={styles.relojGrande}>{horas}:{minutos}</Text>
      <Text style={styles.segundos}>{segundos}</Text>
      <Text style={styles.fecha}>{fecha}</Text>

      <View style={styles.divider} />

      <Text style={styles.titulo}>⏾  Sleep Timer</Text>
      <Text style={styles.subtitulo}>¿En cuánto tiempo apagás la tele?</Text>

      {/* Opciones */}
      {!activo ? (
        <View style={styles.opcionesGrid}>
          {OPCIONES_SLEEP.map(op => (
            <TouchableOpacity
              key={op.segundos}
              style={styles.opcionBtn}
              onPress={() => iniciarSleep(op.segundos)}
              hasTVPreferredFocus={op.segundos === 30 * 60}
            >
              <Text style={styles.opcionTexto}>{op.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <View style={styles.cuentaRegresivaContainer}>
          <Text style={styles.cuentaRegreLabel}>Apagando en</Text>
          <Text style={styles.cuentaRegresiva}>
            {tiempoRestante !== null ? formatTiempo(tiempoRestante) : '--:--'}
          </Text>
          <TouchableOpacity style={styles.cancelarBtn} onPress={cancelarSleep}>
            <Text style={styles.cancelarText}>✕  Cancelar</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Pantalla oscura modal */}
      <Modal visible={mostrarPantallaOscura} animationType="none" statusBarTranslucent>
        <Animated.View style={[styles.pantallaOscura, { opacity: fadeAnim }]}>
          <Text style={styles.pantallaOscuraTitulo}>🌙</Text>
          <Text style={styles.pantallaOscuraTexto}>Hora de dormir</Text>
          <Text style={styles.pantallaOscuraSub}>Apagá la televisión</Text>
          <TouchableOpacity
            style={styles.pantallaOscuraBtn}
            onPress={() => {
              setMostrarPantallaOscura(false);
              fadeAnim.setValue(0);
              soundRef.current?.unloadAsync();
            }}
          >
            <Text style={styles.pantallaOscuraBtnText}>Continuar viendo</Text>
          </TouchableOpacity>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#050510',
    alignItems: 'center', justifyContent: 'center', padding: 40,
  },
  relojGrande: {
    fontSize: 120, fontWeight: '100', color: '#ffffff',
    letterSpacing: 8, lineHeight: 130,
  },
  segundos: { fontSize: 36, color: '#ffffff44', marginTop: -10 },
  fecha: {
    fontSize: 22, color: '#ffffff66', marginTop: 8,
    textTransform: 'capitalize',
  },
  divider: {
    width: 80, height: 1, backgroundColor: '#ffffff22',
    marginVertical: 32,
  },
  titulo: { fontSize: 32, color: '#fff', fontWeight: '300', marginBottom: 8 },
  subtitulo: { fontSize: 18, color: '#ffffff66', marginBottom: 32 },
  opcionesGrid: {
    flexDirection: 'row', flexWrap: 'wrap',
    justifyContent: 'center', gap: 16, maxWidth: 600,
  },
  opcionBtn: {
    width: 160, paddingVertical: 24,
    backgroundColor: '#ffffff11', borderRadius: 16,
    alignItems: 'center', borderWidth: 1, borderColor: '#ffffff22',
  },
  opcionTexto: { color: '#fff', fontSize: 24, fontWeight: '300' },
  cuentaRegresivaContainer: { alignItems: 'center' },
  cuentaRegreLabel: { fontSize: 22, color: '#ffffff66', marginBottom: 8 },
  cuentaRegresiva: {
    fontSize: 80, fontWeight: '100', color: '#4FC3F7',
    letterSpacing: 4,
  },
  cancelarBtn: {
    marginTop: 32, paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40,
    borderWidth: 1, borderColor: '#ffffff33',
  },
  cancelarText: { color: '#ffffff88', fontSize: 20 },
  pantallaOscura: {
    flex: 1, backgroundColor: '#000',
    alignItems: 'center', justifyContent: 'center',
  },
  pantallaOscuraTitulo: { fontSize: 80, marginBottom: 16 },
  pantallaOscuraTexto: {
    fontSize: 52, color: '#ffffff', fontWeight: '100', marginBottom: 12,
  },
  pantallaOscuraSub: { fontSize: 28, color: '#ffffff44', marginBottom: 60 },
  pantallaOscuraBtn: {
    paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40,
    borderWidth: 1, borderColor: '#ffffff22',
  },
  pantallaOscuraBtnText: { color: '#ffffff66', fontSize: 20 },
});
