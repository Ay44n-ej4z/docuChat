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
});

chatRouter.post('/', async (req, res, next) => {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid question' });
      return;
    }

    const userId = req.user!.id;
    const { question } = parsed.data;
    const ai = getAIProvider();

    const queryEmbedding = await ai.embedQuery(question);

    const searchResult = await pool.query<{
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
      [userId, pgvector.toSql(queryEmbedding)]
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

    if (passedChunks.length === 0) {
      res.json({
        answer: DONT_KNOW_ANSWER,
        citations: [],
      });
      return;
    }

    const grounded = await ai.generateGroundedAnswer(question, passedChunks);
    res.json(grounded);
  } catch (err) {
    next(err);
  }
});
