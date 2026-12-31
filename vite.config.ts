import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { getVietnamFuelPrices } from './server/petrolimex.ts';

function fuelPriceDevApiPlugin(serverGeminiApiKey?: string): Plugin {
  const middleware = async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ) => {
    const urlPath = (req.url ?? '').split('?')[0];
    if (urlPath !== '/api/fuel-price') {
      next();
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    try {
      const data = await getVietnamFuelPrices({
        geminiApiKey: serverGeminiApiKey || process.env.GEMINI_API_KEY,
      });
      res.statusCode = 200;
      res.setHeader(
        'Cache-Control',
        'public, s-maxage=21600, stale-while-revalidate=3600'
      );
      res.end(JSON.stringify(data));
    } catch (error) {
      console.error('[vite/api/fuel-price] All fuel price tiers failed:', error);
      res.statusCode = 502;
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          error:
            error instanceof Error
              ? error.message
              : 'Không thể cập nhật giá xăng từ Petrolimex.',
          fetchedAt: new Date().toISOString(),
        })
      );
    }
  };

  return {
    name: 'motodash-fuel-price-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => {
  // Server-only env loading (prefix '' loads GEMINI_API_KEY inside Node middleware ONLY;
  // Vite NEVER exposes non-VITE_ variables to client bundles).
  const env = loadEnv(mode, process.cwd(), '');
  const rawBase = env.VITE_BASE_PATH || process.env.VITE_BASE_PATH || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      fuelPriceDevApiPlugin(env.GEMINI_API_KEY),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'icons/apple-touch-icon.png',
          'icons/pwa-192x192.png',
          'icons/pwa-512x512.png',
          'icons/pwa-maskable-512x512.png',
        ],
        manifest: {
          name: 'MotoDash — Sổ Bảo Dưỡng Xe Máy & Xăng',
          short_name: 'MotoDash',
          description:
            'Sổ bảo dưỡng xe máy, tính mức tiêu hao nhiên liệu, dự tính tiền đổ xăng & theo dõi chi phí nuôi xe 100% offline-first.',
          lang: 'vi',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          theme_color: '#0B0D12',
          background_color: '#0B0D12',
          categories: ['utilities', 'lifestyle', 'finance'],
          icons: [
            {
              src: 'icons/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'icons/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'icons/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /\/api\/fuel-price$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'motodash-fuel-price-api',
                networkTimeoutSeconds: 6,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 7, // Keep 7 days offline fallback
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
    ],
    build: {
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'charts-vendor',
                test: /[\\/]node_modules[\\/](recharts|d3-.*|victory-vendor)[\\/]/,
              },
              {
                name: 'motion-vendor',
                test: /[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/,
              },
              {
                name: 'react-vendor',
                test: /[\\/]node_modules[\\/](react|react-dom|zustand|lucide-react)[\\/]/,
              },
            ],
          },
        },
      },
    },
  };
});
