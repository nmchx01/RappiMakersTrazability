import { app } from './app';
import express from 'express';
import { resolve } from 'node:path';

async function start() {
  if (process.argv.includes('--production')) {
    app.use(express.static(resolve('dist')));
    app.get('*', (_req, res) => { res.sendFile(resolve('dist/index.html')); });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => console.log('Rappi Makers en http://localhost:' + port));
}
void start();
