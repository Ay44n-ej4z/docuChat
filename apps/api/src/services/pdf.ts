import fs from 'node:fs/promises';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PageText {
  pageNumber: number;
  text: string;
}

export interface TextChunk {
  pageNumber: number;
  chunkIndex: number;
  content: string;
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

export async function extractPdfPages(filePath: string): Promise<PageText[]> {
  const buffer = await fs.readFile(filePath);
  if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error('Invalid PDF file: missing PDF header');
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    verbosity: 0,
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pages: PageText[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if (!('str' in raw) || !raw.str.trim()) continue;
      items.push({
        str: raw.str,
        x: raw.transform[4] ?? 0,
        y: raw.transform[5] ?? 0,
        width: raw.width ?? 0,
      });
    }

    const text = reconstructPageLayout(items);
    if (text.trim()) {
      pages.push({ pageNumber: pageNum, text });
    }
  }

  if (pages.length === 0) {
    throw new Error('No extractable text found in PDF (scanned/image-only PDFs are not supported)');
  }

  return pages;
}

function reconstructPageLayout(items: PositionedItem[]): string {
  if (items.length === 0) return '';

  // Sort top-to-bottom (descending Y in PDF coordinates), then left-to-right (ascending X)
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
    return a.x - b.x;
  });

  // Group into visual rows using a 3pt vertical tolerance
  const rows: PositionedItem[][] = [];
  for (const item of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - item.y) <= 3) {
      lastRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  const lines: string[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    const cells: string[] = [];
    let currentCell = row[0].str.trim();
    let prevEnd = row[0].x + row[0].width;

    for (let i = 1; i < row.length; i++) {
      const item = row[i];
      const gap = item.x - prevEnd;
      if (gap > 14) {
        cells.push(currentCell);
        currentCell = item.str.trim();
      } else {
        currentCell += (currentCell && !currentCell.endsWith(' ') ? ' ' : '') + item.str.trim();
      }
      prevEnd = Math.max(prevEnd, item.x + item.width);
    }
    cells.push(currentCell);

    if (cells.length >= 2) {
      lines.push(`| ${cells.join(' | ')} |`);
    } else {
      lines.push(cells[0]);
    }
  }

  return lines.join('\n');
}

export function chunkPages(
  pages: PageText[],
  maxChars = 1200,
  overlapChars = 200
): TextChunk[] {
  const chunks: TextChunk[] = [];
  let globalIndex = 0;

  for (const page of pages) {
    const lines = page.text.split('\n');
    let current = '';

    for (const line of lines) {
      const candidate = current ? `${current}\n${line}` : line;
      if (candidate.length > maxChars && current.length > 0) {
        chunks.push({
          pageNumber: page.pageNumber,
          chunkIndex: globalIndex++,
          content: current.trim(),
        });
        const tail = current.slice(Math.max(0, current.length - overlapChars));
        current = tail ? `${tail}\n${line}` : line;
      } else {
        current = candidate;
      }
    }

    if (current.trim()) {
      chunks.push({
        pageNumber: page.pageNumber,
        chunkIndex: globalIndex++,
        content: current.trim(),
      });
    }
  }

  return chunks;
}
