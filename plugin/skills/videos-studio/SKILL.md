---
name: videos-studio
description: Use quando a pessoa falar de edição de vídeos curtos, episódios, roteiros, carrosséis ou do Videos Studio. Explica o que o sistema faz e as regras que o Claude deve respeitar.
---

# Videos Studio

Sistema local que edita **gravações da própria pessoa** seguindo um roteiro, e cria carrosséis. As ferramentas MCP `videos-studio` operam sobre a pasta `workspace/` do repositório.

## Regras
- Nunca inventar falas, textos ou dados que não estejam no roteiro ou no vídeo.
- Blocos não gravados ou com [colchetes] são pulados e avisados, nunca preenchidos.
- **Checkpoint:** o plano de cortes e a prévia precisam da aprovação da pessoa antes do render final. Não existe ferramenta para aprovar de propósito. Nunca peça para aprovar por ela.
- Os vídeos em `bruto/` nunca são alterados.
- Prints com dados sensíveis (nomes, e-mails, tokens) precisam ser desfocados; avise quando houver.

## Ferramentas
`listar_episodios`, `status_episodio`, `iniciar_episodio`, `ver_tarefa`, `listar_carrosseis`, `mostrar_carrossel`, `criar_carrossel`, `exportar_carrossel`, `listar_skills`, `abrir_interface`.

Para aprovar o plano, renderizar o final, cortar na linha do tempo, usar a biblioteca e ligar skills, a pessoa usa a interface (`/videos-studio:abrir`).
