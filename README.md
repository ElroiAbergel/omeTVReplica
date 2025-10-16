# Ome-like MVP: Angular 17 + Vert.x (Java)

Minimal random video chat MVP using Angular 17 for the frontend and Vert.x for backend signaling.

## Features
- Random matchmaking queue (anonymous)
- WebSocket signaling for WebRTC offer/answer/ICE
- Basic report endpoint

## Prerequisites
- Node 18+
- Java 17+
- Maven 3.9+

## Backend (Vert.x)
In a terminal:

```bash
cd backend
mvn -q -DskipTests package
mvn -q exec:java -Dexec.mainClass=ome.backend.Main
```

Server: `http://localhost:8080` and WebSocket `ws://localhost:8080/ws`.

## Frontend (Angular)
In another terminal at project root:

```bash
npm install
npm run start
```

Open `http://localhost:4200`. Allow camera/mic. Open a second tab/window to match locally.

## Notes
- Uses STUN `stun:stun.l.google.com:19302`. For production, configure TURN.
- In-memory matchmaking; for scaling, externalize state.
