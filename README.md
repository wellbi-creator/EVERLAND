# EVERLAND

**A WORLD WITHOUT LIMITS**

EVERLAND is a mobile-first pixel-art open-world RPG. This repository contains the first playable web prototype and the foundation for future exploration, crafting, building, quests, and multiplayer.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Controls

- Desktop: WASD / arrow keys to move; E to gather nearby resources.
- Touch: use the on-screen joystick and tap a nearby resource.
- Use the bottom HUD to open inventory, gather, and crafting panels.

## Architecture

- Phaser + TypeScript for the game client.
- Supabase for accounts, profiles, and persistence.
- Trusted server-side APIs for authoritative multiplayer and game-state writes.
- Scriptable on iPhone for a separate administrator interface.

Never put a Supabase service-role key or other private secret in client code. Configure only public client values through environment variables.
