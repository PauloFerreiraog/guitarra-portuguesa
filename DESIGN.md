# Design

A escala é o conteúdo. Tudo o resto é claro e quieto à volta dela. A direção vem das próprias cordas do instrumento: ordens duplas, aço nas três agudas, bordão de bronze com a corda fina à oitava nas três graves.

## Cor

| Papel | Valor |
|---|---|
| Fundo | `#e9edf3` |
| Superfície | `#ffffff` |
| Texto / secundário | `#111726` / `#47516a` |
| Ação e escolha (cobalto) | `#2337c6`, premido `#182799` |
| Escala (ébano) | `#17120f`, coluna fixa `#0c0908` |
| Aço / bronze | `#e3e7ee` / `#d8a755` |

O cobalto só marca o que se toca ou está escolhido. A escala é o único objeto escuro do ecrã.

## Marcas

Cada grau tem forma e cor, e leva sempre texto (nota ou intervalo):

| Grau | Forma | Cor |
|---|---|---|
| Fundamental | quadrado | `#ff9d52` |
| 3.ª | círculo | `#ffe866` |
| 5.ª | losango | `#5cc4ff` |
| 7.ª | hexágono | `#e9a8ff` |

## Letra

Barlow Semi Condensed 600 e 700 (local, OFL) para o nome do acorde, botões, legendas e escala; a letra do sistema para texto corrido e listas. O nome do acorde é o maior elemento depois da escala (3,1 rem no telemóvel, 6 rem no PC).

## Disposição

- **Telemóvel em pé:** título e Opções, exercícios, escolhas, acorde, escala (ocupa o que sobra), legenda, barra com o gesto principal.
- **Telemóvel deitado:** comandos numa coluna à direita; a escala ocupa toda a largura restante.
- **PC (≥ 1000 px):** comandos à esquerda, acorde e escala inteira à direita.

## Regras

- Coluna fixa à esquerda da escala com os nomes das cordas e as cordas soltas.
- Em Adivinhar a escala volta à pestana e só desliza ao mostrar. O tamanho do desenho depende do ecrã e das escolhas, nunca do acorde atual.
- Um só botão grande de cada vez: Seguinte, ou Mostrar enquanto o desenho está escondido.
- "A seguir" diz apenas o que muda.
- Alvos de toque com pelo menos 44 px; foco visível; sem movimento com `prefers-reduced-motion`.
- Sem rede: letra e ícones no repositório e na cache do `sw.js`.
