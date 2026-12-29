#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Avisos de pedidos de Dulce Gustito.
Corre en el teléfono de la casa, aparte del bot. Mira el canal de datos y, cuando alguien guarda,
cambia o cancela un pedido, manda una notificación a los demás móviles.
Uso:  python arrancar.py   (bot y avisos juntos; recomendado)
      python avisos.py      (solo los avisos; la primera vez pide el código dg1:... de la sincronización)
Si encuentra datos.json del bot en la misma carpeta, lee los pedidos de ahí (el bot ya los baja del canal
cada 30 s) y no hace ninguna consulta a Telegram: así no compite con el bot ni provoca "Too Many Requests".
No hay que instalar nada más que Python."""
import base64, datetime, hashlib, hmac, json, os, re, secrets, sys, time, urllib.error, urllib.request, zlib

AQUI = os.path.dirname(os.path.abspath(__file__))
F_CFG = os.path.join(AQUI, 'avisos_codigo.txt')
F_EST = os.path.join(AQUI, 'avisos_estado.json')
TG = os.environ.get('DG_TG', 'https://api.telegram.org')
CADA = float(os.environ.get('DG_CADA', '5'))
HORAS_MAX = 12

# ---------- cifrado de las notificaciones (Web Push: RFC 8291, 8188 y 8292) ----------
P = 2**256 - 2**224 + 2**192 + 2**96 - 1
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
     0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)

def suma(a, b):
    if a is None: return b
    if b is None: return a
    if a[0] == b[0]:
        if (a[1] + b[1]) % P == 0: return None
        m = (3 * a[0] * a[0] - 3) * pow(2 * a[1], P - 2, P) % P
    else:
        m = (b[1] - a[1]) * pow(b[0] - a[0], P - 2, P) % P
    x = (m * m - a[0] - b[0]) % P
    return x, (m * (a[0] - x) - a[1]) % P

def por(k, q):
    r = None
    while k:
        if k & 1: r = suma(r, q)
        q = suma(q, q); k >>= 1
    return r

def punto(b): return int.from_bytes(b[1:33], 'big'), int.from_bytes(b[33:65], 'big')
def bytes_punto(q): return b'\x04' + q[0].to_bytes(32, 'big') + q[1].to_bytes(32, 'big')
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def unb64(t): return base64.urlsafe_b64decode(t + '=' * (-len(t) % 4))

def _caja():
    p = q = 1; s = [0] * 256
    while True:
        p = p ^ ((p << 1) & 255) ^ (0x1b if p & 128 else 0)
        q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255
        if q & 128: q ^= 9
        x = q ^ (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4)
        s[p] = (x ^ 0x63) & 255
        if p == 1: break
    s[0] = 0x63
    return s
S = _caja()

def claves(k):
    w = [list(k[i:i + 4]) for i in range(0, 16, 4)]; rc = 1
    for i in range(4, 44):
        t = w[i - 1][:]
        if i % 4 == 0:
            t = [S[b] for b in t[1:] + t[:1]]; t[0] ^= rc
            rc = (rc << 1) ^ (0x11b if rc & 128 else 0)
        w.append([a ^ b for a, b in zip(w[i - 4], t)])
    return [sum(w[i:i + 4], []) for i in range(0, 44, 4)]

def bloque(rk, b):
    s = [x ^ y for x, y in zip(b, rk[0])]
    x2 = lambda a: ((a << 1) ^ 0x1b) & 255 if a & 128 else a << 1
    for r in range(1, 11):
        s = [S[s[(i + 4 * (i % 4)) % 16]] for i in range(16)]
        if r < 10:
            o = []
            for c in range(0, 16, 4):
                a = s[c:c + 4]; t = a[0] ^ a[1] ^ a[2] ^ a[3]
                o += [a[i] ^ t ^ x2(a[i] ^ a[(i + 1) % 4]) for i in range(4)]
            s = o
        s = [x ^ y for x, y in zip(s, rk[r])]
    return bytes(s)

def gcm(k, iv, claro):
    rk = claves(k); h = int.from_bytes(bloque(rk, bytes(16)), 'big')
    def mul(x):
        z = 0; v = h
        for i in range(127, -1, -1):
            if x >> i & 1: z ^= v
            v = v >> 1 ^ (0xe1 << 120 if v & 1 else 0)
        return z
    c = b''
    for i in range(0, len(claro), 16):
        c += bytes(a ^ b for a, b in zip(claro[i:i + 16], bloque(rk, iv + (i // 16 + 2).to_bytes(4, 'big'))))
    y = 0
    for i in range(0, len(c), 16): y = mul(y ^ int.from_bytes(c[i:i + 16].ljust(16, b'\0'), 'big'))
    y = mul(y ^ len(c) * 8)
    return c + (y ^ int.from_bytes(bloque(rk, iv + b'\0\0\0\1'), 'big')).to_bytes(16, 'big')

def hk(sal, ikm, info, n):
    prk = hmac.new(sal, ikm, hashlib.sha256).digest()
    return hmac.new(prk, info + b'\1', hashlib.sha256).digest()[:n]

def cifrar(texto, p256dh, auth, d=None, sal=None):
    ua = unb64(p256dh); d = d or secrets.randbelow(N - 1) + 1; sal = sal or secrets.token_bytes(16)
    yo = bytes_punto(por(d, G)); comun = por(d, punto(ua))[0].to_bytes(32, 'big')
    ikm = hk(unb64(auth), comun, b'WebPush: info\0' + ua + yo, 32)
    k = hk(sal, ikm, b'Content-Encoding: aes128gcm\0', 16); iv = hk(sal, ikm, b'Content-Encoding: nonce\0', 12)
    return sal + (4096).to_bytes(4, 'big') + bytes([65]) + yo + gcm(k, iv, texto + b'\2')

def firma(origen, priv):
    m = b64(b'{"typ":"JWT","alg":"ES256"}') + '.' + b64(json.dumps(
        {'aud': origen, 'exp': int(time.time()) + 12 * 3600, 'sub': 'https://kamilamorinfa011012.github.io'}).encode())
    z = int.from_bytes(hashlib.sha256(m.encode()).digest(), 'big'); d = int.from_bytes(unb64(priv), 'big')
    while True:
        k = secrets.randbelow(N - 1) + 1; r = por(k, G)[0] % N
        s = pow(k, N - 2, N) * (z + r * d) % N
        if r and s: return m + '.' + b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))

def push(mov, datos):
    """True = entregada al servicio; False = ese móvil ya no vale; excepción = reintentar"""
    u = mov['e']; cuerpo = cifrar(json.dumps(datos, ensure_ascii=False).encode(), mov['p'], mov['a'])
    q = urllib.request.Request(u, cuerpo, {'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm',
        'TTL': str(HORAS_MAX * 3600), 'Urgency': 'high',
        'Authorization': 'vapid t=%s, k=%s' % (firma('/'.join(u.split('/')[:3]), mov['k']), mov['v'])})
    try:
        urllib.request.urlopen(q, timeout=20).close(); return True
    except urllib.error.HTTPError as e:
        if e.code == 429 or e.code >= 500: raise
        log('El móvil de %s rechazó el aviso (%s). Que desactive y active los avisos en la app.' % (mov.get('n') or '?', e.code))
        return False

# ---------- canal de datos ----------
def log(t): print(time.strftime('%d/%m %H:%M:%S'), t, flush=True)

def tg(cfg, m, d):
    q = urllib.request.Request('%s/bot%s/%s' % (TG, cfg[0], m), json.dumps(d).encode(), {'Content-Type': 'application/json'})
    try: j = json.load(urllib.request.urlopen(q, timeout=25))
    except urllib.error.HTTPError as e: j = json.load(e)
    if not j.get('ok'):
        x = RuntimeError(m + ': ' + str(j.get('description'))); x.espera = (j.get('parameters') or {}).get('retry_after', 0); raise x
    return j['result']

TROZOS = {}
def leer(cfg, pm):
    global TROZOS
    ix = json.loads(pm['text'][3:]); d = {'config': {}, 'pedidos': []}; usados = {}
    for h, i in ix.get('b', []):
        if not i: continue
        t = TROZOS.get(i)
        if t is None:
            t = tg(cfg, 'editMessageReplyMarkup', {'chat_id': cfg[1], 'message_id': i, 'reply_markup': {'inline_keyboard': [[{'text': '·', 'callback_data': 'v' + secrets.token_hex(4)}]]}})['text']
            TROZOS[i] = t  # se guarda enseguida: si Telegram corta a mitad, al reintentar no se vuelve a leer desde el principio
        usados[i] = t
        x = t[2:] if t.startswith('j:') else zlib.decompress(base64.b64decode(t[2:]), -15).decode()
        for l in x.split('\n'):
            if l:
                k, r = json.loads(l)
                if k == 'config': d['config'] = r
                elif k == 'pedidos': d['pedidos'].append(r)
    TROZOS = usados
    return d

# ---------- qué se avisa ----------
DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']
MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
def dia(iso):
    f = datetime.date.fromisoformat(iso); n = (f - datetime.date.today()).days
    return 'hoy' if n == 0 else 'mañana' if n == 1 else '%s %d %s' % (DIAS[f.weekday()], f.day, MESES[f.month - 1])
def cant(v):
    try: v = float(str(v).replace(',', '.'))
    except ValueError: v = 0
    return '%g' % v
def dulces(o):
    return [(cant(i.get('cantidad')), i.get('nombre') or '?') for i in o.get('items') or []
            if not i.get('insumo') and not re.match(r'(caja|termopack|jaba|bolsa|envase|empaque)', i.get('nombre') or '', re.I)]
def ficha(o):
    e = o.get('estado')
    return {'e': 'x' if o.get('deleted') or e == 'cancelado' else 'f' if e == 'entregado' else 'v',
            'd': o.get('entrega') or '', 'h': o.get('hora') or '', 'i': [list(x) for x in dulces(o)]}
def aviso(o, antes):
    """devuelve (título, texto, suma al número del icono) o None"""
    if o.get('rapida') or o.get('anterior'): return None
    a = ficha(o); quien = o.get('por') or ''
    if not a['d'] or max(a['d'], (antes or {}).get('d', '')) < datetime.date.today().isoformat(): return None
    cuando = dia(a['d']) + (', ' + a['h'] if a['h'] else ''); lista = ', '.join('%s × %s' % tuple(x) for x in a['i'])
    base = '%s: %s' % (o.get('cliente') or 'Cliente', lista)
    pie = '\n%s %s' % ('Lo recogen' if o.get('tipo') == 'recoge' else 'Entrega', cuando)
    T = lambda con, sin: quien + ' ' + con if quien else sin
    if antes is None: return (T('agregó un pedido', 'Pedido nuevo'), base + pie, 1) if a['e'] == 'v' else None
    if antes['e'] == 'v' and a['e'] == 'x': return T('canceló un pedido', 'Pedido cancelado'), base + pie, 0
    if antes['e'] == 'x' and a['e'] == 'v': return T('reactivó un pedido', 'Pedido reactivado'), base + pie, 1
    if antes['e'] == 'v' and a['e'] == 'v' and any(antes[k] != a[k] for k in 'dhi'):
        n = []
        if antes['d'] != a['d'] or antes['h'] != a['h']: n.append('Ahora es para %s (antes %s)' % (cuando, dia(antes['d']) + (', ' + antes['h'] if antes['h'] else '') if antes['d'] else 'sin fecha'))
        if antes['i'] != a['i']: n.append('Ahora lleva: ' + lista)
        return T('cambió un pedido', 'Pedido cambiado'), (o.get('cliente') or 'Cliente') + '\n' + '\n'.join(n), 0
    return None

def guardar(est):
    with open(F_EST + '.tmp', 'w', encoding='utf-8') as f: json.dump(est, f, ensure_ascii=False)
    os.replace(F_EST + '.tmp', F_EST)

def datos_bot():
    """datos.json que guarda el bot (en su carpeta o, si no se podía escribir ahí, en la carpeta personal)"""
    L = [x for x in (os.path.join(AQUI, 'datos.json'), os.path.join(os.path.expanduser('~'), 'datos.json')) if os.path.isfile(x)]
    return max(L, key=os.path.getmtime) if L else None

def revisar(cfg, est):
    loc = datos_bot()
    if loc:
        mt = os.path.getmtime(loc)
        if mt == est.get('mt'): return
        with open(loc, encoding='utf-8') as f: d = json.load(f)
        d = {'config': d.get('config') or {}, 'pedidos': d.get('pedidos') or []}
        procesar(d, est); est['mt'] = mt; guardar(est); return
    pm = tg(cfg, 'getChat', {'chat_id': cfg[1]}).get('pinned_message') or {}
    if (pm.get('text') or '').startswith('DG2') and pm['message_id'] != est.get('ix'):
        procesar(leer(cfg, pm), est); est['ix'] = pm['message_id']; guardar(est)

def procesar(d, est):
    primera = 'ped' not in est; ped = est.setdefault('ped', {})
    est['mov'] = {k[5:]: v for k, v in d['config'].items() if k.startswith('push_') and v}
    def cola(dat, menos=None):
        for m in est['mov']:
            if m != menos: est.setdefault('cola', []).append([m, dat, time.time()])
    for o in d['pedidos']:
        v = None if primera else aviso(o, ped.get(o['id']))
        if v: log('%s · %s' % (v[0], v[1].replace('\n', ' · '))); cola({'t': v[0], 'b': v[1], 's': v[2], 'g': o['id']}, o.get('pdev'))
        ped[o['id']] = ficha(o)
    pr = d['config'].get('pushPrueba') or {}
    if pr.get('id') != est.get('prueba'):
        est['prueba'] = pr.get('id')
        if pr.get('t', 0) / 1000 > time.time() - 900:
            log('Prueba pedida por ' + (pr.get('n') or '?'))
            cola({'t': 'Los avisos funcionan 🎉', 'b': 'Prueba enviada por %s a las %s' % (pr.get('n') or 'un móvil', time.strftime('%H:%M:%S', time.localtime(pr['t'] / 1000))), 's': 0, 'g': 'prueba'})
    if primera: log('Listo. %d pedidos leídos y %d móviles con avisos.' % (len(ped), len(est['mov'])))

def enviar(est):
    quedan = []; red = None
    for c in est.get('cola', []):
        m = est.get('mov', {}).get(c[0])
        if not m or time.time() - c[2] > HORAS_MAX * 3600: continue
        try:
            if push(m, c[1]): log('  avisado: ' + (m.get('n') or '?'))
        except Exception as e: quedan.append(c); red = e
    if quedan != est.get('cola', []): est['cola'] = quedan; guardar(est)
    if red: raise red

def main():
    try: t = open(F_CFG, encoding='utf-8').read().strip()
    except FileNotFoundError: t = ''
    if datos_bot() and not re.match(r'^dg1:\d+:[\w-]+:-?\d+$', t):
        t = 'dg1:0:local:0'  # con los datos del bot no hace falta el código
    while not re.match(r'^dg1:\d+:[\w-]+:-?\d+$', t):
        t = input('Pega el código de sincronización (empieza por dg1:) y pulsa Enter:\n').strip()
    if t != 'dg1:0:local:0':
        with open(F_CFG, 'w', encoding='utf-8') as f: f.write(t)
        try: os.chmod(F_CFG, 0o600)
        except OSError: pass
    x = t.split(':'); cfg = (x[1] + ':' + x[2], x[3])
    if datos_bot(): log('Leo los pedidos de los datos del bot (%s), sin consultar a Telegram.' % datos_bot())
    try: est = json.load(open(F_EST, encoding='utf-8'))
    except (FileNotFoundError, ValueError): est = {}
    log('Avisos de Dulce Gustito en marcha. Deja esta ventana abierta.')
    fallo = ''
    while True:
        espera = CADA
        for paso in (lambda: revisar(cfg, est), lambda: enviar(est)):
            try: paso(); ok = True
            except Exception as e:
                ok = False; t = str(e) or type(e).__name__; espera = max(espera, getattr(e, 'espera', 0) or 15)
                t = t.replace(cfg[0], '***')
                if t != fallo:
                    if getattr(e, 'espera', 0): log('Telegram pide esperar %s s, luego sigo.' % e.espera)
                    elif isinstance(e, ValueError): log('Los datos del bot se estaban guardando, lo leo otra vez.')
                    else: log('Sin conexión o con error, lo reintento: ' + t)
                    fallo = t
        if ok and espera == CADA and fallo: log('Conexión recuperada.'); fallo = ''
        time.sleep(espera)

if __name__ == '__main__':
    try: main()
    except KeyboardInterrupt: print('\nAvisos detenidos.')
