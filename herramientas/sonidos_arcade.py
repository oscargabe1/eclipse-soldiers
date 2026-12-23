"""Genera los efectos de sonido de Eclipse Soldiers (estilo arcade).

Uso: python sonidos.py CARPETA_DE_SALIDA
Requiere numpy. Cada funcion devuelve una onda entre -1 y 1; cambia sus numeros para ajustar el sonido.
"""
import sys
import wave
from pathlib import Path

import numpy as np

SR = 22050
rng = np.random.default_rng(7)


def tiempo(dur):
    return np.arange(int(SR * dur)) / SR


def barrido(t, f0, f1, caida):
    """Fase de un tono que va de f0 a f1 Hz con caida exponencial."""
    f = f1 + (f0 - f1) * np.exp(-t * caida)
    return np.cumsum(f) / SR


def cuadrada(fase, ancho=0.5):
    return np.where(fase % 1 < ancho, 1.0, -1.0) - (2 * ancho - 1)  # sin componente continua


def triangular(fase):
    return 4 * np.abs(fase % 1 - 0.5) - 1


def seno(fase):
    return np.sin(2 * np.pi * fase)


def env(t, ataque, caida):
    return np.minimum(1, t / ataque) * np.exp(-t * caida)


def ruido(t, tasa):
    """Ruido de consola vieja: un valor al azar que se sostiene. tasa puede variar en el tiempo."""
    paso = np.cumsum(np.broadcast_to(tasa, t.shape)) / SR
    valores = rng.uniform(-1, 1, int(paso[-1]) + 2)
    return valores[paso.astype(int)]


def pasabajas(x, fc):
    a = 1 - np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    s = 0.0
    for i, v in enumerate(x):
        s += a * (v - s)
        y[i] = s
    return y


def disparo_blanco():
    t = tiempo(0.2)
    x = 0.6 * cuadrada(barrido(t, 2300, 420, 17), 0.25) + 0.4 * seno(barrido(t, 3400, 700, 20))
    return pasabajas(x, 6500) * env(t, 0.002, 16)


def disparo_negro():
    t = tiempo(0.26)
    x = 0.7 * cuadrada(barrido(t, 820, 95, 14), 0.4) + 0.45 * triangular(barrido(t, 410, 48, 12))
    x += 0.25 * ruido(t, 5000) * np.exp(-t * 60)
    return pasabajas(x, 3200) * env(t, 0.002, 12)


def absorcion_blanca():
    t = tiempo(0.34)
    notas = np.array([880, 1318, 1760, 2637])
    f = notas[np.minimum((t / 0.035).astype(int), 3)]
    x = seno(np.cumsum(f) / SR) + 0.35 * seno(np.cumsum(f * 2.01) / SR)
    return x * env(t, 0.004, 11) * (1 + 0.25 * seno(t * 28))


def absorcion_negra():
    t = tiempo(0.36)
    f = 90 + 210 * (1 - np.exp(-t * 9))
    x = triangular(np.cumsum(f) / SR) + 0.45 * cuadrada(np.cumsum(f * 0.5) / SR, 0.3)
    return pasabajas(x * (0.65 + 0.35 * seno(t * 34)), 1500) * env(t, 0.012, 9)


def dano():
    t = tiempo(0.24)
    pasos = np.floor(t / 0.03) * 0.03
    x = 0.7 * cuadrada(np.cumsum(520 * np.exp(-pasos * 7)) / SR, 0.5) + 0.55 * ruido(t, 7000 * np.exp(-t * 9) + 500)
    return pasabajas(x, 4500) * env(t, 0.001, 13)


def rebote():
    t = tiempo(0.13)
    x = seno(barrido(t, 1500, 2500, 30)) + 0.5 * seno(barrido(t, 3730, 4100, 30)) + 0.4 * ruido(t, 9000) * np.exp(-t * 150)
    return x * env(t, 0.001, 34)


def golpe():
    t = tiempo(0.3)
    x = 1.1 * seno(barrido(t, 210, 46, 20)) + 0.9 * ruido(t, 3800 * np.exp(-t * 14) + 250) * np.exp(-t * 22)
    x += 0.3 * cuadrada(barrido(t, 330, 70, 30)) * np.exp(-t * 35)
    return np.tanh(1.7 * pasabajas(x, 3000)) * env(t, 0.001, 9)


def muerte():
    t = tiempo(1.05)
    x = 1.2 * ruido(t, 8500 * np.exp(-t * 4.5) + 260) + 0.9 * seno(barrido(t, 170, 30, 6))
    x += 0.5 * cuadrada(barrido(t, 700, 40, 8), 0.4) * np.exp(-t * 7)
    return np.tanh(1.6 * pasabajas(x, 3800)) * env(t, 0.002, 4.2)


def cambio_municion():
    t = tiempo(0.18)
    x = cuadrada(np.cumsum(np.where(t < 0.07, 440.0, 880.0)) / SR, 0.25)
    return pasabajas(x, 5000) * env(t % 0.07, 0.002, 26)


def giro_escudo():
    t = tiempo(0.3)
    f = 260 + 900 * np.sin(np.pi * np.minimum(1, t / 0.28))
    x = triangular(np.cumsum(f) / SR) + 0.3 * cuadrada(np.cumsum(f * 1.5) / SR, 0.3)
    return pasabajas(x, 4000) * env(t, 0.02, 7)


SONIDOS = {
    "disparo-blanco": (disparo_blanco, 0.55),
    "disparo-negro": (disparo_negro, 0.65),
    "absorcion-blanca": (absorcion_blanca, 0.6),
    "absorcion-negra": (absorcion_negra, 0.75),
    "dano": (dano, 0.75),
    "rebote": (rebote, 0.4),
    "golpe": (golpe, 0.9),
    "muerte": (muerte, 0.95),
    "cambio-municion": (cambio_municion, 0.45),
    "giro-escudo": (giro_escudo, 0.5),
}


def main():
    salida = Path(sys.argv[1])
    salida.mkdir(parents=True, exist_ok=True)
    for nombre, (crear, pico) in SONIDOS.items():
        x = crear()
        fin = min(len(x), int(SR * 0.015))
        x[-fin:] *= np.linspace(1, 0, fin)
        x = x / np.abs(x).max() * pico
        with wave.open(str(salida / f"{nombre}.wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((x * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    main()
