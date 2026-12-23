"""Propuestas de sonido modernas para Eclipse Soldiers.

Uso: python sonidos_modernos.py CARPETA_DE_SALIDA
Requiere numpy y scipy. Crea tres estilos, cada uno en su carpeta:
  a  Energia:    limpio y futurista
  b  Tactico:    seco y mecanico, como equipo militar
  c  Cinematico: grave y pesado, con cola de eco
"""
import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
rng = np.random.default_rng(11)


# ---------- piezas basicas
def T(dur):
    return np.arange(int(SR * dur)) / SR


def exp(t, caida, ataque=0.001):
    """Envolvente: sube en `ataque` segundos y cae con rapidez `caida`."""
    return np.clip(t / ataque, 0, 1) * np.exp(-np.maximum(0, t - ataque) * caida)


def campana(t, centro, ancho):
    return np.exp(-(((t - centro) / ancho) ** 2))


def desliza(t, f0, f1, caida):
    """Frecuencia que va de f0 a f1 Hz."""
    return f1 + (f0 - f1) * np.exp(-t * caida)


def tono(f, t, indice=0.0, razon=1.0):
    """Seno con modulacion FM. `f` puede cambiar en el tiempo."""
    fase = 2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / SR
    return np.sin(fase + indice * np.sin(fase * razon))


def ruido(t):
    return rng.normal(0, 0.35, len(t))


def filtro(x, tipo, fc, orden=2):
    return sosfilt(butter(orden, fc, tipo, fs=SR, output="sos"), x)


def ruido_movil(t, f, q=2.0):
    """Ruido por un filtro pasabanda cuya frecuencia `f` cambia en el tiempo."""
    f = np.broadcast_to(f, t.shape)
    g = np.tan(np.pi * np.minimum(f, SR * 0.45) / SR)
    k = 1 / q
    x = ruido(t)
    y = np.empty_like(x)
    b1 = b2 = 0.0
    for i in range(len(x)):
        a = 1 / (1 + g[i] * (g[i] + k))
        v1 = a * (b1 + g[i] * (x[i] - b2))
        v2 = b2 + g[i] * v1
        b1, b2 = 2 * v1 - b1, 2 * v2 - b2
        y[i] = v1 * k
    return y * 2


def resonar(t, parciales, caida, inicio=0.0):
    """Cuerpo metalico o de cristal: varios senos que se apagan, los agudos antes."""
    u = np.maximum(0, t - inicio)
    base = parciales[0]
    x = sum(
        np.sin(2 * np.pi * f * u + i) * np.exp(-u * caida * (f / base) ** 0.7) / (1 + 0.55 * i)
        for i, f in enumerate(parciales)
    )
    return x * (t >= inicio) * np.clip(u / 0.0006, 0, 1)


def chasquido(t, inicio, fc, caida=260):
    """Clic mecanico corto."""
    u = t - inicio
    return filtro(ruido(t) * (u >= 0) * np.exp(-np.maximum(0, u) * caida), "band", [fc * 0.6, min(fc * 1.7, 19000)]) * 2.2


def satura(x, fuerza):
    return np.tanh(x * fuerza) / np.tanh(fuerza)


def espacio(x, dur, mezcla, brillo=4000, retardo=0.008):
    """Eco de un lugar abierto: agrega una cola que se apaga en `dur` segundos."""
    n = len(x) // 4
    x = x * np.concatenate([np.ones(len(x) - n), np.cos(np.linspace(0, np.pi / 2, n)) ** 2])  # termina sin chasquido
    t = T(dur)
    ir = filtro(rng.normal(0, 1, len(t)) * np.exp(-t * 6.5 / dur), "low", brillo)
    ir = filtro(np.concatenate([np.zeros(int(SR * retardo)), ir]), "high", 140)
    ir /= np.sqrt((ir**2).sum())
    seco = np.concatenate([x, np.zeros(len(ir) - 1)])
    return seco + mezcla * fftconvolve(x, ir)


