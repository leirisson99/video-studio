"""Blocos de texto com tamanhos misturados, entrada e saída com borrão de movimento."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FONTE = Path(__file__).resolve().parents[2] / "modelos" / "InterDisplay-ExtraBold.ttf"
W, H = 1080, 1920
TAMANHOS = {"s": 62, "m": 76, "k": 165}
ENTRADA, SAIDA = 0.2, 0.15  # segundos
FOLGA = 40  # margem do sprite para a sombra


def _sprite(texto: str, papel: str, escala: float = 1.0, destaque=("#ffe100", "#ff8a00")) -> np.ndarray:
    """Linha pronta em RGBA premultiplicado (float 0..1)."""
    tam = int(TAMANHOS[papel] * escala)
    while True:
        fonte = ImageFont.truetype(str(FONTE), tam)
        aperto = -0.03 * tam
        xs = [fonte.getlength(texto[:i]) + aperto * i for i in range(len(texto))]
        largura = int(fonte.getlength(texto) + aperto * max(len(texto) - 1, 0)) + 1
        if largura <= W * 0.9 or tam <= 30:
            break
        tam = int(tam * W * 0.9 / largura)
    subida, descida = fonte.getmetrics()
    mascara = Image.new("L", (largura + 2 * FOLGA, subida + descida + 2 * FOLGA), 0)
    d = ImageDraw.Draw(mascara)
    for x, letra in zip(xs, texto):
        d.text((FOLGA + x, FOLGA), letra, font=fonte, fill=255)
    a = np.asarray(mascara, np.float32) / 255
    alt, lar = a.shape
    if papel == "k":
        mistura = np.clip((np.linspace(0, 1, lar)[None, :] + np.linspace(0, 1, alt)[:, None] - 0.5), 0, 1)[..., None]
        de, ate = (np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) for c in destaque)
        cor = de * (1 - mistura) + ate * mistura
    else:
        cor = np.full((alt, lar, 3), 255.0)
    sombra = cv2.GaussianBlur(np.roll(a, 6, axis=0), (0, 0), 9) * 0.5
    alfa = a + sombra * (1 - a)
    rgb = cor.astype(np.float32) / 255 * a[..., None]  # a sombra é preta: só entra no alfa
    return np.dstack([rgb, alfa]).astype(np.float32)


def montar(bloco: dict, escala: float = 1.0, destaque=("#ffe100", "#ff8a00")) -> list[dict]:
    """Posição de cada linha dentro do bloco: escada, com as linhas levemente sobrepostas."""
    linhas = [{**x, "img": _sprite(x["texto"], x["papel"], escala, destaque)} for x in bloco["linhas"]]
    larguras = [x["img"].shape[1] - 2 * FOLGA for x in linhas]
    bw = min(max(larguras) * (1.1 if len(linhas) > 1 else 1), W * 0.92)
    y = 0.0
    for i, (linha, lw) in enumerate(zip(linhas, larguras)):
        if len(linhas) == 1 or linha["papel"] == "k":
            x = -lw / 2
        elif i == 0:
            x = -bw / 2 + 0.06 * bw
        else:
            x = bw / 2 - lw - 0.04 * bw
        linha["x"], linha["y"] = x, y
        y += TAMANHOS[linha["papel"]] * escala * (0.96 if linha["papel"] == "k" else 0.82)  # o que vem depois da palavra-chave precisa de mais folga
    for linha in linhas:
        linha["altura_do_bloco"] = y + TAMANHOS[linhas[-1]["papel"]] * escala * 0.25
    return linhas


def topo_do_bloco(posicao: str, atras: bool, altura: float, cabeca: float | None) -> float:
    if posicao == "topo" and cabeca is not None:
        # atrás da pessoa o cabelo pode cobrir a base do bloco; na frente, o texto para antes da cabeça
        base = cabeca + (altura * 0.18 if atras else -20)
        return max(H * 0.04, base - altura)
    centro = {"baixo": 0.78, "centro": 0.60, "topo": 0.14}[posicao]
    return H * centro - altura / 2


def _borrar(img: np.ndarray, dx: float, dy: float) -> tuple[np.ndarray, int]:
    n = int(min(np.hypot(dx, dy), 160))
    if n < 3:
        return img, 0
    k = np.zeros((n | 1, n | 1), np.float32)
    c = (n | 1) // 2
    ux, uy = dx / np.hypot(dx, dy), dy / np.hypot(dx, dy)
    cv2.line(k, (round(c - ux * c), round(c - uy * c)), (round(c + ux * c), round(c + uy * c)), 1.0, 1)
    k /= k.sum()
    grande = cv2.copyMakeBorder(img, c, c, c, c, cv2.BORDER_CONSTANT)
    return cv2.filter2D(grande, -1, k, borderType=cv2.BORDER_CONSTANT), c


def _deslocamento(linha: dict, fim: int, quadro: float, fps: int, par: bool):
    t = (quadro - linha["quadro"]) / fps
    # as linhas brancas saem um quadro antes da palavra-chave
    s = (quadro - (fim - SAIDA * fps - (0 if linha["papel"] == "k" else 1))) / (SAIDA * fps)
    if s > 0:
        return W * 1.2 * min(s, 1) ** 3 * (1 if par else -1), 0.0
    falta = (1 - min(max(t / ENTRADA, 0), 1)) ** 3
    return (W * 0.8 * falta, 160 * falta) if par else (-W * 0.8 * falta, 0.0)


def desenhar(tela: np.ndarray, linhas: list[dict], topo: float, fim: int, quadro: int, fps: int, par: bool):
    """Desenha na tela (RGB float 0..1) as linhas que já entraram."""
    for linha in linhas:
        if not linha["quadro"] <= quadro < fim:
            continue
        dx, dy = _deslocamento(linha, fim, quadro, fps, par)
        ax, ay = _deslocamento(linha, fim, quadro - 1, fps, par)
        img, borda = _borrar(linha["img"], dx - ax, dy - ay)
        x = int(round(W / 2 + linha["x"] + dx)) - FOLGA - borda
        y = int(round(topo + linha["y"] + dy)) - FOLGA - borda
        h, w = img.shape[:2]
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
        if x1 <= x0 or y1 <= y0:
            continue
        parte = img[y0 - y:y1 - y, x0 - x:x1 - x]
        alvo = tela[y0:y1, x0:x1]
        alvo *= 1 - parte[..., 3:]
        alvo += parte[..., :3]
