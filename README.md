# Guitarra Portuguesa: tríades e tétrades

App web (PWA) para treinar tríades e tétrades na guitarra portuguesa, nas afinações de Lisboa e de Coimbra: vê o nome, toca o desenho e carrega em "Mostrar" para confirmar. Funciona sem internet depois da primeira visita.

- Instalar no telemóvel: botão "Instalar" no ecrã de escolha (no iPhone e no iPad mostra os passos).
- O `id` do manifest é relativo à origem: se a pasta publicada mudar de nome, não o mudar (é a identidade da app instalada).
- HTML, CSS e JavaScript simples, sem dependências nem build.
- Testes: `node --test`
- Para experimentar, servir a pasta por HTTP (os módulos não abrem a partir de `file://`).
- **Em cada publicação**, mudar `VERSION` em `sw.js`.
- Contexto do produto em `PRODUCT.md`, sistema visual em `DESIGN.md`.
