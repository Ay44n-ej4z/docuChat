import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { chunkPages, extractPdfPages } from '../services/pdf.js';

function createTempPdf(build: (doc: PDFKit.PDFDocument) => void): Promise<string> {
  const filePath = path.join(os.tmpdir(), `docuchat-test-${Date.now()}-${Math.random()}.pdf`);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', async () => {
      await fs.writeFile(filePath, Buffer.concat(chunks));
      resolve(filePath);
    });
    doc.on('error', reject);
    build(doc);
    doc.end();
  });
}

test('extractPdfPages reconstructs coordinate-aligned tables and preserves page numbers', async () => {
  const pdfPath = await createTempPdf((doc) => {
    doc.fontSize(14).text('Page One Summary', 50, 50);
    doc.addPage();
    doc.fontSize(11).text('Region', 50, 90).text('Q1', 220, 90).text('Q2', 360, 90);
    doc.text('EMEA', 50, 114).text('$2.8M', 220, 114).text('$3.4M', 360, 114);
  });

  try {
    const pages = await extractPdfPages(pdfPath);
    assert.equal(pages.length, 2);
    assert.equal(pages[0].pageNumber, 1);
    assert.match(pages[0].text, /Page One Summary/);
    assert.equal(pages[1].pageNumber, 2);
    assert.match(pages[1].text, /\|\s*Region\s*\|\s*Q1\s*\|\s*Q2\s*\|/);
    assert.match(pages[1].text, /\|\s*EMEA\s*\|\s*\$2\.8M\s*\|\s*\$3\.4M\s*\|/);

    const chunks = chunkPages(pages, 1200, 200);
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].pageNumber, 1);
    assert.equal(chunks[1].pageNumber, 2);
  } finally {
    await fs.unlink(pdfPath).catch(() => {});
  }
});
