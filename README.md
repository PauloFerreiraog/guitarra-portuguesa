# Guitarra Portuguesa: tríades e tétrades

App web (PWA) para treinar tríades e tétrades na guitarra portuguesa, nas afinações de Lisboa e de Coimbra: com a guitarra na mão, vê o nome, toca o desenho e carrega em "Mostrar" para confirmar; sem guitarra, responde no ecrã. Com internet abre sempre a versão publicada; sem ela, a última que ficou guardada.

- Quatro modos:
  - "Treino livre": sorteia acordes; é o que abre.
  - "Ciclo de quintas": os 12 tons; também em quartas.
  - "Notas": "Que nota é esta?" (uma marca na escala, diz-se a nota) ou "Onde está?" (toca-se em todas as casas dessa nota).
  - "Acordes": "Que acorde é este?" (vê-se o desenho, diz-se a fundamental, o tipo e a inversão). Usa os mesmos parâmetros do "Treino livre"; na aumentada e na dim7 qualquer nome certo conta.
- Desenhos tocáveis: no máximo 4 trastos ocupados e, com cordas soltas, nada acima do trasto 5. As tríades são em posição fechada; as tétrades têm as 4 notas por qualquer ordem em 4 cordas juntas, sempre a subir, e a inversão é a da nota mais grave. "Acordes" usa sempre esta regra; no "Treino livre" é o que vem escolhido (pode ir a 3 ou a 5, "esticado"); no "Ciclo de quintas" as tétrades vêm em 5, para não faltarem tons.
- Instalar no Android: a janela do próprio browser abre no primeiro toque num botão do ecrã de escolha, ou em "Terminar". Só em telemóveis (ou tablets que o browser diga serem móveis); no computador a app nunca a abre. No site não há botão de instalar.
- No iPhone e no iPad é por Partilhar, Adicionar ao ecrã principal.
- As capturas `screenshot-*.png` são da app e só servem a janela de instalação (não vão para a cache).
- O `id` do manifest é relativo à origem: se a pasta publicada mudar de nome, não o mudar (é a identidade da app instalada).
- HTML, CSS e JavaScript simples, sem dependências nem build.
- Testes: `node --test`
- Para experimentar, servir a pasta por HTTP (os módulos não abrem a partir de `file://`).
- Atualizações: o `sw.js` vai primeiro à rede e só serve a cache sem internet ou se a rede demorar mais de 3 s. Os ficheiros de uma abertura são sempre da mesma publicação. A app que volta do segundo plano recarrega sozinha no ecrã de escolha (a meio da prática, só depois de "Terminar").
- Um ficheiro novo da app tem de entrar em `FILES` no `sw.js`. `VERSION` só muda quando o próprio `sw.js` muda.
- Contexto do produto em `PRODUCT.md`, sistema visual em `DESIGN.md`.
