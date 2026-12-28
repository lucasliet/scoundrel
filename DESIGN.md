# DESIGN.md — Scoundrel (Solo Card Dungeon Crawler)

## 1. Visão Geral

* **Conceito:** Adaptação digital fiel do jogo de cartas solo *Scoundrel* (Zach Gage & Kurt Bieg, 2011), estruturada como aplicação web estática modular e sem dependências externas de runtime ou etapa de build.
* **Pilares de Design:**
  * **Clareza tática imediata:** Toda informação crítica (vida, limite de desgaste da arma, poção usada, cartas restantes) permanece visível sem menus.
  * **Tatilidade ("Juice"):** Feedback visual e sonoro imediato a cada ação (distribuir, equipar, cortar, sofrer dano, curar, fugir).
  * **Fidelidade física:** Empilhamento visual dos monstros abatidos sobre a arma equipada e *carry-over* físico da 4ª carta entre salas.
* **Stack Técnica:** HTML5 semântico (incluindo `<dialog>` nativo), CSS3 modular (tokens, Grid/Flexbox, animações), Vanilla JS com ES Modules nativos, ilustrações dark-fantasy em `.webp`, Canvas 2D (partículas sob demanda) e Web Audio API (SFX procedural).

---

## 2. Core Loop e Regras de Negócio

### 2.1 Composição do Baralho (44 cartas)

* **Remoção inicial:** Exclui `J`, `Q`, `K`, `A` de Copas (`♥`) e Ouros (`♦`) (8 cartas).
* **Monstros (26 cartas — `♠` e `♣`):** Valores de `2` a `14` (`J=11`, `Q=12`, `K=13`, `A=14` / Chefe).
* **Armas (9 cartas — `♦`):** Valores de `2` a `10` (`10♦` = *A Espada Mais Longa*).
* **Poções (9 cartas — `♥`):** Valores de `2` a `10`.

### 2.2 Fluxo de Turno (Sala)

1. **Distribuição:** A sala mantém até 4 cartas. Na primeira sala, compra 4; nas seguintes, preserva a 1 carta restante no slot `0` e compra até 3 do topo do baralho.
2. **Fuga (Opcional):** Disponível apenas antes de interagir com qualquer carta da sala e bloqueada se usada na sala imediatamente anterior (`fledLastRoom = true`). Envia as 4 cartas atuais para o fundo do baralho (`deck[0..3]`).
3. **Resolução:** O jogador resolve 3 cartas (ou todas as restantes na última sala do baralho).
   * **Arma (`♦`):** Substitui imediatamente a arma equipada e descarta a arma anterior junto com seus abates empilhados. Reseta o limite de desgaste (`Infinity`).
   * **Poção (`♥`):** Se `healedThisRoom === false`, cura `min(20, hp + valor)` e marca `healedThisRoom = true`. Caso contrário, a carta é descartada sem efeito (com feedback visual de desperdício).
   * **Monstro (`♠`/`♣`):**
     * *Sem arma ou arma bloqueada (`monster.value >= lastSlain.value`):* Dano = `monster.value` (Mãos Limpas).
     * *Com arma válida:* Popover contextual na carta oferecendo **Usar Arma** (`dano = max(0, monster.value - weapon.value)`, atualiza o limite de desgaste e empilha o monstro sobre a arma) ou **Mãos Limpas** (`dano = monster.value`, preserva o desgaste da arma).
4. **Condições de Término:**
   * **Derrota:** `hp <= 0`. Pontuação = soma negativa dos monstros restantes no baralho e na sala.
   * **Vitória:** Baralho vazio e sala limpa com `hp > 0`. Pontuação = `hp` restante (bônus igual ao valor da última carta caso `hp === 20` e a última carta resolvida seja uma poção).

---

## 3. Direção de Arte, Tokens e UI/UX

### 3.1 Estética Híbrida

* **Parede de Masmorra (`body`):** Tijolos pixelados em gradientes lineares repetidos sobre `#12131c` com holofote radial (`#242738` → `#0d0f17`).
* **Mesa (`.playmat`):** Feltro carmesim escuro (`#50131a` / `#6b1d25`) com hachura sutil, vinheta radial e borda dourada chanfrada.
* **HUD (`.pixel-box` / `.pixel-panel`):** Inspiração RPG 16-bit com bordas douradas chanfradas e fundo ardósia escuro.
* **Cartas (`.card-face` + `.webp`):** Pergaminho marfim (`#f5efe0`), moldura dupla interna em CSS (`::before` / `::after`), índices nos cantos superior esquerdo e inferior direito (rotacionado `180°`) e ilustrações dark-fantasy em estilo xilogravura medieval.

