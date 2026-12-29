"""
Render da montagem "tipografia mista": blocos de texto com tamanhos misturados, pessoa recortada e fundo.
Parte do vídeo que o episódio já cortou (com o áudio tratado), então o plano usa um clipe só, em segundos desse vídeo.

  render.py --video bruto-cortado.mp4 --plano plano.json --saida out.mp4 --cache pasta [--quadros 1.2,5]
"""
import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np

import texto
from plano import PlanoInvalido, acima_da_cabeca, carregar, sem_cobrir_o_rosto

RAIZ = Path(__file__).resolve().parents[2]
W, H = texto.W, texto.H


def ffmpeg(*args):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *map(str, args)], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"ffmpeg falhou:\n{r.stderr[-800:]}")
    return r.stderr


def sondar(arquivo):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type:format=duration", "-of", "json", str(arquivo)],
                       capture_output=True, text=True, check=True)
    j = json.loads(r.stdout)
    return float(j["format"]["duration"]), any(s["codec_type"] == "audio" for s in j["streams"])


def ler_quadros(clipe, q0, n, fps):
    """Quadros RGB 1080x1920 do trecho. Repete o último se o arquivo acabar antes."""
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-nostdin", "-ss", f"{q0 / fps:.4f}", "-i", str(clipe), "-an",
                          "-vf", f"fps={fps},scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}",
                          "-frames:v", str(n), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    ultimo = None
    for _ in range(n):
        dados = p.stdout.read(W * H * 3)
        if len(dados) == W * H * 3:
            ultimo = np.frombuffer(dados, np.uint8).reshape(H, W, 3)
        if ultimo is None:
            raise SystemExit(f"O trecho começa depois do fim de {clipe.name}.")
        yield ultimo
    p.stdout.close()
    p.wait()


class Recorte:
    """Separa a pessoa do fundo (RobustVideoMatting). Guarda cada quadro pelo tempo do bruto,
    então mudar os cortes não obriga a refazer o que já foi recortado."""

    def __init__(self, cache):
        import onnxruntime as ort
        modelo = RAIZ / "modelos" / "rvm.onnx"
        if not modelo.exists():
            raise SystemExit("Modelo de recorte ausente. Rode: bash editor/instalar.sh")
        self.sessao = ort.InferenceSession(str(modelo), providers=["CPUExecutionProvider"])
        self.cache = cache
        self.reiniciar()

    def reiniciar(self):
        self.estado = [np.zeros((1, 1, 1, 1), np.float32)] * 4

    def alfa(self, quadro, chave):
        arquivo = self.cache / f"{chave}.png"
        if arquivo.exists():
            pequeno = cv2.imread(str(arquivo), cv2.IMREAD_GRAYSCALE)
        else:
            src = cv2.resize(quadro, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
            src = src.astype(np.float32).transpose(2, 0, 1)[None] / 255
            entradas = dict(zip(("r1i", "r2i", "r3i", "r4i"), self.estado), src=src, downsample_ratio=np.array([0.4], np.float32))
            _, pha, *self.estado = self.sessao.run(None, entradas)
            pequeno = (pha[0, 0] * 255).astype(np.uint8)
            cv2.imwrite(str(arquivo), pequeno)
        return cv2.resize(pequeno, (W, H)).astype(np.float32)[..., None] / 255


def enquadrar(img, modo):
    if modo == "aberto":
        return img
    # (zoom, quanto a imagem desce); "espaco" e "espaco-perto" abrem lugar para o texto acima da cabeça
    zoom, desce = {"fechado": (1.25, 0.0), "espaco": (1.0, 0.11), "espaco-perto": (1.07, 0.11)}[modo]
    m = np.float32([[zoom, 0, W / 2 * (1 - zoom)], [0, zoom, H * 0.35 * (1 - zoom) + H * desce]])
    return cv2.warpAffine(img, m, (W, H), flags=cv2.INTER_LINEAR)


def limpar_borda(alfa, contorno):
    """Encolhe o recorte alguns pixels e suaviza: tira o contorno claro que sobra do fundo antigo."""
    a = np.clip((alfa - 0.3) / 0.6, 0, 1).astype(np.float32)
    if contorno >= 1:
        a = cv2.erode(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(contorno), int(contorno))))
    return cv2.GaussianBlur(a, (0, 0), 1.2)


def rosto_grande(rosto):
    return rosto is not None and rosto[1] - rosto[0] > H * 0.3


