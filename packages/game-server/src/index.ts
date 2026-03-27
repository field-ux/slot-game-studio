import express, { Request, Response } from 'express';
import { SlotEngine, CARNIVAL_CONFIG } from '@slot-studio/game-engine';

const app = express();
app.use(express.json());

// Instantiate the default game engine (Brazilian Carnival, 96% RTP)
const engine = new SlotEngine(CARNIVAL_CONFIG);

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'slot-game-server' });
});

/**
 * POST /api/spin
 * Body: { betAmount: number, auditSeed?: string }
 * Returns: SpinResult
 */
app.post('/api/spin', (req: Request, res: Response) => {
  const { betAmount, auditSeed } = req.body as { betAmount?: number; auditSeed?: string };

  if (typeof betAmount !== 'number' || betAmount <= 0) {
    res.status(400).json({ error: 'betAmount must be a positive number' });
    return;
  }

  try {
    const result = engine.spin({ betAmount, auditSeed });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal error';
    res.status(500).json({ error: message });
  }
});

const PORT = process.env['PORT'] ?? 3200;
app.listen(PORT, () => {
  console.log(`Slot game server listening on port ${PORT}`);
  console.log(`Game: ${CARNIVAL_CONFIG.name} | Target RTP: ${CARNIVAL_CONFIG.targetRtp * 100}%`);
});

export default app;
