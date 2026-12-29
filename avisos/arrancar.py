#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Arranca el bot de Dulce Gustito y los avisos de pedidos a la vez, en una sola pantalla de Pydroid.
No cambia el archivo del bot: lo ejecuta tal cual.
Pon este archivo en la misma carpeta que dulcegustito_bot.py y avisos.py, y ejecuta este en vez del bot."""
import os, re, runpy, sys, threading, time, traceback

AQUI = os.path.dirname(os.path.abspath(__file__))
BOT = os.path.join(AQUI, 'dulcegustito_bot.py')
sys.path.insert(0, AQUI)

if not os.path.exists(BOT):
    sys.exit('No encuentro dulcegustito_bot.py en esta carpeta:\n%s\nPon arrancar.py y avisos.py en la misma carpeta que el bot.' % AQUI)
try:
    import avisos
except ImportError:
    sys.exit('No encuentro avisos.py en esta carpeta:\n%s' % AQUI)

# Con datos.json del bot no hace falta el código: los avisos leen lo que el bot ya bajó del canal.
# Si aún no existe (primera vez del bot), se pide aquí, antes de arrancar el bot, para que no se mezcle con lo que escribe.
try:
    codigo = open(avisos.F_CFG, encoding='utf-8').read().strip()
except FileNotFoundError:
    codigo = ''
while not avisos.datos_bot() and not re.match(r'^dg1:\d+:[\w-]+:-?\d+$', codigo):
    codigo = input('Avisos: pega el código de sincronización (empieza por dg1:) y pulsa Enter:\n').strip()
if re.match(r'^dg1:\d+:[\w-]+:-?\d+$', codigo):
    with open(avisos.F_CFG, 'w', encoding='utf-8') as f:
        f.write(codigo)


def correr_avisos():
    while True:
        try:
            avisos.main()
        except Exception:
            print('[avisos] Se detuvo por un error, lo reinicio en 30 s:\n' + traceback.format_exc(limit=3), flush=True)
            time.sleep(30)


threading.Thread(target=correr_avisos, name='avisos', daemon=True).start()
time.sleep(1)
print('[arranque] Avisos en marcha. Ahora arranco el bot.', flush=True)
runpy.run_path(BOT, run_name='__main__')
