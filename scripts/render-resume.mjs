import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const pdfFile = new URL("../public/resume/opeyemi-adegboye-resume.pdf", import.meta.url);
const output = new URL("../src/generated/resume/", import.meta.url);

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
      pages.push(`{ src: new URL("./${file}", import.meta.url).href, width: ${width}, height: ${height} }`);
    }
    await writeFile(new URL("pages.js", output), `export default [${pages.join(",")}];\n`);
  } finally {
    await task.destroy();
  }
}
