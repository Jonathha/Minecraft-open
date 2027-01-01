# Minecraft BedWars 1v1 & Open World

Aplicação web 3D inspirada em Minecraft construída com React, TypeScript, Three.js, Express e WebSockets. Inclui o modo **BedWars 1v1** e o modo **Mundo Aberto** com geração de chunks por seed via Web Worker.

## Estrutura do Projeto

```text
.
├── index.html                  # Entrada HTML
├── package.json                # Scripts e dependências
├── server.ts                   # Servidor Express + WebSocket + Vite (dev)
├── vite.config.ts              # Configuração Vite
├── tsconfig.json               # Configuração TypeScript
├── .env.example                # Modelo de variáveis de ambiente
├── public/
│   ├── sounds/                 # Áudios OGG open source (ver public/sounds/LICENSE.txt)
│   └── textures/
│       ├── blocks/             # Texturas do modo BedWars
│       └── openworld/blocks/   # Texturas de blocos do modo Mundo Aberto
├── server/                     # Lógica autoritativa multiplayer, matchmaking, replays e anticheat
└── src/
    ├── App.tsx                 # Raiz da aplicação
    ├── components/
    │   ├── openworld/          # Subcomponentes modulares da interface do Mundo Aberto
    │   └── *.tsx               # Menu, HUD, lojas, mobile controls, ranking, modais e replay
    ├── game/
    │   ├── openworld/
    │   │   ├── chunk/          # Submódulos de geração, buffers, malha, água, streaming e Worker bridge
    │   │   ├── manager/        # Submódulos de física, colisão, input, interação, atmosfera e save
    │   │   └── *.ts            # Blocos, biomas, seed RNG, física, áudio e orquestradores
    │   ├── audio/              # Gerenciador de áudio
    │   ├── world/              # Construção de mundo BedWars
    │   ├── entities/           # Entidades e NPCs
    │   ├── player/             # Controle do jogador
    │   ├── network/            # Cliente WebSocket
    │   ├── match/              # Estado de partida BedWars
    │   ├── replay/             # Reprodução de replays
    │   ├── shops/              # Itens e upgrades
    │   └── anticheat/          # Painel/validações de teste
    ├── hooks/                  # Hooks React
    ├── shared/                 # Tipos e constantes compartilhadas cliente/servidor
    ├── types/                  # Definições TypeScript
    └── utils/                  # Utilitários gerais
```

## Como Executar

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env` e preencha as variáveis necessárias (`GEMINI_API_KEY` e `APP_URL`, quando aplicável).
3. Inicie em desenvolvimento:
   ```bash
   npm run dev
   ```

## Scripts Disponíveis

- `npm run dev` — inicia o servidor de desenvolvimento (`tsx server.ts`)
- `npm run lint` — executa verificação de tipos (`tsc --noEmit`)
- `npm run build` — compila cliente Vite e bundle do servidor (`dist/server.cjs`)
- `npm start` — inicia o servidor de produção compilado (`node dist/server.cjs`)

## Licenças de Áudio

Os efeitos sonoros em `public/sounds/` possuem atribuições e licenças (CC BY-SA 3.0, CC BY 3.0 e CC0 1.0) documentadas em `public/sounds/LICENSE.txt`.
