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
- HTML, CSS e JavaScript simples: a app não tem dependências nem build. As dependências do `package.json` são só de desenvolvimento.
- Para experimentar, servir a pasta por HTTP (os módulos não abrem a partir de `file://`).
- Atualizações: o `sw.js` vai primeiro à rede e só serve a cache sem internet ou se a rede demorar mais de 3 s. Os ficheiros de uma abertura são sempre da mesma publicação. A app que volta do segundo plano recarrega sozinha no ecrã de escolha (a meio da prática, só depois de "Terminar").
- Um ficheiro novo da app tem de entrar em `FILES` no `sw.js` (há um teste que falha se faltar). `VERSION` só muda quando o próprio `sw.js` muda.
- Ao juntar um módulo novo, mudar também o nome do ficheiro de entrada (`arranque.js`): o service worker já instalado não conhece o módulo e, sem essa mudança, podia guardar o conjunto sem ele.
- Contexto do produto em `PRODUCT.md`, sistema visual em `DESIGN.md`.

## Como verificar

Precisa de Node 22.12 ou mais recente, do Google Chrome instalado (ou o caminho na variável `CHROME_PATH`) e do historial completo do git (o teste de atualização parte de versões publicadas).

```sh
npm ci
npm run check    # tudo o que se segue, por ordem
```

| Comando | O que faz |
| --- | --- |
| `npm run lint` | Biome: lint e formatação, sem mudar ficheiros |
| `npm run format` | Biome: corrige e formata |
| `npm run types` | TypeScript só a verificar o JavaScript (JSDoc) |
| `npm test` | testes de Node |
| `npm run e2e` | testes no Chrome: a app nos três tamanhos, disposição, instalação e atualização |

`npm run e2e -- --parte disposicao` corre só uma parte (os nomes estão em `testes/comum.mjs`). Os testes no Chrome também aceitam o endereço publicado: `npm run e2e -- https://exemplo.github.io/guitarra-portuguesa/` (o teste de atualização só corre localmente). As capturas ficam em `capturas/`.

## Como publicar

`.github/workflows/verificar.yml` corre tudo em cada push e pull request, com as partes dos testes no Chrome em tarefas paralelas. No `main`, e só se tudo passar, publica no GitHub Pages os ficheiros da app (a lista de `scripts/pacote.js`, verificada por `pacote.test.js`). Em "Settings → Pages" a origem tem de ser "GitHub Actions". Quando falha, o registo e as capturas ficam guardados na execução.
