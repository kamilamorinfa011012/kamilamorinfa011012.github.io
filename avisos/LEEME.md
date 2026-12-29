# Avisos de pedidos (en pausa, sin publicar)

Rama `avisos-de-pedidos`. Aprobado por Kamila con capturas el 28 dic 2026; falta unirla a la rama principal.

## Qué hace
- App (`index.html`, `sw.js`): notificaciones Web Push, número de pedidos nuevos en el botón Pedidos y en el icono, lista y etiqueta "Nuevo", tarjeta "Avisos de pedidos" en Ajustes (activar, probar, desactivar).
- `avisos/avisos.py`: corre en el teléfono de la casa, aparte del bot de Telegram. Solo usa Python estándar. Lee el canal de datos cada 5 s (índice fijado DG2) y manda la notificación cifrada a los demás móviles. Pide el código `dg1:` la primera vez y lo guarda junto al programa (nunca subirlo a GitHub).
- Cada móvil guarda su suscripción y su propia clave VAPID en `DB.config.push_<móvil>`, que viaja por la sincronización.
- Avisa de: pedido nuevo, cambio de fecha, hora o dulces, cancelación, eliminación y reactivación. No avisa de cobros ni a quien hizo el cambio (`pdev`).

## Teléfono de la casa
El bot y los avisos corren juntos en una sola pantalla de Pydroid con `avisos/arrancar.py`: pide el código `dg1:` si falta, pone los avisos en un hilo aparte y ejecuta `dulcegustito_bot.py` tal cual (sin cambiarlo). Los tres archivos van en la misma carpeta que el bot y su `config.json`.

Con `arrancar.py`, los avisos leen `datos.json` del bot (que el bot baja del canal cada 30 s) y no consultan a Telegram; así no compiten con el bot por el límite de Telegram (el 28 dic, leyendo el canal por su cuenta, daba "Too Many Requests"). Sin `datos.json`, leen el canal como antes.

## Móviles
Pixel de Kamila (solo punto en el icono), Samsung A54 (punto o número), iPhone de la mamá (número; necesita iOS 16.4+ y la app agregada a la pantalla de inicio desde Safari).

## Descartado
ntfy.sh: rechaza los avisos enviados desde otras páginas web (HTTP 403).

## Probado
Simulación completa con dos móviles, canal y servicio de notificaciones falsos; cifrado comprobado con el ejemplo oficial de RFC 8291.
Sin probar: entrega real de Google y Apple en Cuba.

## Falta
1. Unir la rama y publicar.
2. Poner `avisos.py` y `arrancar.py` en la carpeta del bot (Pydroid, S23) y arrancar con `arrancar.py`.
3. Activar avisos en los tres móviles y usar "Enviar una prueba" con el teléfono bloqueado.
