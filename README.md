# Recordatorio

Calendario personal: papeles y citas con avisos, festivos de Francia y de España (La Rioja / Logroño), fiestas musulmanas y vacaciones escolares francesas (zona A, Dordogne).

- **Página web (instalable desde Chrome):** https://mundial-45.github.io/Recordatorio/
- **App Android (APK):** [Releases → apk-latest](../../releases/tag/apk-latest). Se recompila sola con cada cambio en `main`.

## Qué incluye
- Papeles y citas con plantillas (DNI, pasaporte, carte de séjour, contrôle technique/ITV, seguros…), repetición anual o mensual y avisos de 3 meses a 1 hora antes.
- Festivos de Francia (calculados), de España y La Rioja, fiestas musulmanas (calendario Umm al-Qura, con ajuste de −1 a +2 días) y vacaciones escolares de la zona A 2026-2027.
- Calendario mensual y agenda.
- **Android:** avisos programados por el sistema y copia automática en una carpeta elegida (`recordatorios-backup.json` más una copia diaria, 14 días).
- **Web:** exportar/importar archivo; los avisos solo salen con la página abierta.

## Estructura
- `index.html`, `app.js`, `data.js`, `sw.js`, `manifest.webmanifest`: la app web.
- `android-app/`: envoltorio Capacitor, plugin de carpeta de copia y clave de firma fija.
- `.github/workflows/android.yml`: compila el APK y lo publica en Releases.

## Activar la página
Settings → Pages → Branch `main`, carpeta `/ (root)`.