def fundo_liso(cor):
    rgb = np.array([int(cor[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    dist = np.hypot((x - W * 0.5) / W, (y - H * 0.35) / H)
    return rgb * np.clip(1.08 - dist * 0.45, 0.7, 1.08)[..., None].astype(np.float32)


_DETECTOR = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")


def achar_rosto(img):
    """(topo, queixo) do maior rosto do quadro, ou None."""
    cinza = cv2.cvtColor(cv2.resize(img, (W // 4, H // 4), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
    caixas = _DETECTOR.detectMultiScale(cinza, scaleFactor=1.1, minNeighbors=5, minSize=(60, 60))
    if not len(caixas):
        return None
    _, y, _, h = max(caixas, key=lambda c: c[2] * c[3])
    return y * 4.0, (y + h * 1.05) * 4.0  # a caixa do detector para um pouco antes do queixo


def renderizar(args):
    video, final = Path(args.video), Path(args.saida)
    plano = carregar(json.loads(Path(args.plano).read_text(encoding="utf-8")), 1)
    fps = plano["fps"]
    ajustes = plano["ajustes"]
    pedidos = sorted({min(int(float(t) * fps), plano["total"] - 1) for t in args.quadros.split(",")}) if args.quadros else None

    precisa_recorte = plano["fundo"] != "original" or any(b["atras"] or b["posicao"] == "topo" for b in plano["blocos"])
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)
    recorte = Recorte(cache) if precisa_recorte else None
    fundo = None if plano["fundo"] == "original" else fundo_liso(plano["fundo"])
    sombra_base = 1 - plano["escurecer_base"] * np.clip((np.arange(H, dtype=np.float32) / H - 0.55) / 0.45, 0, 1)[:, None, None]
    blocos = [{**b, "arte": texto.montar(b, ajustes["escala"], ajustes["destaque"]), "topo": None, "par": i % 2 == 0} for i, b in enumerate(plano["blocos"])]

    with tempfile.TemporaryDirectory() as tmp:
        encoder = None
        if pedidos is None:
            parcial = Path(tmp) / "video.mp4"
            encoder = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                                        "-r", str(fps), "-i", "-", "-i", str(video), "-map", "0:v", "-map", "1:a?",
                                        "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
                                        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(parcial)],
                                       stdin=subprocess.PIPE)
        for s in plano["segmentos"]:
            a, b = s["saida"], s["saida"] + s["quadros"]
            do_trecho = None if pedidos is None else [q for q in pedidos if a <= q < b]
            if do_trecho == []:
                continue
            if recorte:
                recorte.reiniciar()
            n = s["quadros"] if do_trecho is None else do_trecho[-1] - a + 1
            enquadramento = s["enquadramento"]
            for i, cru in enumerate(ler_quadros(video, s["q0"], n, fps)):
                q = a + i
                if i == 0:
                    rosto = achar_rosto(cru)
                    if rosto_grande(rosto):
                        # já está perto: em vez de zoom, abre espaço em cima (só dá com o fundo trocado)
                        if fundo is not None:
                            enquadramento = "espaco-perto" if enquadramento == "fechado" else "espaco"
                        else:
                            enquadramento = "aberto"
                alfa = recorte.alfa(cru, f'{fps}_{s["q0"] + i:06d}') if recorte else None
                if do_trecho is not None and q not in do_trecho:
                    continue
                frente = enquadrar(cru, enquadramento).astype(np.float32) / 255
                if alfa is not None:
                    alfa = limpar_borda(enquadrar(alfa, enquadramento).reshape(H, W), ajustes["contorno"])[..., None]
                tela = frente.copy() if fundo is None else frente * alfa + fundo * (1 - alfa)
                tela *= sombra_base
                for bloco in sorted((x for x in blocos if x["inicio"] <= q < x["fim"]), key=lambda x: not x["atras"]):
                    if bloco["topo"] is None:
                        cabeca = None
                        if alfa is not None:
                            linhas = np.flatnonzero((alfa[..., 0] > 0.5).sum(1) > 40)
                            cabeca = float(linhas[0]) if linhas.size else None
                        altura = bloco["arte"][0]["altura_do_bloco"]
                        rosto = achar_rosto((frente * alfa * 255 if alfa is not None else frente * 255).astype(np.uint8))
                        if cabeca is None and rosto:
                            cabeca = rosto[0] - 0.25 * (rosto[1] - rosto[0])
                        lugar = None
                        # rosto grande ou bloco pedido no topo: vai acima da cabeça
                        quer_acima = ajustes["posicao"] == "acima" or (ajustes["posicao"] == "auto" and (rosto_grande(rosto) or bloco["posicao"] == "topo"))
                        if cabeca is not None and quer_acima:
                            # quem pediu texto acima da cabeça não quer o cabelo por cima, nem nos blocos "atrás"
                            lugar = acima_da_cabeca(cabeca, altura, bloco["atras"] and ajustes["posicao"] != "acima", H)
                        if lugar:
                            bloco["topo"], escala = lugar
                            if escala < 1:
                                bloco["arte"] = texto.montar(bloco, escala * ajustes["escala"], ajustes["destaque"])
                        else:
                            bloco["topo"] = texto.topo_do_bloco("baixo" if ajustes["posicao"] == "baixo" else bloco["posicao"], bloco["atras"], altura, cabeca)
                            if not bloco["atras"]:
                                bloco["topo"] = sem_cobrir_o_rosto(bloco["topo"], altura, rosto, H)
                    texto.desenhar(tela, bloco["arte"], bloco["topo"], bloco["fim"], q, fps, bloco["par"])
                    if bloco["atras"]:  # a pessoa volta por cima do texto
                        tela = frente * sombra_base * alfa + tela * (1 - alfa)
                pixels = (np.clip(tela, 0, 1) * 255).astype(np.uint8)
                if encoder:
                    encoder.stdin.write(pixels.tobytes())
                    if q % (fps * 5) == 0:
                        print(f"  tipografia: {q / fps:.0f}s de {plano['total'] / fps:.0f}s", flush=True)
                else:
                    png = final.with_name(f"quadro-{q / fps:06.2f}.png")
                    cv2.imwrite(str(png), pixels[..., ::-1])
                    print(png)
        if encoder:
            encoder.stdin.close()
            if encoder.wait():
                raise SystemExit("O ffmpeg falhou ao gravar o vídeo.")
            shutil.move(parcial, final)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for nome in ("video", "plano", "saida", "cache"):
        ap.add_argument(f"--{nome}", required=True)
    ap.add_argument("--quadros", help="só gera imagens nesses instantes (segundos), ex.: 1.2,5")
    try:
        renderizar(ap.parse_args())
    except PlanoInvalido as e:
        raise SystemExit(f"plano de tipografia: {e}")


if __name__ == "__main__":
    main()
