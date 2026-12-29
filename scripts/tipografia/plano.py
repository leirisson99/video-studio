"""Leitura do plano.json e conta dos tempos. Só Python puro, para poder testar sem ffmpeg."""

ENQUADRAMENTOS = ("aberto", "fechado", "espaco")
POSICOES = ("baixo", "centro", "topo")
PAPEIS = ("s", "m", "k")


class PlanoInvalido(ValueError):
    pass


def _exigir(ok, mensagem):
    if not ok:
        raise PlanoInvalido(mensagem)


def carregar(dados: dict, total_de_clipes: int) -> dict:
    """Valida o plano, encaixa os tempos na grade de quadros e leva cada bloco para a linha do tempo final."""
    fps = int(dados.get("fps", 30))
    _exigir(1 <= fps <= 60, "fps deve ficar entre 1 e 60.")
    fundo = dados.get("fundo", "original")
    _exigir(fundo == "original" or (isinstance(fundo, str) and len(fundo) == 7 and fundo[0] == "#"
                                    and all(c in "0123456789abcdefABCDEF" for c in fundo[1:])),
            'fundo deve ser "original" ou uma cor como "#b5592b".')

    segmentos, quadro = [], 0
    _exigir(dados.get("segmentos"), "O plano não tem segmentos.")
    for i, s in enumerate(dados["segmentos"], 1):
        clipe, ini, fim = s.get("clipe"), s.get("inicio"), s.get("fim")
        _exigir(isinstance(clipe, int) and 1 <= clipe <= total_de_clipes, f"Segmento {i}: clipe {clipe} não existe.")
        _exigir(isinstance(ini, (int, float)) and isinstance(fim, (int, float)) and 0 <= ini < fim,
                f"Segmento {i}: inicio e fim inválidos.")
        enq = s.get("enquadramento", "aberto")
        _exigir(enq in ENQUADRAMENTOS, f"Segmento {i}: enquadramento deve ser um de {ENQUADRAMENTOS}.")
        _exigir(enq != "espaco" or fundo != "original", f'Segmento {i}: "espaco" precisa de um fundo trocado.')
        q0, q1 = round(ini * fps), round(fim * fps)
        _exigir(q1 > q0, f"Segmento {i}: curto demais.")
        segmentos.append({"clipe": clipe, "q0": q0, "quadros": q1 - q0, "enquadramento": enq, "saida": quadro})
        quadro += q1 - q0
    total = quadro

    def na_saida(clipe, t, onde):
        q = round(t * fps)
        for s in segmentos:
            if s["clipe"] == clipe and s["q0"] <= q < s["q0"] + s["quadros"]:
                return s["saida"] + q - s["q0"]
        raise PlanoInvalido(f"{onde}: o tempo {t}s do clipe {clipe} foi cortado ou não está em nenhum segmento.")

    blocos = []
    for i, b in enumerate(dados.get("blocos", []), 1):
        posicao = b.get("posicao", "baixo")
        _exigir(posicao in POSICOES, f"Bloco {i}: posicao deve ser um de {POSICOES}.")
        _exigir(b.get("linhas"), f"Bloco {i}: sem linhas.")
        linhas = []
        for linha in b["linhas"]:
            _exigir(linha.get("papel") in PAPEIS, f"Bloco {i}: papel deve ser um de {PAPEIS}.")
            _exigir(str(linha.get("texto", "")).strip(), f"Bloco {i}: linha sem texto.")
            _exigir(isinstance(linha.get("t"), (int, float)), f"Bloco {i}: linha sem o tempo t.")
            linhas.append({"texto": linha["texto"].strip(), "papel": linha["papel"],
                           "quadro": na_saida(b.get("clipe"), linha["t"], f"Bloco {i}")})
        blocos.append({"linhas": linhas, "posicao": posicao, "atras": bool(b.get("atras", False)),
                       "inicio": min(x["quadro"] for x in linhas), "duracao": b.get("duracao")})

    blocos.sort(key=lambda b: b["inicio"])
    for i, b in enumerate(blocos):
        proximo = blocos[i + 1]["inicio"] if i + 1 < len(blocos) else total
        ultimo = max(x["quadro"] for x in b["linhas"])
        fim = b["inicio"] + round(b["duracao"] * fps) if b["duracao"] else ultimo + round(1.2 * fps)
        b["fim"] = min(fim, proximo, total)

    return {"fps": fps, "fundo": fundo, "escurecer_base": float(dados.get("escurecer_base", 0)),
            "segmentos": segmentos, "blocos": blocos, "total": total,
            "ajustes": {"contorno": 7, "escala": 1.0, "posicao": "auto", "destaque": ["#ffe100", "#ff8a00"], **dados.get("ajustes", {})}}


def sem_cobrir_o_rosto(topo: float, altura: float, rosto: tuple[float, float] | None, alto: float) -> float:
    """Tira o bloco de cima dos olhos e da boca. `rosto` é (topo, queixo) em pixels do quadro."""
    if rosto is None:
        return topo
    y0, y1 = rosto
    h = y1 - y0
    if topo + altura <= y0 + 0.2 * h or topo >= y1:
        return topo
    abaixo = y1 + 10
    if abaixo + altura <= alto * 0.92:
        return abaixo
    acima = y0 - 0.2 * h - altura  # a folga é a testa e o cabelo
    if acima >= alto * 0.04:
        return acima
    return alto * 0.92 - altura if alto - y1 > y0 else alto * 0.04


def acima_da_cabeca(cabeca: float, altura: float, atras: bool, alto: float) -> tuple[float, float] | None:
    """(topo, escala) do bloco acima da cabeça, encolhendo se preciso. None se não houver espaço."""
    limite = alto * 0.07  # abaixo dos botões do topo do Reels
    base = cabeca + altura * 0.15 if atras else cabeca - 45  # a folga absorve o movimento da cabeça
    escala = min(1.0, (base - limite) / altura)
    if escala < 0.6:
        return None
    return base - altura * escala, escala