### 3.2 Tokens de Cor (`styles/tokens.css`)

| Token | Valor | Uso |
| :--- | :--- | :--- |
| `--gold-bright` | `#f4cf65` | Destaques principais, títulos, bordas ativas, anel de foco e arma lendária |
| `--gold-mid` | `#e8b948` | Moldura externa de `.pixel-box` e contadores de pilha |
| `--gold-dark` | `#a96e1c` | Bordas de painéis internos, playmat e botões utilitários |
| `--gold-deep` | `#5e3b0c` | Sombra chanfrada interna de `.pixel-box` |
| `--slate-bg` | `#141824` | Base dos contêineres do HUD e pills de contagem |
| `--slate-panel` | `#1b2133` | Módulos internos do HUD, caixas de estatística e botões utilitários |
| `--slate-light` | `#283149` | Hover de controles escuros |
| `--felt-center` | `#6b1d25` | Destaque central do feltro carmesim |
| `--felt-mid` | `#50131a` | Cor base do feltro da mesa |
| `--felt-edge` | `#2d090e` | Vinheta externa da mesa |
| `--ivory` | `#f5efe0` | Fundo de pergaminho das cartas (alinhado ao fundo das artes WebP) |
| `--ivory-dark` | `#e2d5b8` | Acento quente secundário |
| `--ink` / `--ink-card` | `#1a171c` / `#18161f` | Naipes pretos e contorno das ilustrações |
| `--crimson` / `--crimson-ink` | `#c92a35` / `#b91c2c` | Naipes vermelhos, borda de chefe e alertas de combate |
| `--emerald` | `#34d399` | Vida alta (`> 12`), cura disponível e vitória |
| `--amber` | `#fbbf24` | Vida média (`6–12`) e limite de arma ativa |
| `--danger` | `#ef4444` | Vida baixa (`<= 5`), flashes de dano e combate de mãos limpas |

### 3.3 Tipografia

* **Display / HUD / Rótulos (`--font-pixel`):** `'Press Start 2P', monospace` — título, métricas, ticker de eventos, índices das cartas, tags de status, botões e cabeçalhos de modais.
* **Corpo / Textos Auxiliares (`--font-body`):** `'VT323', monospace` — regras, selo de recorde, limite de arma e subtítulos de popover (`16px`–`20px`).

### 3.4 Hierarquia de Layout e Responsividade

* **Topo (HUD):**
  * Barra superior com título (`⚔️ SCOUNDREL`), recorde salvo (`RECORDE`) e botões utilitários (`SOM`, `?`, `↻`).
  * Barra de Vida segmentada em 20 blocos (`high` verde `> 12`, `mid` âmbar `6–12`, `low` vermelho pulsante `<= 5` com alerta `VIDA BAIXA!`).
  * Cartão de Arma Equipada com nome e limite (`QUALQUER INIMIGO`, `MÁX: N` ou `MÃOS LIMPAS`).
  * Linha secundária: cartas no baralho, botão **Fugir**, progresso da sala (`♦ ♦ ♦` / `LIMPA!`) e status da poção (`1/1` / `USADA`).
  * Banner ticker dinâmico com `role="status"` e `aria-live="polite"`.
* **Centro (Mesa da Sala):**
  * *Desktop:* 4 cartas lado a lado em linha única.
  * *Mobile (`<= 720px`):* Grid `2x2` com proporção preservada (`aspect-ratio: 2.5 / 3.55`) e alvos confortáveis.
* **Base (Área do Jogador):**
  * Pilha do Baralho (até 3 camadas visuais de `card-back.webp` + contador).
  * Slot de Arma Equipada + pilha deslocada (cascata de até 4 monstros abatidos recentes).
  * Pilha de Descarte (última carta descartada + contador).
* **Modais (`styles/modals.css`):**
  * Elementos nativos `<dialog>` abertos com `.showModal()`, `::backdrop` com desfoque e `overscroll-behavior: contain`.
  * Modal de regras com `closedby="any"` e fallback de ponteiro em `src/ui/modalController.js` para navegadores sem suporte nativo; scroll reposicionado no topo ao abrir.

---

## 4. Direção de Arte e Assets Gerados (`assets/cards/*.webp`)

