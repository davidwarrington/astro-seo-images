import { statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AstroIntegration,
  AstroIntegrationLogger,
  IntegrationResolvedRoute,
} from 'astro';
import {
  chromium,
  type Browser,
  type LaunchOptions,
  type ViewportSize,
} from 'playwright';

const ORIGIN = 'http://localhost';

async function forEachConcurrently<Item>(
  items: Item[],
  concurrency: number,
  callback: (item: Item) => Promise<void>,
) {
  const queue = items.values();

  async function run() {
    for (const item of queue) {
      await callback(item);
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, run));
}

function getImagePath(file: string) {
  const pathToPage = file.replace(/(\/index)?\.html$/, '');

  return `${pathToPage || '/index'}.png`;
}

function getUnique<Item>(array: Item[]) {
  return [...new Set(array)];
}

interface Config {
  concurrency?: number;
  launchOptions?: LaunchOptions;
  routes: string[];
  size?: ViewportSize;
}

export default function socialImages({
  concurrency = 10,
  launchOptions = {},
  routes: imageRoutes,
  size: imageSize = {
    height: 600,
    width: 1200,
  },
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

        const browser = await chromium.launch(launchOptions);
        const failedScreenshots: string[] = [];

        try {
          await forEachConcurrently(
            filesToScreenshot,
            concurrency,
            async file => {
              try {
                await takeScreenshot({
                  base,
                  browser,
                  dir,
                  file,
                  logger,
                  viewport: imageSize,
                });
              } catch (error) {
                const message = error instanceof Error ? error.message : error;

                failedScreenshots.push(file);
                logger.error(
                  `Failed to generate image for ${file}: ${message}`,
                );
              }
            },
          );
        } finally {
          await browser.close();
        }

        if (failedScreenshots.length > 0) {
          throw new Error(
            `Failed to generate ${failedScreenshots.length} of ${filesToScreenshot.length} social images`,
          );
        }
      },
    },
  };
}

async function takeScreenshot({
  base,
  browser,
  dir,
  file,
  logger,
  viewport,
}: {
  base: string;
  browser: Browser;
  dir: URL;
  file: string;
  logger: AstroIntegrationLogger;
  viewport: ViewportSize;
}) {
  const page = await browser.newPage({ viewport });

  try {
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
  } finally {
    await page.close();
  }
}
