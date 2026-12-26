// Browser-side PDF reading. The table parsing itself lives in statement.ts.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { groupLines, parseStatement, type Line, type ParseResult, type TextItem } from './statement';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type { Line } from './statement';

export async function extractItems(data: ArrayBuffer | Uint8Array, password?: string): Promise<TextItem[]> {
  const doc = await pdfjs.getDocument({ data, password }).promise;
  const items: TextItem[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      items.push({ str: it.str.trim(), x: it.transform[4], y: it.transform[5], w: it.width, page: p });
    }
  }
  return items;
}

export async function importPdf(file: File, password?: string): Promise<ParseResult & { lines: Line[] }> {
  const lines = groupLines(await extractItems(await file.arrayBuffer(), password));
  return { ...parseStatement(lines, file.name), lines };
}
