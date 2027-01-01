# Sleep & Alarma TV

A clock, sleep timer and alarms, designed for a TV screen. The interface is in Spanish.

![Sleep sounds, alarm list and a ringing alarm](docs/capturas.png)

## Features

- **Sleep timer** from 15 minutes to 2 hours. When it ends, it stops the sound and turns the screen black.
- **Sleep sounds:** rain, ocean, forest, fireplace, wind and white noise. They ship with the app, so no internet is needed.
- **Alarms** with a label, three sounds, repetition (once, daily, weekdays, weekends) and a 5-minute snooze.
- **Visible focus** on every button, for a keyboard or a remote control.

## Limits

- **Alarms only ring while the app is open on screen.** They do not use system alarms or notifications. If you leave the app, turn the device off or lose power, they will not ring. The app says so on the alarm screen.
- If the system paused the app and it comes back within 10 minutes, the alarm still rings. After that, it is listed as missed.
- An app cannot switch the TV off. You still have to do that.
- Snoozed alarms are lost if the app closes.
- Tested in a browser. Not tested on a real TV.

## How alarms stay accurate

The rules are in [`src/logica/alarmas.ts`](src/logica/alarmas.ts), with no React code. Each alarm remembers the last moment it was checked. Every second, the app asks "was there an alarm between that moment and now?" instead of "is it 7:00 right now?".

| Case | Result |
| --- | --- |
| The app was paused during the exact minute | It rings late, or it is listed as missed |
| The clock goes forward and 2:30 does not exist | It rings once, at 3:30 |
| The clock goes back and 1:30 happens twice | It rings only the first time |
| Two alarms at the same time | They wait in line, one after the other |

## Run it

You need Node 22.18 or newer.

```bash
npm install
npm start        # scan the QR code with Expo Go
npm run web      # open it in a browser
```

## Checks

```bash
npm test         # alarm and timer rules
npm run check    # TypeScript
npm run build    # web build in dist/
```

Built with React Native, Expo 54, TypeScript and expo-av.
