import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const pdfFile = new URL("../public/resume/opeyemi-adegboye-resume.pdf", import.meta.url);
const output = new URL("../src/generated/resume/", import.meta.url);

async function getPageLinks(page, viewport) {
  const links = [];
  for (const { subtype, url, rect } of await page.getAnnotations()) {
    if (subtype !== "Link" || !url || !/^(https?:|mailto:|tel:)/i.test(url)) continue;
    const target = new URL(url);
    // The PDF uses a formatted phone number, but WhatsApp expects digits only.
    if (target.hostname === "wa.me") {
      target.protocol = "https:";
      target.pathname = decodeURIComponent(target.pathname).replace(/\D/g, "");
    }
    const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]);
    const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]);
    links.push({
      href: target.href,
      left: Math.min(x1, x2) / viewport.width,
      centerY: (y1 + y2) / (2 * viewport.height),
      width: Math.abs(x2 - x1) / viewport.width,
      height: Math.abs(y2 - y1) / viewport.height,
    });
  }
  return links;
}

// Render once per build so the browser only needs the two page images.
export async function renderResume() {
  const task = getDocument({
    data: new Uint8Array(await readFile(pdfFile)),
    standardFontDataUrl: fileURLToPath(new URL("../node_modules/pdfjs-dist/standard_fonts/", import.meta.url)),
  });
  try {
    const pdf = await task.promise;
    await mkdir(output, { recursive: true });
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 2 });
      const width = Math.ceil(viewport.width);
      const height = Math.ceil(viewport.height);
      const { canvas, context } = pdf.canvasFactory.create(width, height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const file = `page-${number}.webp`;
      await writeFile(new URL(file, output), canvas.toBuffer("image/webp", 90));
      const links = await getPageLinks(page, viewport);
      pages.push(`{ src: new URL("./${file}", import.meta.url).href, width: ${width}, height: ${height}, links: ${JSON.stringify(links)} }`);
    }
    await writeFile(new URL("pages.js", output), `export default [${pages.join(",")}];\n`);
  } finally {
    await task.destroy();
  }
}
