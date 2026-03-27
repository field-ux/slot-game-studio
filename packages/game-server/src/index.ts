// @slot-studio/game-server
// Entry point — wired up in CAS-4 (game engine) and Phase 2 (wallet integration)

import express from 'express';

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'slot-game-server' });
});

// Spin endpoint — wired to game engine in CAS-4
app.post('/api/spin', (_req, res) => {
  res.status(501).json({ error: 'Game engine not yet wired — see CAS-4' });
});

const PORT = process.env.PORT ?? 3200;
app.listen(PORT, () => {
  console.log(`Slot game server listening on port ${PORT}`);
});

export default app;
