/**
 * Generates every brand PNG (app icons, adaptive icons, favicons, store art)
 * from the single source-of-truth mark in `assets/images/logo.svg`.
 *
 * Usage:
 *   node scripts/generate-brand-assets.mjs
 *
 * Design decisions (see plan):
 *  - Background: flat brand indigo #4652b0 (matches the splash color).
 *  - Icons carry the M/H mark only (no wordmark); the Play Store feature
 *    graphic adds a "Hivo" wordmark.
 *  - Generated PNGs are committed, so builds never need this script.
 *
 * Deps: sharp (devDependency) — Node-API prebuilt, bundles librsvg for SVG.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const BRAND = "#4652b0";
const MARK_COLOR = "#ffffff";
const MONO_COLOR = "#000000";

const imagesDir = path.join(root, "assets/images");
const storeDir = path.join(root, "assets/store");
const publicDir = path.join(root, "public");

// ---- Source of truth: the mark path from logo.svg ----------------
const logo = fs.readFileSync(path.join(imagesDir, "logo.svg"), "utf8");
const markMatch = logo.match(/<path\s+d="([^"]+)"/);
if (!markMatch) {
  throw new Error("Could not find the mark <path d=...> in assets/images/logo.svg");
}
const MARK_D = markMatch[1];

const MARK_VIEWBOX = 64;

/**
 * Builds an SVG document for one target. When `bg` is null the canvas is
 * transparent (used by Android adaptive foreground/monochrome layers).
 */
function svgFor({ width, height, bg, markSize, markColor, cx, cy }) {
  const scale = markSize / MARK_VIEWBOX;
  const x = cx - markSize / 2;
  const y = cy - markSize / 2;
  const bgRect = bg ? `<rect width="${width}" height="${height}" fill="${bg}"/>` : "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    bgRect,
    `<g transform="translate(${x} ${y}) scale(${scale})">`,
    `<path d="${MARK_D}" fill="${markColor}"/>`,
    `</g></svg>`,
  ].join("");
}

/** Writes a PNG; transparent backgrounds keep their alpha channel. */
async function render(svg, outFile) {
  const abs = outFile.startsWith(root) ? outFile : path.join(root, outFile);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(abs);
  return abs;
}

/** Centered mark SVG on an optional solid background. */
function centered({ size, markRatio, bg, markColor = MARK_COLOR }) {
  return svgFor({
    width: size,
    height: size,
    bg,
    markSize: Math.round(size * markRatio),
    markColor,
    cx: size / 2,
    cy: size / 2,
  });
}

// ---- Targets ------------------------------------------------------
const targets = [
  {
    name: "icon.png (iOS + store icon)",
    out: "assets/images/icon.png",
    svg: centered({ size: 1024, markRatio: 0.625, bg: BRAND }),
  },
  {
    name: "android-icon-foreground.png",
    out: "assets/images/android-icon-foreground.png",
    svg: centered({ size: 512, markRatio: 0.5 }),
  },
  {
    name: "android-icon-background.png",
    out: "assets/images/android-icon-background.png",
    svg: centered({ size: 512, markRatio: 1, markColor: BRAND, bg: BRAND }),
  },
  {
    name: "android-icon-monochrome.png",
    out: "assets/images/android-icon-monochrome.png",
    svg: centered({ size: 512, markRatio: 0.5, markColor: MONO_COLOR }),
  },
  {
    name: "favicon.png",
    out: "assets/images/favicon.png",
    svg: centered({ size: 48, markRatio: 0.625, bg: BRAND }),
  },
  {
    name: "favicon-32.png",
    out: "assets/images/favicon-32.png",
    svg: centered({ size: 32, markRatio: 0.625, bg: BRAND }),
  },
  {
    name: "favicon-16.png",
    out: "assets/images/favicon-16.png",
    svg: centered({ size: 16, markRatio: 0.625, bg: BRAND }),
  },
  {
    name: "apple-touch-icon.png",
    out: "assets/images/apple-touch-icon.png",
    svg: centered({ size: 180, markRatio: 0.625, bg: BRAND }),
  },
  {
    name: "store/icon-512.png (Play Store)",
    out: "assets/store/icon-512.png",
    svg: centered({ size: 512, markRatio: 0.625, bg: BRAND }),
  },
];

