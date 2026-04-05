import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Modal, Animated, ScrollView,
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

const SONIDOS_AMBIENTE = [
  { id: 'lluvia', label: 'Lluvia', emoji: '🌧️', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
  { id: 'oceano', label: 'Océano', emoji: '🌊', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
  { id: 'bosque', label: 'Bosque', emoji: '🌿', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' },
  { id: 'fuego', label: 'Chimenea', emoji: '🔥', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3' },
  { id: 'viento', label: 'Viento', emoji: '💨', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3' },
  { id: 'cafe', label: 'Café', emoji: '☕', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3' },
];

export default function SleepScreen() {
  const { horas, minutos, segundos, fecha } = useReloj();
  const [tiempoRestante, setTiempoRestante] = useState<number | null>(null);
  const [activo, setActivo] = useState(false);
  const [mostrarPantallaOscura, setMostrarPantallaOscura] = useState(false);
  const [sonidoActivo, setSonidoActivo] = useState<string | null>(null);
  const [volumen, setVolumen] = useState(0.5);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const soundRef = useRef<Audio.Sound | null>(null);
  const ambienteRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
    });
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      soundRef.current?.unloadAsync();
      ambienteRef.current?.unloadAsync();
    };
  }, []);

  const reproducirAmbiente = async (sonidoId: string) => {
    const s = SONIDOS_AMBIENTE.find(s => s.id === sonidoId);
    if (!s) return;

    // Si ya está activo ese sonido, detenerlo
    if (sonidoActivo === sonidoId) {
      await ambienteRef.current?.unloadAsync();
      ambienteRef.current = null;
      setSonidoActivo(null);
      return;
    }

    await ambienteRef.current?.unloadAsync();
    setSonidoActivo(sonidoId);
    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri: s.uri },
        { shouldPlay: true, isLooping: true, volume: volumen }
      );
      ambienteRef.current = sound;
    } catch {
      setSonidoActivo(null);
    }
  };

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
    // Fade out del ambiente
    await ambienteRef.current?.setVolumeAsync(0);
    await ambienteRef.current?.unloadAsync();
    setSonidoActivo(null);
    setMostrarPantallaOscura(true);
    Animated.timing(fadeAnim, { toValue: 1, duration: 3000, useNativeDriver: true }).start();
  };

  const formatTiempo = (seg: number) => {
    const h = Math.floor(seg / 3600);
    const m = Math.floor((seg % 3600) / 60);
    const s = seg % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* Reloj principal */}
      <Text style={styles.relojGrande}>{horas}:{minutos}</Text>
      <Text style={styles.segundosText}>{segundos}</Text>
      <Text style={styles.fecha}>{fecha}</Text>

      <View style={styles.divider} />

      {/* Sonidos ambiente */}
      <Text style={styles.titulo}>🎵 Sonido ambiente</Text>
      <Text style={styles.subtitulo}>Elegí un sonido relajante</Text>
      <View style={styles.sonidosGrid}>
        {SONIDOS_AMBIENTE.map(s => (
          <TouchableOpacity
            key={s.id}
            style={[styles.sonidoBtn, sonidoActivo === s.id && styles.sonidoBtnActivo]}
            onPress={() => reproducirAmbiente(s.id)}
          >
            <Text style={styles.sonidoEmoji}>{s.emoji}</Text>
            <Text style={[styles.sonidoLabel, sonidoActivo === s.id && styles.sonidoLabelActivo]}>
              {s.label}
            </Text>
            {sonidoActivo === s.id && (
              <View style={styles.sonidoActivoIndicator} />
            )}
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.divider} />

      {/* Sleep timer */}
      <Text style={styles.titulo}>⏾  Sleep Timer</Text>
      <Text style={styles.subtitulo}>¿En cuánto tiempo apagás la tele?</Text>

      {!activo ? (
        <View style={styles.opcionesGrid}>
          {OPCIONES_SLEEP.map(op => (
            <TouchableOpacity
              key={op.segundos}
              style={styles.opcionBtn}
              onPress={() => iniciarSleep(op.segundos)}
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

      {/* Pantalla oscura */}
      <Modal visible={mostrarPantallaOscura} animationType="none" statusBarTranslucent>
        <Animated.View style={[styles.pantallaOscura, { opacity: fadeAnim }]}>
          <Text style={styles.pantallaOscuraTitulo}>🌙</Text>
          <Text style={styles.pantallaOscuraTexto}>Hora de dormir</Text>
          <Text style={styles.pantallaOscuraSub}>Apagá la televisión</Text>
          <TouchableOpacity
            style={styles.pantallaOscuraBtn}
            onPress={() => { setMostrarPantallaOscura(false); fadeAnim.setValue(0); soundRef.current?.unloadAsync(); }}
          >
            <Text style={styles.pantallaOscuraBtnText}>Continuar viendo</Text>
          </TouchableOpacity>
        </Animated.View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#050510' },
  container: { alignItems: 'center', justifyContent: 'center', padding: 40, paddingBottom: 60 },
  relojGrande: { fontSize: 110, fontWeight: '100', color: '#ffffff', letterSpacing: 8, lineHeight: 120 },
  segundosText: { fontSize: 36, color: '#ffffff44', marginTop: -10 },
  fecha: { fontSize: 22, color: '#ffffff66', marginTop: 8, textTransform: 'capitalize' },
  divider: { width: 80, height: 1, backgroundColor: '#ffffff22', marginVertical: 32 },
  titulo: { fontSize: 28, color: '#fff', fontWeight: '300', marginBottom: 8 },
  subtitulo: { fontSize: 16, color: '#ffffff66', marginBottom: 24 },

  sonidosGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, maxWidth: 500 },
  sonidoBtn: {
    width: 110, paddingVertical: 20, backgroundColor: '#ffffff0d',
    borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: '#ffffff1a',
  },
  sonidoBtnActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  sonidoEmoji: { fontSize: 32, marginBottom: 6 },
  sonidoLabel: { color: '#ffffff88', fontSize: 14 },
  sonidoLabelActivo: { color: '#4FC3F7', fontWeight: '700' },
  sonidoActivoIndicator: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: '#4FC3F7', marginTop: 6,
  },

  opcionesGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, maxWidth: 600 },
  opcionBtn: {
    width: 150, paddingVertical: 24, backgroundColor: '#ffffff11',
    borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: '#ffffff22',
  },
  opcionTexto: { color: '#fff', fontSize: 22, fontWeight: '300' },
  cuentaRegresivaContainer: { alignItems: 'center' },
  cuentaRegreLabel: { fontSize: 22, color: '#ffffff66', marginBottom: 8 },
  cuentaRegresiva: { fontSize: 80, fontWeight: '100', color: '#4FC3F7', letterSpacing: 4 },
  cancelarBtn: {
    marginTop: 32, paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40, borderWidth: 1, borderColor: '#ffffff33',
  },
  cancelarText: { color: '#ffffff88', fontSize: 20 },
  pantallaOscura: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  pantallaOscuraTitulo: { fontSize: 80, marginBottom: 16 },
  pantallaOscuraTexto: { fontSize: 52, color: '#ffffff', fontWeight: '100', marginBottom: 12 },
  pantallaOscuraSub: { fontSize: 28, color: '#ffffff44', marginBottom: 60 },
  pantallaOscuraBtn: {
    paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40, borderWidth: 1, borderColor: '#ffffff22',
  },
  pantallaOscuraBtnText: { color: '#ffffff66', fontSize: 20 },
});
