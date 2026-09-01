import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleAnalyzeMovementRequest } from './src/api/analyzeMovement.ts';

function algorandApiPlugin(): Plugin {
  return {
    name: 'algorand-api-server',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && (req.url === '/api/rehab/analyze-movement' || req.url.startsWith('/api/rehab/analyze-movement?'))) {
          if (req.method === 'POST') {
            let rawBody = '';
            req.on('data', (chunk) => {
              rawBody += chunk;
            });
            req.on('end', async () => {
              try {
                const parsedBody = rawBody ? JSON.parse(rawBody) : {};
                const response = await handleAnalyzeMovementRequest(parsedBody);
                res.statusCode = response.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(response.body));
              } catch (err: any) {
                console.error('Error handling /api/rehab/analyze-movement:', err);
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'internal_error', message: err.message }));
              }
            });
            return;
          }
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    algorandApiPlugin(),
  ],
  optimizeDeps: {
    exclude: ['@mediapipe/tasks-vision'],
  },
  server: {
    headers: {
      // Allow the WASM pose runtime to fetch its own assets during local development.
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
    watch: {
      ignored: ['**/supabase/**', '**/supabase - Copy/**'],
    },
  },
});

