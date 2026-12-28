# ⚔️ Scoundrel — Masmorra de Cartas

Implementação web solo do jogo de cartas roguelike **Scoundrel**, com estética dark-fantasy retrô 16-bit, ilustrações de cartas em estilo xilogravura medieval, trilha de efeitos sonoros procedural via Web Audio API e zero dependências de runtime.

## ✨ Recursos

- **Regras completas de Scoundrel**: baralho reduzido de 44 cartas, limite de 1 poção por sala, desgaste estrito de armas, fuga bloqueada em salas consecutivas e bônus de poção final ao vencer com vida máxima.
- **Arquitetura modular**: separação clara entre motor puro de regras (`src/engine/`), efeitos sonoros (`src/audio/`), partículas sob demanda (`src/fx/`), renderizadores (`src/ui/`) e estilos modulares (`styles/`).
- **Arte consistente em WebP**: 8 ilustrações dark-fantasy otimizadas (`assets/cards/*.webp`, ~120 KB no total) integradas perfeitamente ao fundo de pergaminho `#f5efe0`.
- **Acessibilidade e web moderna**: modais com `<dialog>` nativo, light-dismiss com fallback, botões reais para interação por teclado, `focus-visible`, respeito a `prefers-reduced-motion` e carregamento otimizado de imagens.
- **Trilha de masmorra dinâmica (Web Audio API)**: ambientação *dungeon synth* procedural (drone grave de órgão/violoncelo, harpa em Ré Frígio/menor harmônica, sinos sombrios, tambores de guerra e reverb de catacumba via `ConvolverNode`) que evolui automaticamente em 4 fases conforme o baralho esvazia.
- **Suporte a WebMCP (progressive enhancement)**: registra ferramentas estruturadas em `document.modelContext` (`scoundrel_get_state`, `scoundrel_play_card`, `scoundrel_flee_room`, `scoundrel_new_game`, `scoundrel_toggle_mute`, `scoundrel_open_rules`), além de atributos `data-*` semânticos nas cartas/popover e parâmetro opcional `?seed=<inteiro>` para partidas determinísticas.
- **Zero dependências externas de JS/áudio**: roda diretamente no navegador com ES Modules nativos.
- **Persistência local**: recorde salvo automaticamente em `localStorage`.

## 📜 Regras do Jogo

1. **Baralho (44 cartas):** Baralho comum sem Coringas e sem Valetes, Damas, Reis e Ases vermelhos. Você começa com **20 de Vida** (máximo 20).
2. **Monstros (♠ Espadas e ♣ Paus):** Poder de `2` a `14` (`J=11`, `Q=12`, `K=13`, `Ás=14 Chefe`).
3. **Armas (♦ Ouros, `2` a `10`):** Equipam imediatamente, descartando a arma anterior e seus abates.
4. **Poções (♥ Copas, `2` a `10`):** Recuperam vida até o máximo de `20`. Apenas **1 poção funciona por sala**; uma segunda poção na mesma sala é desperdiçada.
5. **Salas:** Cada sala revela `4` cartas. Resolva **3 cartas** para avançar; a 4ª carta acompanha você para a próxima sala.
6. **Fuga:** Antes de interagir com qualquer carta da sala, você pode **FUGIR** (as 4 cartas vão para o fundo do baralho). Não é permitido fugir duas vezes seguidas.
7. **Desgaste da Arma:** Atacar com arma reduz o dano sofrido (`Monstro − Arma`). Após o primeiro abate, a arma só pode ser usada contra monstros de valor **estritamente menor** que o último abatido por ela. Você sempre pode lutar de **Mãos Limpas** para poupar a arma.
8. **Pontuação Final:**
   - **Vitória:** vida restante (com bônus do valor da última poção se terminar com `20/20` e a última carta resolvida for uma poção).
   - **Derrota:** soma negativa do valor de todos os monstros restantes na masmorra.

## 🗂️ Estrutura do Projeto

```text
scoundrel/
├── index.html                  # Documento HTML5 semântico e <dialog> nativos
├── DESIGN.md                   # Sistema de design, tokens e guia de geração de arte
├── AGENTS.md                   # Convenções e arquitetura para contribuidores/agentes
├── assets/cards/               # Ilustrações otimizadas em formato WebP
├── styles/                     # CSS modular (tokens, base, hud, board, modals)
├── src/
│   ├── main.js                 # Ponto de entrada e orquestração de UI/engine
│   ├── constants.js            # Constantes, rótulos pt-BR e mapeamento de assets
│   ├── engine/                 # Regras puras (baralho e transições de estado)
│   ├── audio/                  # Sintetizador procedural Web Audio API
│   ├── fx/                     # Motor de partículas em Canvas sob demanda
│   └── ui/                     # Renderização de cartas, HUD, modais e feedback
├── tests/                      # Testes unitários headless com node:test
└── .github/workflows/          # Pipeline de testes e deploy no GitHub Pages
```

## 🚀 Executar Localmente

Por usar ES Modules nativos, sirva o diretório via HTTP (não abra diretamente via `file://`):

```sh
python3 -m http.server 4173
```

Depois acesse `http://localhost:4173`.

## 🧪 Testes Unitários

Requer Node.js 22+:

```sh
node --test tests/*.test.js
```

## 📦 Publicação no GitHub Pages

O workflow `.github/workflows/deploy-pages.yml` está configurado para **Deploy from Actions**:

- Dispara em todo push na branch `main` ou manualmente via `workflow_dispatch`.
- Executa os testes unitários (`node --test tests/*.test.js`).
- Monta o artefato estático `_site/` apenas com os arquivos necessários (`index.html`, `styles/`, `src/`, `assets/`).
- Publica automaticamente no ambiente `github-pages`.

## 📚 Documentação

- [DESIGN.md](./DESIGN.md): paleta de cores, tipografia, texturas, anatomia das cartas e prompt base para novas ilustrações.
- [AGENTS.md](./AGENTS.md): arquitetura, limites entre motor e UI, convenções de código, testes e CI.
- [LICENSE](./LICENSE): licença do projeto.