// Feature graphic (1024x500): mark left, "Hivo" wordmark right.
const fgWidth = 1024;
const fgHeight = 500;
const fgMarkSize = 240;
const fgMarkLeft = 128;
const fgMarkTop = (fgHeight - fgMarkSize) / 2;
const fgTextX = 400;
const fgTextY = fgHeight / 2;
targets.push({
  name: "store/feature-graphic.png (Play Store listing)",
  out: "assets/store/feature-graphic.png",
  svg: [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fgWidth}" height="${fgHeight}" viewBox="0 0 ${fgWidth} ${fgHeight}">`,
    `<rect width="${fgWidth}" height="${fgHeight}" fill="${BRAND}"/>`,
    `<g transform="translate(${fgMarkLeft} ${fgMarkTop}) scale(${fgMarkSize / MARK_VIEWBOX})">`,
    `<path d="${MARK_D}" fill="${MARK_COLOR}"/>`,
    `</g>`,
    `<text x="${fgTextX}" y="${fgTextY}" font-family="'Segoe UI', Arial, Helvetica, sans-serif" font-size="120" font-weight="700" fill="${MARK_COLOR}" dominant-baseline="central">Hivo</text>`,
    `</svg>`,
  ].join(""),
});

// ---- Run ----------------------------------------------------------
const results = [];
for (const t of targets) {
  const out = await render(t.svg, t.out);
  const info = await sharp(out).metadata();
  results.push({ out, w: info.width, h: info.height });
  console.log(`✓ ${t.out}  ${info.width}x${info.height}`);
}

// Sanity-check the feature-graphic wordmark actually rendered (it relies on a
// system font via librsvg; warn loudly if the text area is still background).
const featurePath = path.join(root, "assets/store/feature-graphic.png");
const { data, info } = await sharp(featurePath)
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width, height, channels } = info;
const [br, bg, bb] = [0x46, 0x52, 0xb0]; // #4652b0
const x0 = fgTextX;
const y0 = fgTextY - 80;
const x1 = Math.min(fgWidth, fgTextX + 340);
const y1 = Math.min(fgHeight, fgTextY + 80);
let painted = 0;
let total = 0;
for (let y = y0; y < y1; y++) {
  for (let x = x0; x < x1; x++) {
    const i = (y * width + x) * channels;
    const isBg =
      Math.abs(data[i] - br) < 24 &&
      Math.abs(data[i + 1] - bg) < 24 &&
      Math.abs(data[i + 2] - bb) < 24;
    total++;
    if (!isBg) painted++;
  }
}
const coverage = painted / total;
if (coverage < 0.02) {
  console.warn(
    `\n⚠️  Feature-graphic wordmark did not render (text coverage ${(coverage * 100).toFixed(2)}%). ` +
      "The mark is fine; " +
      "the \"Hivo\" text needs a system font librsvg can find. Consider using @resvg/resvg-js or " +
      "supplying the wordmark as vector art.",
  );
} else {
  console.log(`\n✓ Feature-graphic wordmark rendered (text coverage ${(coverage * 100).toFixed(1)}%)`);
}

console.log(`\nDone — ${results.length} images written under assets/ (public copy included below).`);
console.log(`Hardlinked apple-touch-icon into public/:`);
const publicIcon = path.join(publicDir, "apple-touch-icon.png");
fs.mkdirSync(publicDir, { recursive: true });
fs.copyFileSync(path.join(imagesDir, "apple-touch-icon.png"), publicIcon);
console.log(`✓ public/apple-touch-icon.png`);