# ---------- a: Energia
def a_disparo_blanco():
    t = T(0.3)
    x = 0.8 * tono(desliza(t, 1750, 430, 26), t, 2.0 * np.exp(-t * 22), 1.41) * exp(t, 19)
    x += 0.7 * tono(desliza(t, 260, 85, 30), t) * exp(t, 22)
    x += 0.7 * ruido_movil(t, desliza(t, 7500, 1500, 24), 1.4) * exp(t, 24)
    x += 0.4 * filtro(ruido(t), "high", 4500) * exp(t, 170)
    return espacio(satura(x, 1.3), 0.35, 0.22, 7000)


def a_disparo_negro():
    t = T(0.36)
    x = 0.8 * tono(desliza(t, 560, 105, 20), t, 3.2 * np.exp(-t * 15), 0.5) * exp(t, 15)
    x += 0.9 * tono(desliza(t, 150, 48, 22), t) * exp(t, 14)
    x += 0.7 * ruido_movil(t, desliza(t, 2600, 260, 18), 1.3) * exp(t, 17)
    return espacio(satura(filtro(x, "low", 5200), 1.9), 0.4, 0.2, 2200)


def a_absorcion_blanca():
    t = T(0.42)
    x = 0.55 * resonar(t, [1240, 1868, 2510, 3395, 4710], 9) * np.clip(t / 0.006, 0, 1)
    x += 0.9 * ruido_movil(t, 900 + 5200 * np.clip(t / 0.16, 0, 1), 3) * campana(t, 0.07, 0.055)
    x += 0.35 * tono(desliza(t, 420, 830, 14), t) * exp(t, 11, 0.02)
    return espacio(x, 0.55, 0.4, 8500)


def a_absorcion_negra():
    t = T(0.46)
    f = desliza(t, 235, 74, 8)
    x = 0.9 * tono(f, t, 1.6 * np.exp(-t * 6), 1.5) * exp(t, 8, 0.012) * (0.8 + 0.2 * tono(23, t))
    x += 0.9 * ruido_movil(t, desliza(t, 1900, 190, 11), 2.5) * campana(t, 0.06, 0.07)
    x += 0.7 * tono(desliza(t, 110, 42, 18), t) * exp(t, 13)
    return espacio(filtro(x, "low", 2600), 0.5, 0.3, 1500)


def a_dano():
    t = T(0.32)
    x = 1.0 * tono(desliza(t, 190, 58, 28), t) * exp(t, 17)
    x += 1.0 * filtro(ruido(t), "band", [500, 2600]) * exp(t, 34)
    electrico = tono(330, t, 4, 2.7) * (ruido_movil(t, 60, 0.8) > -0.05)
    x += 0.35 * filtro(electrico, "band", [700, 5000]) * exp(t, 16)
    return espacio(satura(x, 2.0), 0.25, 0.15, 3000)


def a_rebote():
    t = T(0.24)
    x = 0.55 * tono(desliza(t, 2900, 1250, 13), t, 0.7, 1.5) * exp(t, 21)
    x += 0.4 * resonar(t, [2150, 3420, 5230], 34)
    x += 0.7 * filtro(ruido(t), "high", 3000) * exp(t, 150)
    return espacio(x, 0.35, 0.28, 6500)


def a_golpe():
    t = T(0.34)
    x = 1.3 * tono(desliza(t, 165, 44, 26), t) * exp(t, 13)
    x += 1.1 * filtro(ruido(t), "low", 1100) * exp(t, 36)
    x += 0.55 * chasquido(t, 0, 2600, 190)
    x += 0.3 * tono(desliza(t, 900, 180, 22), t, 1.5, 1.41) * exp(t, 26)
    return espacio(satura(x, 2.2), 0.3, 0.18, 2500)


