import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import pgvector from 'pgvector';
import { config } from '../config.js';
import { pool, withTransaction } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { extractPdfPages, chunkPages } from '../services/pdf.js';
import { getAIProvider } from '../services/ai.js';

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await fs.mkdir(config.uploadDir, { recursive: true });
      cb(null, config.uploadDir);
    } catch (err) {
      cb(err as Error, config.uploadDir);
    }
  },
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname).toLowerCase() === '.pdf' ? '.pdf' : '.pdf';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxFileSizeBytes },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      cb(new Error('Only PDF files are supported'));
      return;
    }
    cb(null, true);
  },
});

documentsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const result = await pool.query(
      `SELECT id, filename, version, is_active, page_count, file_size, status, error_message, created_at
       FROM documents
       WHERE user_id = $1
       ORDER BY is_active DESC, created_at DESC`,
      [userId]
    );
    res.json({ documents: result.rows });
  } catch (err) {
    next(err);
  }
});

documentsRouter.post('/upload', upload.single('file'), async (req, res, next) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'PDF file is required' });
    return;
  }

  const userId = req.user!.id;
  const replaceDocumentId =
    typeof req.body?.replaceDocumentId === 'string' ? req.body.replaceDocumentId.trim() : '';

  try {
    let targetFilename = path.basename(file.originalname);

    if (replaceDocumentId) {
      const existing = await pool.query<{ filename: string }>(
        'SELECT filename FROM documents WHERE id = $1 AND user_id = $2',
        [replaceDocumentId, userId]
      );
      if (existing.rowCount === 0) {
        await safeUnlink(file.path);
        res.status(404).json({ error: 'Document to replace not found' });
        return;
      }
      targetFilename = existing.rows[0].filename;
    }

    const pages = await extractPdfPages(file.path);
    const chunks = chunkPages(pages);
    if (chunks.length === 0) {
      await safeUnlink(file.path);
      res.status(422).json({ error: 'Could not extract any text chunks from PDF' });
      return;
    }

    const ai = getAIProvider();
    const embeddings = await ai.embedTexts(chunks.map((c) => c.content));

    const createdDoc = await withTransaction(async (client) => {
      const verRes = await client.query<{ max_ver: number }>(
        'SELECT COALESCE(MAX(version), 0)::int AS max_ver FROM documents WHERE user_id = $1 AND filename = $2',
        [userId, targetFilename]
      );
      const nextVersion = (verRes.rows[0]?.max_ver ?? 0) + 1;

      await client.query(
        'UPDATE documents SET is_active = FALSE WHERE user_id = $1 AND filename = $2 AND is_active = TRUE',
        [userId, targetFilename]
      );

      const docInsert = await client.query(
        `INSERT INTO documents (user_id, filename, version, is_active, page_count, file_path, file_size, status)
         VALUES ($1, $2, $3, TRUE, $4, $5, $6, 'ready')
         RETURNING id, filename, version, is_active, page_count, file_size, status, created_at`,
        [userId, targetFilename, nextVersion, pages.length, file.path, file.size]
      );
      const doc = docInsert.rows[0];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        await client.query(
          `INSERT INTO document_chunks (document_id, user_id, page_number, chunk_index, content, embedding)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            doc.id,
            userId,
            chunk.pageNumber,
            chunk.chunkIndex,
            chunk.content,
            pgvector.toSql(embeddings[i]),
          ]
        );
      }

      return doc;
    });

    res.status(201).json({ document: createdDoc });
  } catch (err) {
    await safeUnlink(file.path);
    if (err instanceof Error && err.message.includes('Invalid PDF')) {
      res.status(422).json({ error: err.message });
      return;
    }
    if (err instanceof Error && err.message.includes('No extractable text')) {
      res.status(422).json({ error: err.message });
      return;
    }
    next(err);
  }
});

documentsRouter.delete('/:id', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const docId = req.params.id;

    const deleted = await withTransaction(async (client) => {
      const result = await client.query<{ id: string; filename: string; file_path: string }>(
        'DELETE FROM documents WHERE id = $1 AND user_id = $2 RETURNING id, filename, file_path',
        [docId, userId]
      );
      const row = result.rows[0] ?? null;
      if (row) {
        const remaining = await client.query(
          'SELECT 1 FROM documents WHERE user_id = $1 AND filename = $2 LIMIT 1',
          [userId, row.filename]
        );
        if (remaining.rowCount === 0) {
          await client.query(
            'DELETE FROM chat_messages WHERE user_id = $1 AND document_name = $2',
            [userId, row.filename]
          );
        }
      }
      return row;
    });

    if (!deleted) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    await safeUnlink(deleted.file_path);
    res.json({ deleted: true, id: deleted.id });
  } catch (err) {
    next(err);
  }
});

async function safeUnlink(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      console.error('Failed to delete file:', filePath, err);
    }
  }
}
