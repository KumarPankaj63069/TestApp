import crypto from 'crypto';
import express from 'express';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  extractQuestionsFromPdfBuffer,
  type PdfExtractionResult,
} from './server/pdfExtractor';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES },
});

interface ExtractionJob {
  id: string;
  status: 'processing' | 'completed' | 'failed';
  stage: string;
  result?: PdfExtractionResult;
  error?: string;
  createdAt: number;
}

const extractionJobs = new Map<string, ExtractionJob>();

function cleanupOldJobs() {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, job] of extractionJobs.entries()) {
    if (job.createdAt < cutoff) {
      extractionJobs.delete(id);
    }
  }
}

function formatExtractionError(error: unknown): { status: number; message: string } {
  let message =
    error instanceof Error ? error.message : 'Failed to extract questions from PDF.';
  try {
    const parsedErr = JSON.parse(message) as { error?: { message?: string; code?: number } };
    if (parsedErr?.error?.message) {
      message = parsedErr.error.message;
    }
  } catch {
    // Keep plain string message
  }
  const status =
    message.includes('GEMINI_API_KEY') ||
    message.includes('high demand') ||
    message.includes('UNAVAILABLE')
      ? 503
      : 500;
  return { status, message };
}

function validateUploadedPdf(req: express.Request): {
  ok: true;
  file: Express.Multer.File;
  subjectName: string;
  paperName: string;
} | { ok: false; status: number; error: string } {
  const file = req.file;
  if (!file) {
    return { ok: false, status: 400, error: 'No PDF file was uploaded.' };
  }

  const isPdfMime =
    file.mimetype === 'application/pdf' ||
    file.originalname.toLowerCase().endsWith('.pdf');
  const hasPdfHeader =
    file.buffer.length >= 5 &&
    file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';

  if (!isPdfMime || !hasPdfHeader) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid file format. Please upload a valid PDF document.',
    };
  }

  const subjectName =
    typeof req.body?.subjectName === 'string' ? req.body.subjectName.slice(0, 80) : '';
  const paperName =
    typeof req.body?.paperName === 'string'
      ? req.body.paperName.slice(0, 120)
      : file.originalname;

  return { ok: true, file, subjectName, paperName };
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Asynchronous job start (prevents reverse-proxy 504 gateway timeouts on long multi-page/OCR PDFs)
  app.post('/api/extract-pdf/start', upload.single('pdf'), (req, res) => {
    cleanupOldJobs();
    const validation = validateUploadedPdf(req);
    if (!validation.ok) {
      res.status(validation.status).json({ error: validation.error });
      return;
    }

    const jobId = crypto.randomUUID();
    const job: ExtractionJob = {
      id: jobId,
      status: 'processing',
      stage: 'PDF uploaded. Preparing extraction...',
      createdAt: Date.now(),
    };
    extractionJobs.set(jobId, job);

    void extractQuestionsFromPdfBuffer(
      validation.file.buffer,
      validation.subjectName,
      validation.paperName,
      (stage) => {
        const current = extractionJobs.get(jobId);
        if (current && current.status === 'processing') {
          current.stage = stage;
        }
      }
    )
      .then((result) => {
        const current = extractionJobs.get(jobId);
        if (current) {
          current.status = 'completed';
          current.stage = `Extracted ${result.extractedCount} questions.`;
          current.result = result;
        }
      })
      .catch((err) => {
        console.error('Background PDF extraction failed:', err);
        const formatted = formatExtractionError(err);
        const current = extractionJobs.get(jobId);
        if (current) {
          current.status = 'failed';
          current.error = formatted.message;
        }
      });

    res.status(202).json({ jobId, status: 'processing', stage: job.stage });
  });

  // Poll extraction job status
  app.get('/api/extract-pdf/status/:jobId', (req, res) => {
    const job = extractionJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Extraction job not found or expired.' });
      return;
    }
    res.json({
      jobId: job.id,
      status: job.status,
      stage: job.stage,
      result: job.result ?? null,
      error: job.error ?? null,
    });
  });

  // Synchronous endpoint kept for direct API clients
  app.post('/api/extract-pdf', upload.single('pdf'), async (req, res) => {
    const validation = validateUploadedPdf(req);
    if (!validation.ok) {
      res.status(validation.status).json({ error: validation.error });
      return;
    }

    try {
      const result = await extractQuestionsFromPdfBuffer(
        validation.file.buffer,
        validation.subjectName,
        validation.paperName
      );
      res.json(result);
    } catch (error) {
      console.error('PDF extraction failed:', error);
      const formatted = formatExtractionError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Multer error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'PDF file exceeds the 50 MB size limit.' });
          return;
        }
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EXAMIFY server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