Em substituição aos antigos SVGs inline procedurais, o jogo utiliza 8 ilustrações coesas no estilo **xilogravura digital minimalista (*woodcut / linocut*)** — textura de talho, hachuras paralelas pesadas, contraste marcado em nanquim carvão (`#18161f`) com acentos mínimos de carmesim (`#b91c2c`) e dourado queimado (`#e8b948`) sobre fundo marfim chapado (`#f5efe0`). Todas as artes são otimizadas em WebP (`360px` de largura, `cwebp -q 85 -resize 360 0`, ~133 KB somados).

### 4.1 Manifesto de Assets

| Arquivo | Proporção / Resolução | Tamanho Aprox. | Uso |
| :--- | :--- | :--- | :--- |
| `card-back.webp` | `2:3` (`360x540`) | ~62 KB | Verso da pilha do baralho (preto + dourado em linoleogravura) |
| `monster-low.webp` | `1:1` (`360x360`) | ~7 KB | Monstros `2–5` (diabrete/slime sombrio) |
| `monster-mid.webp` | `1:1` (`360x360`) | ~10 KB | Monstros `6–10` (fera orc com chifres) |
| `monster-court.webp` | `1:1` (`360x360`) | ~11 KB | Monstros `J`, `Q`, `K` / `11–13` (elmo e escudo do cavaleiro sombrio) |
| `monster-boss.webp` | `1:1` (`360x360`) | ~10 KB | Chefes `Ás` / `14` (crânio ceifador coroado com foices cruzadas) |
| `potion-elixir.webp` | `1:1` (`360x360`) | ~8 KB | Poções `2–10♥` (frasco de alquimia com elixir rubi) |
| `weapon-blade.webp` | `1:1` (`360x360`) | ~10 KB | Armas padrão `2–9♦` (espada larga medieval com hachuras pesadas) |
| `weapon-legend.webp` | `1:1` (`360x360`) | ~14 KB | Espada lendária `10♦` (*A Espada Mais Longa*, guarda alada e raios em talho) |

### 4.2 Prompt Base para Novas Ilustrações

Para manter consistência visual absoluta ao gerar ou substituir ilustrações frontais, use `assets/cards/monster-low.webp` como imagem de referência de estilo e aplique este template em inglês:

> Match the exact minimalist bold digital woodcut and linocut block-print style, hand-carved chisel texture, heavy parallel hatching, flat limited ink palette, and solid uniform warm ivory parchment background (`#f5efe0`) of the reference image. Draw a completely new isolated spot illustration: **[SUBJECT DESCRIPTION]**. Strictly deep charcoal-black ink (`#18161f`) with minimal crimson (`#b91c2c`) and/or burnished-gold (`#e8b948`) spot accents on a completely flat, solid, uniform warm ivory parchment background (`#f5efe0`). NO photorealism, NO gradients, NO 3D shading, NO background noise, NO text, NO numbers, NO letters, NO card borders, NO frames. Generous empty margin around centered subject.

### 4.3 Regras de Integração de Assets

1. Converter sempre para `.webp` via `cwebp -q 85 -resize 360 0 <entrada> -o assets/cards/<nome-kebab>.webp`.
2. Manter o fundo sólido `#f5efe0` na própria imagem e renderizar **sem** `mix-blend-mode: multiply` sobre `.card-face` (`background: var(--ivory)`), evitando escurecer o quadrado de fundo.
3. Nunca incluir texto, naipes, valores ou molduras dentro da imagem — HTML/CSS controlam toda tipografia e bordas.
4. Registrar novos arquivos em `CARD_ASSETS` e `getCardAssetPath()` dentro de `src/constants.js`.
5. Sempre definir `width`, `height` e `decoding="async"` em tags `<img>`; reservar `fetchpriority="high"` para no máximo 2 cartas visíveis na primeira sala.

---

## 5. Game Feel ("Juice") e Áudio

### 5.1 Feedback Visual

* **Canvas 2D Overlay (`pointer-events: none`, DPR-aware):**
  * Faíscas douradas e arcos de corte ao atacar com arma (vermelho contra chefes).
  * Partículas esmeralda ao beber poção e douradas ao equipar arma.
  * Estilhaços vermelhos ao sofrer dano e confete colorido na vitória.
  * Loop `requestAnimationFrame` sob demanda (encerra automaticamente quando não há partículas ativas).
