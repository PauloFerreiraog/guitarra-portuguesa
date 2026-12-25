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

## Disposição

Uma coluna em todos os ecrãs.

**Escolher:** "Treino livre", "Ciclo de quintas", "Notas" e "Acordes" em separadores (2 por 2 abaixo de 520 px), os parâmetros do escolhido, "Do trasto" e "Ao trasto" (partilhados pelos quatro), "Definições" recolhidas (afinação, nomes, texto nas marcas) e "Começar" fixo em baixo, à largura toda. Não há nada de instalação desenhado no site: quem a mostra é a janela nativa do browser. Quando falta algum desenho, um só aviso diz porquê e tem o botão que resolve.

**A praticar:** acorde e inversão, braço, uma barra com Terminar, Ouvir, Anterior e Seguinte (ou Mostrar).

**A responder ("Notas", "Acordes"):** pergunta, resultado e contador; escala; botões de resposta; a mesma barra, sem Anterior. Telemóvel deitado: escala à esquerda, pergunta e respostas ao lado.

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
