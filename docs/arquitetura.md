# Arquitetura

- **Código** no repositório; **dados do usuário** em `workspace/` (ignorado pelo Git).
- **`packages/core`**: schemas (perfil, episódio), leitura/escrita do workspace, `doctor`.
- **`apps/cli`**: comando `videos` (`setup`, `doctor`, `novo`, `status`).
- **`apps/web`**: interface local (futuro).
- **Manifesto** `workspace/saida/<slug>/episodio.json` é a fonte da verdade: etapas, plano de cortes, aprovação.
- **Motor de IA**: Claude Code CLI com o login do próprio usuário. Só os passos de julgamento (alinhar, planejar, B-roll) usam o Claude; o resto é código determinístico.
- Tudo roda localmente; o único tráfego externo é com o Claude.

## Roadmap
1. Núcleo + CLI (este esqueleto)
2. Passos de transcrição, corte e plano em JSON validado
3. Interface local: episódios, plano, checkpoint, prévia
4. Referências e galeria de imagens/B-roll
5. Carrosséis (HTML → PNG)
6. Empacotamento e documentação
