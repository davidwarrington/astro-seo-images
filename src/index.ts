import { statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration, IntegrationResolvedRoute } from 'astro';
import { Cluster } from 'playwright-cluster';

const ORIGIN = 'http://localhost';

function getImagePath(file: string) {
  const pathToPage = file.replace(/(\/index)?\.html$/, '');

  return `${pathToPage || '/index'}.png`;
}

function getUnique<T>(array: T[]) {
  return [...new Set(array)];
}

interface Config {
  routes: string[];
  size?: {
    height: number;
    width: number;
  };
  puppeteerClusterOptions?: Parameters<(typeof Cluster)['launch']>[0];
}

export default function socialImages({
  routes: imageRoutes,
  size: imageSize = {
    height: 600,
    width: 1200,
  },
  puppeteerClusterOptions = {},
}: Config): AstroIntegration {
  let base = '';
  let routes: IntegrationResolvedRoute[] = [];

  return {
    name: 'astro-social-images',
    hooks: {
      'astro:config:done': async ({ config }) => {
        base = config.base.replace(/\/$/, '');
      },

      'astro:routes:resolved': async ({ routes: resolvedRoutes }) => {
        routes = resolvedRoutes;
      },

      'astro:build:done': async ({ assets, dir, logger }) => {
        const routesToGenerate = routes.filter(route =>
          imageRoutes.includes(route.pattern),
        );

        if (routesToGenerate.length === 0) {
          return;
        }

        const filesToScreenshot = getUnique(
          routesToGenerate
            .flatMap(route => assets.get(route.pattern) ?? [])
            .map(url => `/${relative(fileURLToPath(dir), fileURLToPath(url))}`),
        );

        if (filesToScreenshot.length === 0) {
          return;
        }

        const cluster: Cluster<string, void> = await Cluster.launch({
          concurrency: Cluster.CONCURRENCY_CONTEXT,
          maxConcurrency: 10,
          playwrightOptions: {
            headless: true,
          },
          ...puppeteerClusterOptions,
        });

        await cluster.task(async ({ page, data: file }) => {
          await page.setViewportSize(imageSize);

          await page.route(
            url => url.origin === ORIGIN,
            async route => {
              const { pathname } = new URL(route.request().url());
              const path = join(
                fileURLToPath(dir),
                decodeURIComponent(pathname.slice(base.length)),
              );
              const isFile =
                pathname.startsWith(`${base}/`) &&
                statSync(path, { throwIfNoEntry: false })?.isFile();

              if (!isFile) {
                logger.warn(`${file} requested a missing file: ${pathname}`);
              }

              await route.fulfill(isFile ? { path } : { status: 404 });
            },
          );

          const pageUrl = new URL(ORIGIN);
          pageUrl.pathname = `${base}${file}`;

          await page.goto(pageUrl.href, { waitUntil: 'networkidle' });

          const fileUrl = new URL(`.${getImagePath(file)}`, dir);

          await page.screenshot({
            path: fileURLToPath(fileUrl),
            type: 'png',
          });
        });

        const failedScreenshots: string[] = [];

        cluster.on('taskerror', (error, file) => {
          const message = error instanceof Error ? error.message : error;

          failedScreenshots.push(file);
          logger.error(`Failed to generate image for ${file}: ${message}`);
        });

        filesToScreenshot.forEach(file => cluster.queue(file));

        await cluster.idle();
        await cluster.close();

        if (failedScreenshots.length > 0) {
          throw new Error(
            `Failed to generate ${failedScreenshots.length} of ${filesToScreenshot.length} social images`,
          );
        }
      },
    },
  };
}