def a_muerte():
    t = T(1.25)
    u = np.maximum(0, t - 0.11)
    x = 0.8 * ruido_movil(t, 400 + 5200 * np.clip(t / 0.11, 0, 1) ** 2, 2.5) * np.clip(t / 0.11, 0, 1) ** 2 * (t < 0.11)
    boom = 1.5 * tono(desliza(u, 120, 30, 9), t) * np.exp(-u * 4)
    boom += 1.6 * ruido_movil(t, desliza(u, 4200, 130, 6), 0.8) * np.exp(-u * 4.6)
    boom += 0.5 * tono(desliza(u, 1500, 90, 9), t, 2.5 * np.exp(-u * 6), 1.41) * np.exp(-u * 8)
    return espacio(x + satura(boom, 2.0) * (t >= 0.11), 1.1, 0.35, 3200)


def a_cambio_municion():
    t = T(0.36)
    sube = np.clip((t - 0.03) / 0.17, 0, 1)
    x = 0.7 * chasquido(t, 0, 3200)
    x += 0.35 * tono(320 + 760 * sube**1.6, t, 1.4, 2.0) * campana(t, 0.13, 0.065)
    x += 0.4 * ruido_movil(t, 900 + 3000 * sube, 4) * campana(t, 0.13, 0.06)
    x += 0.9 * chasquido(t, 0.215, 2300, 200) + 0.4 * resonar(t, [1180, 1770, 2960], 22, 0.215)
    return espacio(x, 0.3, 0.22, 6000)


def a_giro_escudo():
    t = T(0.5)
    arco = campana(t, 0.15, 0.1)
    x = 1.3 * ruido_movil(t, 380 + 2700 * campana(t, 0.16, 0.09), 1.8) * arco
    x += 0.4 * tono(desliza(t, 720, 240, 9), t, 0.8, 1.5) * arco
    x += 0.4 * tono(180 + 560 * np.clip(t / 0.28, 0, 1) ** 2, t, 0.8, 1.5) * arco
    x += 0.8 * tono(desliza(np.maximum(0, t - 0.28), 150, 62, 25), t) * (t > 0.28) * np.exp(-np.maximum(0, t - 0.28) * 18)
    x += 0.3 * resonar(t, [930, 1395, 2330], 14, 0.28)
    return espacio(x, 0.45, 0.3, 6000)


# ---------- b: Tactico
ACERO = np.array([1.0, 1.59, 2.14, 2.92, 3.83, 5.1])


def b_disparo_blanco():
    t = T(0.26)
    x = 1.2 * filtro(ruido(t), "high", 1800) * exp(t, 60, 0.0004)
    x += 1.2 * filtro(ruido(t), "band", [450, 2400]) * exp(t, 34)
    x += 0.9 * tono(desliza(t, 230, 80, 45), t) * exp(t, 27)
    x += 0.32 * tono(desliza(t, 2600, 700, 40), t, 1, 1.5) * exp(t, 34)
    x += 0.22 * resonar(t, 2350 * ACERO[:3], 45, 0.035)
    return espacio(satura(x, 2.2), 0.28, 0.2, 5000, 0.016)


def b_disparo_negro():
    t = T(0.34)
    x = 1.5 * filtro(ruido(t), "band", [160, 1300]) * exp(t, 26, 0.0006)
    x += 0.5 * filtro(ruido(t), "high", 2200) * exp(t, 110)
    x += 1.3 * tono(desliza(t, 170, 46, 32), t) * exp(t, 17)
    x += 0.25 * tono(desliza(t, 800, 150, 28), t, 2, 0.5) * exp(t, 24)
    x += 0.25 * resonar(t, 980 * ACERO[:3], 38, 0.05)
    return espacio(satura(x, 2.8), 0.36, 0.2, 2400, 0.018)


def b_absorcion_blanca():
    t = T(0.32)
    x = 0.8 * resonar(t, 1460 * ACERO, 17) + 0.7 * chasquido(t, 0, 4200, 150)
    x += 0.35 * filtro(ruido(t), "band", [2500, 9000]) * exp(t, 28)
    x += 0.3 * tono(desliza(t, 210, 120, 30), t) * exp(t, 30)
    return espacio(satura(x, 1.2), 0.25, 0.16, 7000)


