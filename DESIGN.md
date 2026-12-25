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

Barlow Semi Condensed 500, 600 e 700 (local, OFL) em toda a interface, listas incluídas. O nome do acorde é o maior elemento depois da escala (3,1 rem no telemóvel, 6 rem no PC).

## Disposição

Dois ecrãs, nunca misturados.

**Escolher** (abre a app): os quatro exercícios numa só lista, cada um com uma frase; por baixo, só os parâmetros do escolhido, a prática (Ver ou Adivinhar) e, mais discretas, a afinação e os nomes das notas. "Começar" fica preso em baixo; é aí que aparece o aviso de uma escolha sem desenhos, com o botão que a resolve.

- **Telemóvel em pé:** uma coluna que desliza, com "Começar" fixo.
- **Telemóvel deitado:** exercícios à esquerda, parâmetros à direita.
- **PC (≥ 1000 px):** duas colunas centradas.

**A praticar**: só o que serve para tocar.

- **Telemóvel em pé:** "Terminar" e "Ouvir" no topo, acorde, escala (ocupa o que sobra), legenda, barra com o gesto principal.
- **Telemóvel deitado:** acorde, escala e legenda à esquerda; comandos numa coluna à direita, "Terminar" no topo e "Seguinte" em baixo.
- **PC (≥ 1000 px):** a mesma ordem do telemóvel em pé, com a escala inteira.

## Regras

- Coluna fixa à esquerda da escala com os nomes das cordas e as cordas soltas.
- Em Adivinhar a escala volta à pestana e só desliza ao mostrar. O tamanho do desenho depende do ecrã e das escolhas, nunca do acorde atual.
- Um só botão grande de cada vez: Seguinte, ou Mostrar enquanto o desenho está escondido.
- "A seguir" diz apenas o que muda.
- "Começar" abre sempre uma sessão nova; "Terminar", o voltar do telemóvel e Escape regressam à escolha com tudo como estava. Recarregar abre na escolha.
- O foco do teclado e um anúncio para leitores de ecrã acompanham a mudança de ecrã.
- Alvos de toque com pelo menos 44 px; foco visível; a passagem entre ecrãs é um esbatimento curto, sem movimento com `prefers-reduced-motion`.
- Sem rede: letra e ícones no repositório e na cache do `sw.js`.
