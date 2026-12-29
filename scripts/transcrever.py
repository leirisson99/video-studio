#!/usr/bin/env python3
"""Transcreve um vídeo/áudio com timestamps por palavra (faster-whisper). Saída: JSON em stdout."""
import argparse
import json
import sys

from faster_whisper import WhisperModel

ap = argparse.ArgumentParser()
ap.add_argument("arquivo")
ap.add_argument("--modelo", default="medium")
ap.add_argument("--idioma", default="pt")
ap.add_argument("--dispositivo", default="auto")
ap.add_argument("--prompt", default=None, help="vocabulário/contexto para guiar o reconhecimento")
a = ap.parse_args()

tipo = "int8" if a.dispositivo == "cpu" else "default"
try:
    # cache local primeiro: evita travar em verificação de rede
    modelo = WhisperModel(a.modelo, device=a.dispositivo, compute_type=tipo, local_files_only=True)
except Exception:
    print(f"  baixando o modelo {a.modelo}…", file=sys.stderr, flush=True)
    modelo = WhisperModel(a.modelo, device=a.dispositivo, compute_type=tipo)
segs, info = modelo.transcribe(
    a.arquivo,
    language=a.idioma,
    word_timestamps=True,
    vad_filter=False,  # não cortar silêncio aqui: os tempos precisam bater com o bruto
    condition_on_previous_text=False,
    initial_prompt=a.prompt,
)

palavras = []
segmentos = []
for s in segs:
    segmentos.append({"inicio": round(s.start, 3), "fim": round(s.end, 3), "texto": s.text.strip()})
    for w in s.words or []:
        palavras.append(
            {"palavra": w.word.strip(), "inicio": round(w.start, 3), "fim": round(w.end, 3), "prob": round(w.probability, 3)}
        )
    print(f"  {s.end:7.1f}s / {info.duration:.1f}s", file=sys.stderr, flush=True)

json.dump(
    {"idioma": info.language, "duracao": round(info.duration, 3), "modelo": a.modelo, "palavras": palavras, "segmentos": segmentos},
    sys.stdout,
    ensure_ascii=False,
)