def b_absorcion_negra():
    t = T(0.38)
    x = 0.9 * resonar(t, 268 * ACERO, 13) + 0.9 * filtro(ruido(t), "low", 900) * exp(t, 38)
    x += 0.8 * tono(desliza(t, 130, 58, 25), t) * exp(t, 18)
    x += 0.4 * chasquido(t, 0, 1500, 130)
    return espacio(satura(x, 1.6), 0.28, 0.16, 2200)


def b_dano():
    t = T(0.24)
    x = 1.3 * filtro(ruido(t), "band", [220, 1500]) * exp(t, 42)
    x += 1.2 * tono(desliza(t, 150, 62, 34), t) * exp(t, 24)
    x += 0.5 * chasquido(t, 0.004, 3600, 210) + 0.4 * chasquido(t, 0.028, 2000, 160)
    return espacio(satura(x, 2.5), 0.16, 0.1, 2500)


def b_rebote():
    t = T(0.3)
    x = 0.8 * chasquido(t, 0, 5000, 260) + 0.45 * resonar(t, 2050 * ACERO[:4], 40)
    x += 0.38 * tono(desliza(t, 3300, 1650, 6) * (1 + 0.012 * tono(38, t)), t) * exp(t, 15, 0.008)
    return espacio(x, 0.3, 0.2, 6000, 0.02)


def b_golpe():
    t = T(0.28)
    x = 1.5 * filtro(ruido(t), "low", 700) * exp(t, 34) + 1.3 * tono(desliza(t, 135, 50, 30), t) * exp(t, 20)
    x += 0.45 * resonar(t, 610 * ACERO, 36) + 0.7 * chasquido(t, 0, 1900, 170)
    return espacio(satura(x, 2.6), 0.18, 0.12, 2500)


def b_muerte():
    t = T(1.1)
    x = 1.7 * ruido_movil(t, desliza(t, 5200, 170, 9), 0.7) * exp(t, 5.2, 0.0008)
    x += 1.5 * tono(desliza(t, 105, 32, 12), t) * exp(t, 5)
    x += 0.8 * filtro(ruido(t), "high", 2000) * exp(t, 55)
    x = satura(x, 2.8)
    for inicio in (0.26, 0.37, 0.45, 0.58, 0.69):  # restos que caen
        x += 0.1 * resonar(t, rng.uniform(700, 2200) * ACERO[:4], 40, inicio)
        x += 0.13 * chasquido(t, inicio, 2600, 120)
    return espacio(x, 0.8, 0.28, 2600, 0.03)


def b_cambio_municion():
    t = T(0.38)
    x = 0.8 * chasquido(t, 0, 3400, 240) + 0.3 * resonar(t, 1750 * ACERO[:4], 60)
    x += 0.45 * filtro(ruido(t), "band", [1200, 5200]) * campana(t, 0.1, 0.035)
    x += 1.1 * chasquido(t, 0.18, 2100, 150) + 0.45 * resonar(t, 880 * ACERO[:5], 42, 0.18)
    x += 0.8 * chasquido(t, 0.245, 3000, 200) + 0.35 * resonar(t, 1320 * ACERO[:4], 50, 0.245)
    x += 0.6 * tono(desliza(np.maximum(0, t - 0.18), 180, 90, 40), t) * (t > 0.18) * np.exp(-np.maximum(0, t - 0.18) * 45)
    return espacio(satura(x, 1.4), 0.2, 0.12, 5000)


