import { useState, useEffect } from 'react';
import { AppState } from 'react-native';

export function useReloj() {
  const [ahora, setAhora] = useState(new Date());

  useEffect(() => {
    const actualizar = () => setAhora(new Date());
    const interval = setInterval(actualizar, 1000);
    // El sistema frena el intervalo en segundo plano: al volver se pone en hora enseguida
    const estado = AppState.addEventListener('change', e => { if (e === 'active') actualizar(); });
    return () => {
      clearInterval(interval);
      estado.remove();
    };
  }, []);

  const dos = (n: number) => String(n).padStart(2, '0');
  const fecha = ahora.toLocaleDateString('es-AR', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  return { ahora, horas: dos(ahora.getHours()), minutos: dos(ahora.getMinutes()), segundos: dos(ahora.getSeconds()), fecha };
}
