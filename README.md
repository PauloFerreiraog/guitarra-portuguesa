# Guitarra Portuguesa: tríades e tétrades

App web (PWA) para treinar tríades e tétrades na guitarra portuguesa, nas afinações de Lisboa e de Coimbra: com a guitarra na mão, vê o nome, toca o desenho e carrega em "Mostrar" para confirmar; sem guitarra, responde no ecrã. Funciona sem internet depois da primeira visita.

- Quatro modos:
  - "Treino livre": sorteia acordes; é o que abre.
  - "Ciclo de quintas": os 12 tons; também em quartas.
  - "Notas": "Que nota é esta?" (uma marca na escala, diz-se a nota) ou "Onde está?" (toca-se em todas as casas dessa nota).
  - "Acordes": "Que acorde é este?" (vê-se o desenho, diz-se a fundamental, o tipo e a inversão). Usa os mesmos parâmetros do "Treino livre"; na aumentada e na dim7 qualquer nome certo conta.
- Instalar no Android (e no computador com Chrome ou Edge): a janela do próprio browser abre no primeiro toque num botão do ecrã de escolha, ou em "Terminar". No site não há botão de instalar.
- No iPhone e no iPad é por Partilhar, Adicionar ao ecrã principal.
- As capturas `screenshot-*.png` são da app e só servem a janela de instalação (não vão para a cache).
- O `id` do manifest é relativo à origem: se a pasta publicada mudar de nome, não o mudar (é a identidade da app instalada).
- HTML, CSS e JavaScript simples, sem dependências nem build.
- Testes: `node --test`
- Para experimentar, servir a pasta por HTTP (os módulos não abrem a partir de `file://`).
- **Em cada publicação**, mudar `VERSION` em `sw.js`.
- Contexto do produto em `PRODUCT.md`, sistema visual em `DESIGN.md`.