def b_giro_escudo():
    t = T(0.44)
    x = 0.8 * ruido_movil(t, 300 + 1300 * campana(t, 0.14, 0.09), 1.5) * campana(t, 0.14, 0.1)
    x += 0.35 * tono(95 + 150 * campana(t, 0.15, 0.1), t, 3, 3) * campana(t, 0.15, 0.09)
    for i, inicio in enumerate((0.02, 0.07, 0.112, 0.15, 0.19, 0.235)):  # trinquete
        x += 0.4 * chasquido(t, inicio, 2400 + 200 * i, 300)
    x += 1.0 * chasquido(t, 0.285, 1500, 130) + 0.5 * resonar(t, 430 * ACERO, 30, 0.285)
    x += 0.9 * tono(desliza(np.maximum(0, t - 0.285), 140, 60, 30), t) * (t > 0.285) * np.exp(-np.maximum(0, t - 0.285) * 28)
    return espacio(satura(x, 1.4), 0.22, 0.14, 4000)


# ---------- c: Cinematico
def c_disparo_blanco():
    t = T(0.34)
    x = 1.0 * tono(desliza(t, 310, 72, 24), t) * exp(t, 15)
    x += 0.6 * tono(desliza(t, 980, 290, 17), t, 1.5 * np.exp(-t * 14), 2.01) * exp(t, 17, 0.002)
    x += 0.9 * ruido_movil(t, desliza(t, 5200, 700, 20), 1.0) * exp(t, 20)
    return espacio(satura(x, 1.7), 0.7, 0.34, 5200, 0.022)


def c_disparo_negro():
    t = T(0.42)
    x = 1.4 * tono(desliza(t, 145, 36, 18), t) * exp(t, 11)
    x += 0.6 * tono(desliza(t, 290, 62, 14), t, 3.5 * np.exp(-t * 10), 0.5) * exp(t, 12, 0.002)
    x += 0.9 * ruido_movil(t, desliza(t, 1500, 160, 15), 0.9) * exp(t, 15)
    return espacio(satura(x, 2.4), 0.75, 0.32, 1500, 0.024)


def c_absorcion_blanca():
    t = T(0.5)
    x = 0.8 * tono(desliza(t, 170, 92, 16), t) * exp(t, 13)
    x += 0.35 * (tono(587, t) + 0.8 * tono(880 * 1.003, t) + 0.5 * tono(1174, t) + 0.3 * tono(1762, t)) * exp(t, 8, 0.015)
    x += 0.8 * ruido_movil(t, 600 + 3300 * campana(t, 0.09, 0.07), 1.5) * campana(t, 0.08, 0.06)
    return espacio(x, 0.9, 0.5, 5200, 0.015)


def c_absorcion_negra():
    t = T(0.55)
    x = 1.2 * tono(desliza(t, 98, 41, 12), t) * exp(t, 8, 0.006)
    x += 0.4 * (tono(147, t, 1.2, 1.0) + 0.7 * tono(156, t, 1.2, 1.0)) * exp(t, 7, 0.02)
    x += 0.8 * ruido_movil(t, desliza(t, 900, 140, 9), 1.5) * campana(t, 0.07, 0.08)
    return espacio(satura(x, 1.4), 0.9, 0.4, 1200, 0.015)


def c_dano():
    t = T(0.36)
    x = 1.5 * tono(desliza(t, 120, 44, 24), t) * exp(t, 13)
    x += 1.1 * filtro(ruido(t), "band", [160, 1000]) * exp(t, 28)
    x += 0.35 * chasquido(t, 0, 2200, 120)
    return espacio(satura(x, 2.2), 0.45, 0.22, 1800)


def c_rebote():
    t = T(0.28)
    x = 0.6 * resonar(t, [1130, 1795, 2710, 4020], 24) + 0.7 * filtro(ruido(t), "band", [900, 5000]) * exp(t, 80)
    x += 0.35 * tono(desliza(t, 1900, 720, 11), t) * exp(t, 16)
    return espacio(x, 0.65, 0.42, 4200, 0.025)


def c_golpe():
    t = T(0.45)
    x = 1.7 * tono(desliza(t, 118, 34, 20), t) * exp(t, 9)
    x += 1.3 * filtro(ruido(t), "low", 600) * exp(t, 24) + 0.5 * chasquido(t, 0, 1500, 120)
    return espacio(satura(x, 2.8), 0.6, 0.25, 1600)