* **Animações CSS/JS:**
  * Flash de vinheta (`flash` vermelha para dano, `heal-flash` esmeralda para cura).
  * *Screen shake* proporcional ao dano (`shake-sm` / `shake-lg` para `>= 6` de dano).
  * *Floating combat text* (`-9 VIDA`, `+6 VIDA!`, `0 DANO!`, `DESPERDIÇADA!`) originado nas coordenadas da carta.
  * Entrada escalonada (*stagger* de `0.06s`) e *flip 3D* (`dealIn`) ou deslizamento de *carry-over* (`slideCarry`).
  * Respeito integral a `@media (prefers-reduced-motion: reduce)` em CSS e Canvas.

### 5.2 Áudio Procedural (`src/audio/soundFx.js`)

Sintetização em tempo real via Web Audio API sem arquivos `.mp3`/`.wav`:

* **Deal/Flip:** Ruído branco filtrado (*bandpass* curto) + tom triangular escalonado por slot.
* **Equipar Arma:** Sweep metálico triangular/senoidal + ruído agudo curto.
* **Corte/Combate:** Ruído *bandpass* + dente de serra grave (mais intenso contra chefes `14`).
* **Mãos Limpas / Dano:** Onda quadrada grave com queda rápida de frequência + ruído grave.
* **Poção / Desperdício:** Arpejo senoidal ascendente (cura) ou queda dente de serra (desperdiçada).
* **Fuga:** Rajadas rápidas de ruído simulando embaralhamento + tom triangular descendente.
* **Vitória / Derrota:** Fanfarra curta em onda quadrada ou acorde descendente sombrio.

---

## 6. Arquitetura Técnica

### 6.1 Fluxo de Estados

```text
INIT -> DEALING -> PLAYER_TURN <-> COMBAT_CHOICE -> RESOLVING -> (ROOM_CLEAR | VICTORY | GAME_OVER)
```

* Bloqueio de input durante `transitioning` e `gameOver` para evitar cliques duplicados ou condições de corrida.

### 6.2 Estruturas de Dados Principais

```ts
type Suit = 'spades' | 'clubs' | 'hearts' | 'diamonds';
type CardType = 'monster' | 'potion' | 'weapon';

interface Card {
  id: number;
  suit: Suit;
  value: number; // 2..14
  type: CardType;
}

interface WeaponSlot {
  card: Card;
  slain: Card[];
}

interface GameState {
  deck: Card[];
  room: (Card | null)[]; // 4 posições fixas
  discard: Card[];
  hp: number;
  weapon: WeaponSlot | null;
  roomNum: number;
  actionsInRoom: number;
  fledLastRoom: boolean;
  healedThisRoom: boolean;
  roomsCleared: number;
  monstersSlain: number;
  lastResolvedCard: Card | null;
  gameOver: boolean;
  victory: boolean;
  transitioning: boolean;
}
```

### 6.3 Módulos do Projeto

1. **`src/constants.js`:** Constantes de regra, rótulos em `pt-BR`, manifesto `CARD_ASSETS`, `getCardAssetPath` e `formatCardDisplayName`.
2. **`src/engine/deck.js`:** Função pura `createDeck(rng)` que gera e embaralha (Fisher-Yates) as 44 cartas.
3. **`src/engine/gameEngine.js`:** Lógica pura e sem DOM para regras, validações, combate, fuga, progressão de sala e pontuação final.
4. **`src/audio/soundFx.js`:** Sintetizador procedural sobre `AudioContext` com desbloqueio no primeiro gesto e controle de mudo.
5. **`src/fx/particleFx.js`:** Sistema de partículas e arcos de corte em Canvas 2D com `devicePixelRatio`, loop sob demanda e `prefers-reduced-motion`.
6. **`src/ui/cardRenderer.js`:** Construtores de DOM para frente e verso das cartas usando imagens `.webp` com dimensões explícitas e `decoding="async"`.
7. **`src/ui/hudRenderer.js`:** Sincronização dos 20 segmentos de vida, arma equipada, baralho, botão de fuga, pips de sala e cura.
8. **`src/ui/modalController.js`:** Controle de `<dialog>` nativos com fallback de `closedby` e reset de scroll ao abrir regras.
9. **`src/ui/feedbackEffects.js`:** Ticker de eventos, popups flutuantes, flashes de tela e persistência de recorde em `localStorage`.
10. **`src/main.js`:** Raiz de composição que conecta motor puro, UI, áudio, partículas e eventos.
