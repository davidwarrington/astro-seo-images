# Astro SEO Images

Use Astro templates to generate social images for your Astro build

## Install

```bash
pnpm add --save-dev astro-seo-images playwright

# or if you prefer yarn
yarn add --dev astro-seo-images playwright

# or if you prefer npm
npm install --save-dev astro-seo-images playwright
```

Images are generated using [Playwright](https://playwright.dev), which needs a browser to be installed. You'll also need to do this anywhere else you build your site, such as in CI.

```bash
pnpm exec playwright install chromium

# or if you prefer yarn
yarn playwright install chromium

# or if you prefer npm
npx playwright install chromium
```

## Usage

### Create your template(s)

This example is at `/src/pages/blog/[slug]/card.astro`. You can visit this page whilst running in dev mode to check how it will look.

You can create any template you like here. Import CSS, JavaScript and images to your hearts content.

```astro
---
// /src/pages/blog/[slug]/card.astro
export async function getStaticPaths() {
  return ['a', 'b', 'c'].map(slug => {
    return {
      params: { slug },
      props: { title: slug },
    };
  });
}

interface Props {
  title: string;
}

const { title } = Astro.props;
---

<h1>
  {title}
</h1>
```

### Add the integration

Add the integration to your Astro config. The `routes` property is required. For any file you wish to use as a template just remove `/src/pages` from the beginning of the filepath, and the `.astro` extension, and that will be your route. `routes` accepts an array so if you have multiple templates you wish to use this should work.

```ts
import { defineConfig } from 'astro/config';
import socialImages from 'astro-seo-images';

export default defineConfig({
  integrations: [
    socialImages({
      routes: ['/blog/[slug]/card'],
    }),
  ],
});
```

### Options

| Option          | Default                        | Description                                                                                                                  |
| --------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `routes`        | Required                       | The routes to generate images for                                                                                            |
| `size`          | `{ width: 1200, height: 630 }` | The size of the images in pixels                                                                                             |
| `concurrency`   | `10`                           | The maximum number of images to generate at once                                                                             |
| `launchOptions` | `{}`                           | Options to pass to Playwright's [`chromium.launch()`](https://playwright.dev/docs/api/class-browsertype#browser-type-launch) |

For example, to use your installed version of Chrome rather than the browser installed by Playwright:

```ts
socialImages({
  routes: ['/blog/[slug]/card'],
  launchOptions: { channel: 'chrome' },
});
```

### Build your site

On creating a production build PNG images will be generated at the routes you provided. In the example above this would mean I could expect to see images at `/dist/blog/a/card.png`, `/dist/blog/b/card.png` and `/dist/blog/c/card.png`.

If any of the images can't be generated the build will fail, and the pages that caused it will be logged.