def c_muerte():
    t = T(1.7)
    x = 1.8 * tono(desliza(t, 88, 25, 6), t) * exp(t, 2.9, 0.003)
    x += 1.8 * ruido_movil(t, desliza(t, 2600, 95, 5), 0.7) * exp(t, 3.4, 0.002)
    x += 0.5 * filtro(ruido(t), "high", 1500) * exp(t, 35)
    x += 0.5 * tono(desliza(t, 210, 48, 3), t, 3 * np.exp(-t * 3), 0.5) * exp(t, 4)
    return espacio(satura(x, 2.6), 1.6, 0.4, 1700, 0.035)


def c_cambio_municion():
    t = T(0.42)
    x = 0.8 * chasquido(t, 0, 1700, 150) + 0.6 * tono(desliza(t, 130, 70, 30), t) * exp(t, 30)
    x += 0.5 * ruido_movil(t, 400 + 1500 * np.clip(t / 0.2, 0, 1), 2) * campana(t, 0.13, 0.06)
    u = np.maximum(0, t - 0.21)
    x += (t > 0.21) * (1.1 * tono(desliza(u, 150, 55, 24), t) * np.exp(-u * 17))
    x += 0.8 * chasquido(t, 0.21, 1300, 110) + 0.35 * resonar(t, [587, 880, 1320], 15, 0.21)
    return espacio(satura(x, 1.5), 0.55, 0.28, 3200)


def c_giro_escudo():
    t = T(0.6)
    x = 1.7 * ruido_movil(t, 150 + 1200 * campana(t, 0.17, 0.09), 1.1) * campana(t, 0.17, 0.11)
    x += 0.7 * tono(62 + 75 * campana(t, 0.17, 0.12), t, 1.5, 2) * campana(t, 0.17, 0.13)
    u = np.maximum(0, t - 0.29)
    x += (t > 0.29) * (1.2 * tono(desliza(u, 115, 42, 20), t) * np.exp(-u * 12))
    x += 0.25 * resonar(t, [440, 660, 990], 9, 0.29)
    return espacio(satura(x, 1.6), 0.7, 0.32, 3000)


# Que tan fuerte debe quedar cada efecto, igual en los tres estilos para poder compararlos.
NIVEL = {
    "disparo-blanco": 0.12, "disparo-negro": 0.12, "absorcion-blanca": 0.12, "absorcion-negra": 0.12,
    "dano": 0.14, "rebote": 0.08, "golpe": 0.15, "muerte": 0.19, "cambio-municion": 0.11, "giro-escudo": 0.13,
}


def sonoridad(x):
    """Tramo de 80 ms mas fuerte, con los graves atenuados como los oye el oido."""
    y = filtro(x, "high", 240) ** 2
    n = int(SR * 0.08)
    return np.sqrt(np.convolve(y, np.ones(n) / n).max())


def main():
    salida = Path(sys.argv[1])
    for estilo in "abc":
        (salida / estilo).mkdir(parents=True, exist_ok=True)
        for nombre, nivel in NIVEL.items():
            x = filtro(globals()[f"{estilo}_{nombre.replace('-', '_')}"](), "high", 28)
            x = x - 0.5 * filtro(x, "low", 95, 1)  # menos subgrave, para que tambien funcione en bocinas chicas
            x *= nivel / sonoridad(x)
            x = np.where(np.abs(x) > 0.7, np.sign(x) * (0.7 + 0.27 * np.tanh((np.abs(x) - 0.7) / 0.27)), x)
            vivo = np.nonzero(np.abs(x) > 0.0012)[0][-1] + 1
            x = x[:vivo]
            fin = int(SR * 0.03)
            x[-fin:] *= np.linspace(1, 0, fin)
            with wave.open(str(salida / estilo / f"{nombre}.wav"), "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(SR)
                w.writeframes((x * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    main()
