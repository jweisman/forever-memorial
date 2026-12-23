import { expect, type Page } from "@playwright/test";

// WCAG contrast of text over a photo hero (the tree image + warm overlay).
// The hero's text is hidden, the background screenshotted, and each text's
// colour measured against the darkest pixel behind it, so a new hero image or
// colour is caught too. Heroes are marked with a `data-hero` attribute.

const luminance = ([r, g, b]: number[]) => {
  const f = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** AA minimums: 4.5 for body text, 3 for large text (24px+, or 18.66px+ bold). */
export type ContrastTarget = { selector: string; min: 4.5 | 3 };

export async function expectHeroContrast(page: Page, targets: ContrastTarget[]) {
  const sharp = (await import("sharp")).default;

  const measured = await page.evaluate((targets) => {
    const hero = document.querySelector<HTMLElement>("[data-hero]");
    if (!hero) throw new Error("No [data-hero] section on the page");
    const result = targets.map(({ selector, min }) => {
      const el = hero.querySelector(selector);
      if (!el) throw new Error(`Hero has no ${selector}`);
      const r = el.getBoundingClientRect();
      const rgb = getComputedStyle(el).color.match(/\d+/g)!.slice(0, 3).map(Number);
      return { selector, min, rgb, box: [r.x, r.y, r.width, r.height].map(Math.round) };
    });
    hero.querySelector<HTMLElement>(".z-10")!.style.visibility = "hidden";
    return result;
  }, targets);

  const png = await page.screenshot();
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });

  for (const { selector, min, rgb, box: [x, y, w, h] } of measured) {
    let darkest = [255, 255, 255];
    for (let yy = Math.max(0, y); yy < Math.min(info.height, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(info.width, x + w); xx++) {
        const i = (yy * info.width + xx) * 3;
        const px = [data[i], data[i + 1], data[i + 2]];
        if (luminance(px) < luminance(darkest)) darkest = px;
      }
    }
    expect(
      contrast(rgb, darkest),
      `${selector}: rgb(${rgb}) over rgb(${darkest})`
    ).toBeGreaterThanOrEqual(min);
  }
}

export const HERO_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
