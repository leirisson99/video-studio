# Videos Studio

**Grave o vídeo. O sistema corta, legenda e monta. Você só revisa e aprova.**

Sistema local para editar vídeos curtos (Reels, Shorts, TikTok, LinkedIn) e criar carrosséis com o Claude, a partir das suas gravações e roteiros. Tudo roda na sua máquina.

![Tour pelo Videos Studio](docs/img/tour.gif)

## Como funciona, em 4 passos

1. **Você grava** o vídeo seguindo um roteiro (um arquivo de texto com os blocos: gancho, contexto, virada…).
2. **Você escolhe** o roteiro, o vídeo bruto e, se quiser, um estilo de referência. Um clique em *Editar automaticamente*.
3. **O sistema edita**: transcreve a sua fala, tira silêncios, "éé" e erros, coloca legendas e texto na tela, faz a capa e gera uma prévia.
4. **Você revisa e aprova.** Pode pedir ajustes ao Claude em linguagem normal. O vídeo final só sai depois do seu "pode".

O Claude trabalha pela sua própria conta do Claude Code. Os seus vídeos nunca saem do computador e o original nunca é alterado.

> Em desenvolvimento. Tudo roda local; o Claude é usado pela sua própria conta do Claude Code (cada pedido custa centavos; os valores aparecem na interface). O vídeo bruto original nunca é alterado.

## O que ele faz
- **Novo episódio em um clique:** roteiro + bruto (um vídeo ou uma pasta de takes) viram transcrição palavra por palavra, plano de cortes (sem silêncios, "éé", erros e repetições), legendas, texto na tela, capa e prévia.
- **Videomaker:** um chat em que o Claude pergunta o que você quer do vídeo (intuito, público, tom, ritmo) e propõe um briefing. Nada é aplicado sem o seu aceite.
- **Estilo de referência:** aprende o ritmo e o visual de um vídeo que você gosta e aplica a cada episódio.
- **Editor de vídeo** estilo CapCut (linha do tempo, camadas, texto atrás da pessoa, sons, biblioteca de efeitos) e **"Pedir ao Claude"** para refinar os cortes, com um ponteiro mostrando o que ele faz na tela.
- **Carrosséis** (texto com IA, ilustrações sem texto, exportação PNG/PDF), **calendário** de postagens, **memória** do editor, **skills** e **conexões MCP** opcionais.
- **B-roll seu, com desfoque de dados sensíveis:** imagens e clipes de `broll/` entram nos blocos com "Visual"; nos prints, nomes, e-mails e tokens saem desfocados.
- **Checkpoint obrigatório:** você revisa o plano e a prévia e aprova antes do render final. Nenhuma ferramenta, nem a do Claude, aprova ou renderiza o final por você.

Alguns efeitos (parallax, match cut, track matte, wipe, glitch) são aproximações honestas e vêm desligados por padrão. Ainda não existem: B-roll gerado a partir de frase, música, outras fontes além da Montserrat, desfoque de dados sensíveis em vídeos (só em imagens) e postagem automática.

## Conheça as telas

| | |
|---|---|
| **Novo episódio:** roteiro, bruto, estilo e formato. ![Novo episódio](docs/img/novo-episodio.png) | **Editor:** linha do tempo, plano de cortes, texto e legendas. ![Editor](docs/img/editor.png) |
| **Formato:** retrato 9:16 ou paisagem 16:9, com câmera e conteúdo lado a lado. ![Formato](docs/img/formato.png) | **Calendário:** planeje onde e quando postar (ele só lembra, não publica). ![Calendário](docs/img/calendario.png) |
| **Carrosséis:** slides com texto do Claude, exportados em PNG e PDF. ![Carrosséis](docs/img/carrosseis.png) | **Efeitos:** biblioteca de efeitos para ligar, desligar e ajustar. ![Efeitos](docs/img/efeitos.png) |

*Os prints usam um episódio de exemplo, com dados fictícios.*

