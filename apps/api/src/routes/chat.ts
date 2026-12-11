import { Router } from 'express';
import pgvector from 'pgvector';
import { z } from 'zod';
import { config } from '../config.js';
import { pool } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { DONT_KNOW_ANSWER, getAIProvider, type RetrievedChunk } from '../services/ai.js';

export const chatRouter = Router();
chatRouter.use(requireAuth);

const chatSchema = z.object({
  question: z.string().trim().min(1, 'Question is required').max(2000),
  documentName: z.string().trim().min(1).max(255).optional(),
});

chatRouter.get('/history', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const documentName =
      typeof req.query.documentName === 'string' && req.query.documentName.trim()
        ? req.query.documentName.trim()
        : null;

    const result = documentName
      ? await pool.query<{
          id: string;
          role: 'user' | 'assistant';
          text: string;
          citations: unknown;
          created_at: string;
        }>(
          `SELECT id, role, text, citations, created_at
           FROM chat_messages
           WHERE user_id = $1 AND document_name = $2
           ORDER BY created_at ASC
           LIMIT 200`,
          [userId, documentName]
        )
      : await pool.query<{
          id: string;
          role: 'user' | 'assistant';
          text: string;
          citations: unknown;
          created_at: string;
        }>(
          `SELECT id, role, text, citations, created_at
           FROM chat_messages
           WHERE user_id = $1 AND document_name IS NULL
           ORDER BY created_at ASC
           LIMIT 200`,
          [userId]
        );

    res.json({ messages: result.rows });
  } catch (err) {
    next(err);
  }
});

chatRouter.delete('/history', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const documentName =
      typeof req.query.documentName === 'string' && req.query.documentName.trim()
        ? req.query.documentName.trim()
        : null;

    if (documentName) {
      await pool.query(
        'DELETE FROM chat_messages WHERE user_id = $1 AND document_name = $2',
        [userId, documentName]
      );
    } else {
      await pool.query(
        'DELETE FROM chat_messages WHERE user_id = $1 AND document_name IS NULL',
        [userId]
      );
    }
    res.json({ cleared: true });
  } catch (err) {
    next(err);
  }
});

chatRouter.post('/', async (req, res, next) => {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid question' });
      return;
    }

    const userId = req.user!.id;
    const { question, documentName } = parsed.data;
    const ai = getAIProvider();

    const queryEmbedding = await ai.embedQuery(question);
    const vectorSql = pgvector.toSql(queryEmbedding);

    const searchResult = documentName
      ? await pool.query<{
          id: string;
          document_id: string;
          document_name: string;
          page_number: number;
          content: string;
          similarity: number;
        }>(
          `SELECT c.id,
                  c.document_id,
                  d.filename AS document_name,
                  c.page_number,
                  c.content,
                  1 - (c.embedding <=> $2::vector) AS similarity
           FROM document_chunks c
           JOIN documents d ON d.id = c.document_id
           WHERE c.user_id = $1
             AND d.user_id = $1
             AND d.is_active = TRUE
             AND d.filename = $3
           ORDER BY c.embedding <=> $2::vector ASC
           LIMIT 8`,
          [userId, vectorSql, documentName]
        )
      : await pool.query<{
          id: string;
          document_id: string;
          document_name: string;
          page_number: number;
          content: string;
          similarity: number;
        }>(
          `SELECT c.id,
                  c.document_id,
                  d.filename AS document_name,
                  c.page_number,
                  c.content,
                  1 - (c.embedding <=> $2::vector) AS similarity
           FROM document_chunks c
           JOIN documents d ON d.id = c.document_id
           WHERE c.user_id = $1
             AND d.user_id = $1
             AND d.is_active = TRUE
           ORDER BY c.embedding <=> $2::vector ASC
           LIMIT 8`,
          [userId, vectorSql]
        );

    const passedChunks: RetrievedChunk[] = searchResult.rows
      .filter((row) => Number(row.similarity) >= config.similarityThreshold)
      .map((row) => ({
        id: row.id,
        documentId: row.document_id,
        documentName: row.document_name,
        pageNumber: row.page_number,
        content: row.content,
        similarity: Number(row.similarity),
      }));

    const grounded =
      passedChunks.length === 0
        ? { answer: DONT_KNOW_ANSWER, citations: [] }
        : await ai.generateGroundedAnswer(question, passedChunks);

    await pool.query(
      `INSERT INTO chat_messages (user_id, document_name, role, text, citations)
       VALUES ($1, $2, 'user', $3, '[]'::jsonb),
              ($1, $2, 'assistant', $4, $5::jsonb)`,
      [userId, documentName ?? null, question, grounded.answer, JSON.stringify(grounded.citations)]
    );

    res.json(grounded);
  } catch (err) {
    next(err);
  }
});
