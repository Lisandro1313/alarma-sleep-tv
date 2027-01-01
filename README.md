# 🌙 Sleep & Alarma TV

Reloj, temporizador para dormir y alarmas, pensado para la pantalla del televisor.

![Temporizador y alarma sonando](docs/capturas.png)

## Qué hace

- **Temporizador** de 15 minutos a 2 horas.
- **Sonidos para dormir:** lluvia, océano, bosque, chimenea, viento y ruido blanco.
- **Alarmas** con etiqueta, tres sonidos, repetición y posponer 5 minutos.

## Tecnologías

React Native 0.81, Expo 54, TypeScript y expo-av. Los sonidos vienen dentro de la app: no necesita internet.

## Cómo correrla

```bash
npm install
npm start
```

Escaneá el QR con [Expo Go](https://expo.dev/go), o usá `npm run android` / `npm run ios`.

> Las alarmas suenan con la app abierta. Mientras está en uso, mantiene la pantalla encendida.