## Requisitos
Node 20+, pnpm, ffmpeg, Chrome/Chromium e o [Claude Code](https://docs.claude.com/claude-code) logado na sua conta.

## Começando
```bash
git clone https://github.com/leirisson99/video-studio.git
cd video-studio
pnpm install
pnpm videos instalar-whisper  # cria o .venv e instala o faster-whisper (transcrição local; só na 1ª vez). Se o IPv6 da sua rede não responde, ele usa IPv4 sozinho (ou force com --ipv4)
pnpm videos doctor            # confere dependências
pnpm videos setup             # cria workspace/, perfil e CLAUDE.md
pnpm videos episodio caminho/roteiro.md caminho/takes/   # do bruto ao checkpoint de aprovação
pnpm videos status ep01-tema
pnpm ui                       # abre a interface local (http://localhost:3100); compila na 1ª vez. Opções: --porta, --dev, --build, --sem-abrir
```

### App desktop (Electron)

Prefere uma janela própria em vez do navegador? Rode:

```bash
pnpm desktop
```

Ao abrir, o app mostra a tela **Projetos**: crie um projeto só digitando o nome (a pasta é criada em `~/VideosStudio/<nome>`, com workspace, perfil e atalho `pnpm videos`), abra um existente ou adicione uma pasta que já tenha `workspace/`. Cada projeto tem seus próprios episódios, estilos e memória; o botão de grade na barra (ou Ctrl+P) troca de projeto. O app sobe a interface do projeto escolhido e a encerra ao fechar a janela. Menu: abrir a pasta `workspace`, abrir no navegador, recarregar. Continua rodando a partir da pasta do repositório, então os requisitos são os mesmos. Se o download do Electron travar na instalação (IPv6 lento), rode `NODE_OPTIONS=--dns-result-order=ipv4first pnpm rebuild electron`.

#### Instalador .deb

```bash
pnpm --filter @videos-studio/desktop exec ./build-deb.sh   # gera apps/desktop/dist/videos-studio_0.1.0_amd64.deb
sudo apt install ./apps/desktop/dist/videos-studio_0.1.0_amd64.deb
```

O .deb instala só o app (ícone no menu de aplicativos). Ele procura o repositório clonado sozinho (`VIDEOS_STUDIO_HOME`, `~/Documents/github/video-studio`, `~/video-studio`…) e, se não achar, pergunta a pasta na primeira vez.

### Carrosséis
```bash
pnpm videos carrossel criar "Meu tema" --tema "do que fala" --slides 7   # rascunho com o Claude
pnpm videos carrossel criar "Meu tema" --em-branco                       # só a estrutura
pnpm videos carrossel mostrar meu-tema                                   # slides e avisos
pnpm videos carrossel exportar meu-tema                                  # PNG + PDF em workspace/carrosseis/meu-tema/saida/
pnpm videos carrossel listar
```
O rascunho usa só o que está no tema ou no roteiro (`--roteiro arquivo.md`) e deve ser revisado; imagens e layouts (topo, tela cheia, exemplo) são escolhidos na interface.

Seus vídeos, roteiros e saídas ficam em `workspace/`, que nunca é versionado.

Detalhes de cada tela em [apps/web/README.md](apps/web/README.md) e a arquitetura em [docs/arquitetura.md](docs/arquitetura.md).

## Licença
MIT

## Usar pelo Claude (plugin e MCP)

```bash
pnpm videos plugin   # mostra os comandos exatos para o seu computador
```

Liga o sistema ao Claude Code (plugin com `/videos-studio:abrir`, `:status`, `:episodio`, `:carrossel`) e ao Claude Desktop (servidor MCP). O Claude consegue listar episódios, iniciar um episódio, criar e exportar carrosséis e abrir a interface. **Não** existe ferramenta para aprovar o plano nem para o render final: o checkpoint é sempre seu.

## Formato do vídeo: retrato e paisagem

- **Na interface:** escolha o formato já no *Novo episódio* (ou depois). No editor, a aba **Formato** mostra a sugestão do Claude, deixa você escolher retrato ou paisagem, definir o layout de cada bloco, ver quais gravações de tela e B-rolls existem e clicar em **Aplicar ao vídeo** (refaz o projeto, a capa e a prévia). O render final continua só depois da sua aprovação.

- O formato de saída é **escolha sua**: Retrato 9:16 (padrão) ou Paisagem 16:9 (`videos formato <episodio> --escolher paisagem`).
- O Claude **sugere** um formato (a partir do tipo de conteúdo e da Memória), mas a sugestão nunca muda o vídeo sozinha.
- Em paisagem, textos, legendas, B-roll e capa já usam o quadro 1920×1080. O texto atrás da pessoa ainda só funciona em retrato.
- Em paisagem, cada bloco tem um layout: só a câmera, **dividido** (câmera de um lado, conteúdo do outro) ou **câmera pequena** sobre o conteúdo. O conteúdo vem hoje dos prints e clipes de `broll/` (com desfoque automático de dados sensíveis), durante a janela do B-roll (1 a 3 s).
- **Gravação de tela junto com a câmera:** ponha o arquivo na mesma pasta dos takes com "tela" (ou "screen") no nome, por exemplo `take1.mp4` e `take1-tela.mp4`. Ela é cortada nos mesmos trechos da câmera e, nos blocos com layout lado a lado, vira o conteúdo do bloco inteiro (no lugar do B-roll). Os arquivos de tela não são tratados como takes e o `bruto/` nunca é alterado.
  - As duas gravações devem começar juntas. Se a tela começou depois, informe em `saida/<episodio>/tela.json`: `{ "deslocamentos": { "take1.mp4": 0.4 } }` (segundos, positivo = a tela começou depois da câmera).
  - A gravação de tela não passa pelo desfoque automático de dados sensíveis: confira antes de publicar. O sistema avisa disso a cada montagem.

## Tipografia mista

Segunda forma de montar um episódio: blocos de texto com tamanhos misturados e uma palavra-chave gigante. Roda no
mesmo motor do resto do app (HyperFrames) e segue um **plano de edição**: para cada momento o Claude escolhe o texto,
o movimento de câmera, a transição e o som, usando a biblioteca de efeitos (o que você desligar lá não entra).

```bash
pnpm videos montagem <slug> tipografia --fundo original  # ou uma cor, ex.: #b5592b (recorta a pessoa; demora)
pnpm videos blocos <slug>                                # refaz o plano de edição
pnpm videos renderizar <slug> --rascunho
```

A fonte é a Inter Display ExtraBold, se estiver em `modelos/InterDisplay-ExtraBold.ttf`; senão, Montserrat.
Só existe em retrato.

## O editor aprende

- **Referências (a fonte principal):** copiar um estilo, ou `pnpm videos estilo aprender <id>`, gera o guia, uma
  receita visual (cores, tamanho e posição do texto) usada no render e lições que entram na Memória.
- **Feedback:** na aba Formato do episódio, ou `pnpm videos feedback <slug> "o texto ficou pequeno"`. Vira regra na
  Memória (ligada) e, quando é visual, ajuste do render em `workspace/memoria/tipografia-ajustes.json`.
- **Fim de cada episódio** (render final): aprende com os cortes que você ajustou e com frases repetidas
  detectadas no vídeo pronto. As regras entram ligadas; veja, edite ou desligue em **Memória**.
- O diário fica em `workspace/memoria/aprendizado.jsonl`.
