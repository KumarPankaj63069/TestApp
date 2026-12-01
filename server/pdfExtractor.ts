import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface ExtractedQuestionItem {
  questionNumber: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: 'A' | 'B' | 'C' | 'D' | '';
  explanation: string;
  answerConfidence: 'high' | 'uncertain';
  needsReview: boolean;
  reviewReason: string;
}

export interface PdfExtractionResult {
  numPages: number;
  isScanned: boolean;
  hasAnswerKey: boolean;
  expectedQuestionCount: number;
  extractedCount: number;
  needsReviewCount: number;
  warnings: string[];
  questions: ExtractedQuestionItem[];
}

interface RawPdfInspection {
  numPages: number;
  fullText: string;
  isScanned: boolean;
  detectedMaxQuestionNumber: number;
  detectedQuestionNumbers: number[];
}

async function inspectPdfBuffer(buffer: Buffer): Promise<RawPdfInspection & { isCleanUnicode: boolean }> {
  try {
    const uint8 = new Uint8Array(buffer);
    const loadingTask = pdfjsLib.getDocument({
      data: uint8,
      useSystemFonts: true,
      disableFontFace: true,
    });

    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= numPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const chunks: string[] = [];
      for (const item of content.items) {
        if ('str' in item) {
          chunks.push(item.str);
          chunks.push(item.hasEOL ? '\n' : ' ');
        }
      }
      pageTexts.push(`--- PAGE ${pageNum} ---\n${chunks.join('').replace(/[ \t]+\n/g, '\n').trim()}`);
    }

    const fullText = pageTexts.join('\n\n');
    const bodyOnly = fullText.replace(/---\s*PAGE\s*\d+\s*---/g, '').trim();
    const trimmedChars = bodyOnly.length;
    const isScanned = trimmedChars < Math.max(40, numPages * 30);

    // Check if digital text uses clean Unicode (Devanagari or normal ASCII words) rather than legacy font-hack glyphs
    const devanagariCount = (bodyOnly.match(/[\u0900-\u097F]/g) || []).length;
    const weirdSymbolCount = (bodyOnly.match(/[\\^_`~|{}\[\]@#$%*]/g) || []).length;
    const isCleanUnicode =
      !isScanned &&
      (devanagariCount > 20 || weirdSymbolCount / Math.max(1, trimmedChars) < 0.03);

    // Detect question numbers across digital text (supports English and Hindi patterns)
    const numberSet = new Set<number>();
    const qRegex =
      /(?:^|\s)(?:Q\.?\s*|Question\s+|Ques\.?\s*|प्र\.?\s*|प्रश्न\s*)?(\d{1,3})\s*(?:[.)\]:\-]|(?=\s))/gim;
    let match: RegExpExecArray | null;
    while ((match = qRegex.exec(fullText)) !== null) {
      const num = Number(match[1]);
      if (num >= 1 && num <= 250) {
        numberSet.add(num);
      }
    }

    const sortedNums = Array.from(numberSet).sort((a, b) => a - b);
    let maxSequential = 0;
    for (let n = 1; n <= 250; n += 1) {
      if (numberSet.has(n)) {
        maxSequential = n;
      } else if (n > maxSequential + 3) {
        break;
      }
    }

    return {
      numPages,
      fullText,
      isScanned,
      isCleanUnicode,
      detectedMaxQuestionNumber: maxSequential,
      detectedQuestionNumbers: sortedNums.filter((n) => n <= Math.max(maxSequential, 200)),
    };
  } catch (err) {
    console.warn('PDF text pre-inspection failed, falling back to direct Gemini PDF OCR:', err);
    return {
      numPages: 1,
      fullText: '',
      isScanned: true,
      isCleanUnicode: false,
      detectedMaxQuestionNumber: 0,
      detectedQuestionNumbers: [],
    };
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const extractionResponseSchema = {
  type: Type.OBJECT,
  properties: {
    expectedQuestionCount: {
      type: Type.INTEGER,
      description:
        'Total number of questions present in the PDF paper (e.g. 50 if numbered 1 to 50).',
    },
    hasAnswerKey: {
      type: Type.BOOLEAN,
      description:
        'True if an answer key or marked correct answers are explicitly present in the PDF.',
    },
    answerKeyNotes: {
      type: Type.STRING,
      description:
        'Brief note about where the answer key was located or if answers are missing/uncertain.',
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionNumber: { type: Type.INTEGER },
          questionText: { type: Type.STRING },
          optionA: { type: Type.STRING },
          optionB: { type: Type.STRING },
          optionC: { type: Type.STRING },
          optionD: { type: Type.STRING },
          correctAnswer: {
            type: Type.STRING,
            description:
              'Exactly A, B, C, or D from the PDF answer key. Leave empty string "" if missing or uncertain. NEVER guess.',
          },
          explanation: {
            type: Type.STRING,
            description: 'Explanation only if explicitly present in the PDF; otherwise empty string.',
          },
          answerConfidence: {
            type: Type.STRING,
            description: 'Either "high" or "uncertain".',
          },
          needsReview: { type: Type.BOOLEAN },
          reviewReason: { type: Type.STRING },
        },
        required: [
          'questionNumber',
          'questionText',
          'optionA',
          'optionB',
          'optionC',
          'optionD',
          'correctAnswer',
          'explanation',
          'answerConfidence',
          'needsReview',
          'reviewReason',
        ],
      },
    },
  },
  required: ['expectedQuestionCount', 'hasAnswerKey', 'answerKeyNotes', 'questions'],
};

function normalizeQuestion(raw: Partial<ExtractedQuestionItem>, fallbackNum: number): ExtractedQuestionItem {
  const questionNumber =
    typeof raw.questionNumber === 'number' && raw.questionNumber > 0
      ? Math.round(raw.questionNumber)
      : fallbackNum;
  const questionText = String(raw.questionText ?? '').trim();
  const optionA = String(raw.optionA ?? '').trim();
  const optionB = String(raw.optionB ?? '').trim();
  const optionC = String(raw.optionC ?? '').trim();
  const optionD = String(raw.optionD ?? '').trim();
  const upperAns = String(raw.correctAnswer ?? '').trim().toUpperCase();
  const validAns: 'A' | 'B' | 'C' | 'D' | '' =
    upperAns === 'A' || upperAns === 'B' || upperAns === 'C' || upperAns === 'D'
      ? upperAns
      : '';

  const missingOpts = !optionA || !optionB || !optionC || !optionD;
  const missingAns = !validAns;
  const isUncertain = raw.answerConfidence === 'uncertain' || missingAns;
  const needsReview = Boolean(raw.needsReview) || missingOpts || missingAns || !questionText;

  const reasons: string[] = [];
  if (raw.reviewReason && String(raw.reviewReason).trim()) {
    reasons.push(String(raw.reviewReason).trim());
  }
  if (!questionText) reasons.push('Question text is missing');
  if (missingOpts) reasons.push('One or more options (A-D) could not be extracted');
  if (missingAns) reasons.push('Correct answer not found or uncertain in PDF');

  return {
    questionNumber,
    questionText,
    optionA,
    optionB,
    optionC,
    optionD,
    correctAnswer: validAns,
    explanation: String(raw.explanation ?? '').trim(),
    answerConfidence: isUncertain ? 'uncertain' : 'high',
    needsReview,
    reviewReason: Array.from(new Set(reasons)).join('; '),
  };
}

function parseGeminiJsonSafe<T>(rawText: string | undefined): T {
  let cleaned = (rawText ?? '{}').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  return JSON.parse(cleaned) as T;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }>,
  systemInstruction: string
) {
  const modelsToTry: Array<{
    model: string;
    thinkingLevel?: ThinkingLevel;
    attempts: number;
    timeoutMs: number;
  }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, attempts: 1, timeoutMs: 25000 },
    { model: 'gemini-3.1-flash-lite', attempts: 2, timeoutMs: 45000 },
  ];

  let lastError: unknown;

  for (const target of modelsToTry) {
    for (let attempt = 1; attempt <= target.attempts; attempt += 1) {
      try {
        return await withTimeout(
          ai.models.generateContent({
            model: target.model,
            contents: { parts },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: extractionResponseSchema,
              ...(target.thinkingLevel
                ? { thinkingConfig: { thinkingLevel: target.thinkingLevel } }
                : {}),
            },
          }),
          target.timeoutMs,
          target.model
        );
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('DEADLINE_EXCEEDED') ||
          msg.includes('timed out');
        if (!isTransient) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      }
    }
  }

  throw lastError;
}

export async function extractQuestionsFromPdfBuffer(
  buffer: Buffer,
  subjectName: string,
  paperName: string,
  onProgress?: (stage: string) => void
): Promise<PdfExtractionResult> {
  onProgress?.('Inspecting PDF pages and text layer...');
  const inspection = await inspectPdfBuffer(buffer);
  const ai = getGeminiClient();

  const useTextFastPath =
    !inspection.isScanned &&
    inspection.isCleanUnicode &&
    inspection.fullText.length > 100;

  onProgress?.(
    inspection.isScanned
      ? `Running OCR across ${inspection.numPages} scanned page${inspection.numPages === 1 ? '' : 's'}...`
      : `Extracting questions & answer key from ${inspection.numPages} page${inspection.numPages === 1 ? '' : 's'}...`
  );

  const pdfBase64 = useTextFastPath ? '' : buffer.toString('base64');
  const systemInstruction = `You are a meticulous bilingual (Hindi and English) exam paper parser.
Your job is to extract EVERY SINGLE multiple-choice question from the attached PDF question paper without skipping any question, without inventing questions or options, and without ever guessing correct answers.

STRICT RULES:
1. Extract ALL questions across ALL pages from start to end (e.g., if there are 50 questions, return all 50). Handle questions or options split across page boundaries cleanly.
2. Preserve the EXACT original wording in Hindi (Devanagari Unicode) and/or English. Do not translate or paraphrase.
3. For each question, extract:
   - questionNumber (original integer number from the paper)
   - questionText (complete question stem without the leading number prefix)
   - optionA, optionB, optionC, optionD (complete option texts without the "A.", "B.", "C.", "D." prefix)
   - correctAnswer: ONLY "A", "B", "C", or "D" if explicitly given in the answer key (after questions or in a separate answer-key table/section at the end of the PDF). If the answer key is missing or ambiguous for a question, set correctAnswer to "" and answerConfidence to "uncertain" and needsReview to true. NEVER invent or randomly guess an answer.
   - explanation: ONLY if an explanation/solution is explicitly included in the PDF; otherwise "".
4. If the PDF is scanned/image-based, perform careful OCR across every page. If text is blurry or uncertain, set needsReview: true and explain why in reviewReason.`;

  const promptText = useTextFastPath
    ? `Paper Name: ${paperName || 'Question Paper'}
Subject: ${subjectName || 'General'}
Total Pages: ${inspection.numPages}
Detected highest question number hint: ${inspection.detectedMaxQuestionNumber || 'Unknown'}

Extract ALL questions and match every question with the PDF's answer key from the complete extracted paper text below:

${inspection.fullText}`
    : `Paper Name: ${paperName || 'Question Paper'}
Subject: ${subjectName || 'General'}
Total Pages: ${inspection.numPages}
${inspection.isScanned ? 'NOTE: This appears to be a scanned/image-based PDF. Perform thorough OCR on all pages.' : `Detected highest question number hint in text: ${inspection.detectedMaxQuestionNumber || 'Unknown'}.`}

Extract ALL questions and match every question with the PDF's answer key.`;

  const primaryParts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> =
    useTextFastPath
      ? [{ text: promptText }]
      : [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: pdfBase64,
            },
          },
          { text: promptText },
        ];

  const response = await callGeminiWithRetry(ai, primaryParts, systemInstruction);

  const parsed = parseGeminiJsonSafe<{
    expectedQuestionCount?: number;
    hasAnswerKey?: boolean;
    answerKeyNotes?: string;
    questions?: Partial<ExtractedQuestionItem>[];
  }>(response.text);

  const questionMap = new Map<number, ExtractedQuestionItem>();
  const initialList = Array.isArray(parsed.questions) ? parsed.questions : [];
  initialList.forEach((item, index) => {
    const normalized = normalizeQuestion(item, index + 1);
    questionMap.set(normalized.questionNumber, normalized);
  });

  const expectedCount = Math.max(
    parsed.expectedQuestionCount ?? 0,
    inspection.detectedMaxQuestionNumber,
    questionMap.size
  );

  // Completeness recovery pass if any question numbers from 1..expectedCount are missing
  if (expectedCount > 0 && questionMap.size < expectedCount) {
    const missingNumbers: number[] = [];
    for (let n = 1; n <= expectedCount; n += 1) {
      if (!questionMap.has(n)) missingNumbers.push(n);
    }

    if (missingNumbers.length > 0 && missingNumbers.length <= 60) {
      onProgress?.(`Recovering ${missingNumbers.length} missed question(s)...`);
      try {
        const recoveryParts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> =
          useTextFastPath
            ? [
                {
                  text: `The previous pass missed these specific question numbers from the paper: ${missingNumbers.join(', ')}.
Extract ONLY these missing questions (with options A, B, C, D and their exact answer from the answer key if present). Preserve original Hindi/English text.

${inspection.fullText}`,
                },
              ]
            : [
                {
                  inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBase64,
                  },
                },
                {
                  text: `The previous pass missed these specific question numbers from the PDF: ${missingNumbers.join(', ')}.
Extract ONLY these missing questions (with options A, B, C, D and their exact answer from the answer key if present). Preserve original Hindi/English text.`,
                },
              ];

        const retryResponse = await callGeminiWithRetry(ai, recoveryParts, systemInstruction);

        const retryParsed = parseGeminiJsonSafe<{
          questions?: Partial<ExtractedQuestionItem>[];
        }>(retryResponse.text);
        if (Array.isArray(retryParsed.questions)) {
          retryParsed.questions.forEach((item, idx) => {
            const normalized = normalizeQuestion(
              item,
              missingNumbers[idx] ?? questionMap.size + 1
            );
            if (!questionMap.has(normalized.questionNumber)) {
              questionMap.set(normalized.questionNumber, normalized);
            }
          });
        }
      } catch (retryErr) {
        console.warn('Missing-question recovery pass failed:', retryErr);
      }
    }
  }

  const questions = Array.from(questionMap.values()).sort(
    (a, b) => a.questionNumber - b.questionNumber
  );

  const needsReviewCount = questions.filter((q) => q.needsReview).length;
  const warnings: string[] = [];

  if (inspection.isScanned) {
    warnings.push(
      'This PDF appears to be scanned or image-based. OCR was used; please review extracted Hindi/English text and answers before saving.'
    );
  }
  if (!parsed.hasAnswerKey) {
    warnings.push(
      'No complete answer key was detected in the PDF. Questions without verified answers are marked for manual review.'
    );
  }
  if (expectedCount > 0 && questions.length !== expectedCount) {
    warnings.push(
      `Expected ${expectedCount} questions based on paper numbering, but extracted ${questions.length}. Please review and add any missing questions.`
    );
  }
  if (needsReviewCount > 0) {
    warnings.push(
      `${needsReviewCount} question${needsReviewCount === 1 ? ' requires' : 's require'} manual review (missing options or uncertain answer key).`
    );
  }
  if (parsed.answerKeyNotes && parsed.answerKeyNotes.trim() && needsReviewCount > 0) {
    warnings.push(parsed.answerKeyNotes.trim());
  }

  return {
    numPages: inspection.numPages,
    isScanned: inspection.isScanned,
    hasAnswerKey: Boolean(parsed.hasAnswerKey),
    expectedQuestionCount: expectedCount || questions.length,
    extractedCount: questions.length,
    needsReviewCount,
    warnings: Array.from(new Set(warnings)),
    questions,
  };
}
