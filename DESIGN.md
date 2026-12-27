# Design

Inspirado no teoria.com: uma página de exercícios, branca, com linhas finas e sem decoração. Só aparece o que é preciso para tocar.

## Cor

| Papel | Valor |
|---|---|
| Fundo / barras | `#ffffff` / `#f8f8f8` |
| Texto / secundário | `#333333` / `#666666` |
| Linhas | `#dddddd`, contorno de controlos `#cccccc` |
| Separadores, ligações e foco | `#2a6496` |
| Escolhido | fundo `#dff0d8`, texto `#2b542c` |
| Ação principal | `#2e7031` |

## Marcas

Cada grau tem forma e cor, e leva sempre texto (nota ou intervalo). Não há legenda.

| Grau | Forma | Cor |
|---|---|---|
| Fundamental | quadrado | `#ff9d52` |
| 3.ª | círculo | `#ffe866` |
| 5.ª | losango | `#7fd0ff` |
| 7.ª | hexágono | `#e9b4ff` |

## Letra

Helvetica ou Arial do sistema.

No ecrã de prática o nome do acorde é o maior elemento, para se ler de uma estante: até 80 px, numa linha, e o tamanho desce só o que o comprimento do nome pedir (deitado, o tom numa linha e o tipo na outra). Inversão e cordas vêm coladas por baixo; "A seguir" é pequeno e cinzento. A pergunta de "Notas" e "Acordes" é um título (cerca de 30 px), e o resultado vem a negrito. Todos os tamanhos têm um teto pela largura e pela altura, para o texto grande do sistema não cortar nada.

## Disposição

Uma coluna em todos os ecrãs, menos no telemóvel deitado.

**Escolher:** "Treino livre", "Ciclo de quintas", "Notas" e "Acordes" em separadores (2 por 2 abaixo de 520 px), os parâmetros do escolhido, "Do trasto" e "Ao trasto" (partilhados pelos quatro), "Definições" recolhidas (afinação, nomes, texto nas marcas) e "Começar" fixo em baixo, à largura toda. Não há nada de instalação desenhado no site: quem a mostra é a janela nativa do browser. Quando falta algum desenho, um só aviso diz porquê e tem o botão que resolve.

**Ecrã de prática:** um só bloco ao centro, com o espaço livre por fora (acima dele e acima da barra); em ecrãs largos tem no máximo 960 px e a barra 640 px. A barra fica em baixo, ao alcance do polegar.

- **A tocar:** acorde, inversão e cordas; escala; "A seguir". Barra com Terminar, Ouvir, Anterior e Seguinte (ou Mostrar).
- **A responder ("Notas", "Acordes"):** pergunta; escala, com o contador pequeno por baixo; resultado, encostado às respostas; botões de resposta; a mesma barra, sem Anterior.
- **Telemóvel deitado, a tocar:** o acorde numa coluna à esquerda, ao meio da altura, e a escala ao lado com a altura toda. Com o acorde por cima a escala perdia um terço da altura (170 px em vez de 255 px num ecrã de 865x320).
- **Telemóvel deitado, a responder:** escala à esquerda; pergunta, resultado e respostas ao lado.
- **Telemóvel baixo em pé** (até 640 px): respostas mais juntas; só elas deslizam, se ainda não couberem.

Nada salta: o nome, o resultado e "A seguir" têm a altura reservada, e a barra tem largura fixa. Mostrar, responder ou passar ao seguinte não mexe na escala nem nos botões.

## Regras

- Na pergunta as marcas são um círculo escuro, sem texto: nem cor nem forma dizem o grau. Ao revelar voltam as marcas normais.
- Certo e errado têm sinal (✓, ✗), texto e contorno (tracejado no errado), não só cor.
- Um campo com uma só opção não se pergunta.
- "Abertura" só oferece 3, 4 e "5 trastos (esticado)"; em "Acordes" não aparece.
- Em "Notas" as cordas levam número e não o nome da nota solta, que seria a resposta.
- "Onde está?": cada casa é um alvo de pelo menos 44 px; o que fica fora da zona está sombreado.

- O braço é um diagrama sobre branco; só os trastos marcados têm número.
- Com a zona até ao trasto 12 o braço acaba no 12; acima disso vai até ao 22.
- Telemóvel deitado: o máximo de trastos (até ao 12 cabe inteiro a partir de ~500 px de largura; até ao 22, a partir de ~800 px; senão desliza). Em pé: marcas maiores, cerca de 7 trastos.
- As cordas só se escrevem enquanto o desenho está escondido.
- "A seguir" diz apenas o que muda.
- Alvos de toque com pelo menos 44 px; foco visível.
- Sem rede: ícones no repositório e na cache do `sw.js`.
