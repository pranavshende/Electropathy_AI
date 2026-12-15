import axios from 'axios';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { prisma } from '../db/prisma.js';
import { piiRedactionService, KnownPatientPII } from './piiRedactionService.js';

dotenv.config();

export interface GeminiMessage {
  role: 'user' | 'model' | 'system';
  content: string;
}

export interface GeminiTokenUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  cacheHit: boolean;
}

export interface GeminiResponse {
  text: string;
  model: string;
  latencyMs: number;
  usage: GeminiTokenUsage;
}

interface DailyBudgetBucket {
  dateKey: string;
  tokensUsed: number;
  requests: number;
}

const MODEL_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
  'gemini-3.5-flash': { input: 0.3, output: 2.5 },
  'gemini-3.5-flash-lite': { input: 0.1, output: 0.4 },
  'gemini-flash-latest': { input: 0.3, output: 2.5 },
  'gemini-2.5-pro': { input: 1.25, output: 10.0 },
};

function estimateRequestCostUsd(model: string, promptTokens: number, outputTokens: number, cacheHit: boolean): number {
  if (cacheHit) return 0;
  const pricing = MODEL_PRICING_PER_1M[model] || MODEL_PRICING_PER_1M['gemini-2.5-flash']!;
  return Number((((promptTokens * pricing.input) + (outputTokens * pricing.output)) / 1_000_000).toFixed(6));
}
interface CacheEntry {
  response: GeminiResponse;
  expiresAt: number;
}

class GeminiService {
  // Zero-PHI cache strictly for general-knowledge / educational queries (NEVER patient-specific queries)
  private generalKnowledgeCache: Map<string, CacheEntry> = new Map();
  private inFlightDedupe: Map<string, Promise<GeminiResponse>> = new Map();

  invalidateGeneralCache(): void {
    this.generalKnowledgeCache.clear();
  }
  private doctorDailyBudgets: Map<string, DailyBudgetBucket> = new Map();
  private readonly MAX_DOCTOR_DAILY_TOKENS = Number(process.env.MAX_DOCTOR_DAILY_TOKENS || 250_000);
  private readonly CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
  private readonly MAX_CACHE_ENTRIES = 200;

  private getApiKey(): string {
    const key = (process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY || '').trim();
    if (!key) {
      throw new Error('GEMINI_API_KEY is not configured in server environment.');
    }
    return key;
  }

  isConfigured(): boolean {
    const key = (process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY || '').trim();
    return key.length > 0;
  }

  sanitizeInput(input: string): string {
    if (!input || typeof input !== 'string') return '';
    return input
      .replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g, '')
      .trim()
      .slice(0, 6000); // Hard upper bound against excessive token-consumption attacks
  }

  private checkAndReserveBudget(doctorId?: string, estimatedInputTokens = 0): void {
    if (!doctorId) return;
    const today = new Date().toISOString().slice(0, 10);
    const bucket = this.doctorDailyBudgets.get(doctorId);
    if (!bucket || bucket.dateKey !== today) {
      this.doctorDailyBudgets.set(doctorId, { dateKey: today, tokensUsed: 0, requests: 0 });
      return;
    }
    if (bucket.tokensUsed + estimatedInputTokens > this.MAX_DOCTOR_DAILY_TOKENS) {
      throw new Error(`Daily AI token budget (${this.MAX_DOCTOR_DAILY_TOKENS}) exceeded for this practitioner account.`);
    }
  }

  private recordTokenUsage(doctorId: string | undefined, totalTokens: number): void {
    if (!doctorId) return;
    const today = new Date().toISOString().slice(0, 10);
    const bucket = this.doctorDailyBudgets.get(doctorId) || { dateKey: today, tokensUsed: 0, requests: 0 };
    if (bucket.dateKey !== today) {
      bucket.dateKey = today;
      bucket.tokensUsed = 0;
      bucket.requests = 0;
    }
    bucket.tokensUsed += totalTokens;
    bucket.requests += 1;
    this.doctorDailyBudgets.set(doctorId, bucket);
  }

  getDoctorTokenUsage(doctorId: string): { dateKey: string; tokensUsed: number; requests: number; limit: number } {
    const today = new Date().toISOString().slice(0, 10);
    const bucket = this.doctorDailyBudgets.get(doctorId);
    if (!bucket || bucket.dateKey !== today) {
      return { dateKey: today, tokensUsed: 0, requests: 0, limit: this.MAX_DOCTOR_DAILY_TOKENS };
    }
    return { ...bucket, limit: this.MAX_DOCTOR_DAILY_TOKENS };
  }

  /**
   * Call Gemini Generative Language API with mandatory PII redaction gate, token telemetry & budget enforcement
   */
  async generateText(
    prompt: string,
    systemInstruction?: string,
    options?: {
      temperature?: number;
      maxOutputTokens?: number;
      candidateCount?: number;
      model?: string;
      responseMimeType?: 'text/plain' | 'application/json';
      knownPii?: KnownPatientPII;
      doctorId?: string;
      allowZeroPhiCache?: boolean;
      ragTelemetry?: Record<string, any>;
    }
  ): Promise<GeminiResponse> {
    const apiKey = this.getApiKey();
    const startTime = Date.now();
    const primaryModel = options?.model || 'gemini-2.5-flash';
    const fallbackModels = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

    // Mandatory PII redaction before leaving backend boundary
    const safePrompt = piiRedactionService.redact(prompt, options?.knownPii);
    const safeSystem = systemInstruction
      ? piiRedactionService.redact(systemInstruction, options?.knownPii)
      : undefined;

    const estPromptTokens = Math.ceil((safePrompt.length + (safeSystem?.length || 0)) / 4);
    this.checkAndReserveBudget(options?.doctorId, estPromptTokens);

    // Strictly only cache when caller explicitly opts in AND zero patient PII exists
    const canUseCache = Boolean(options?.allowZeroPhiCache && !options?.knownPii);
    const cacheKey = canUseCache
      ? crypto
          .createHash('sha256')
          .update(`${primaryModel}|${options?.responseMimeType || 'text'}|${safeSystem || ''}|${safePrompt}`)
          .digest('hex')
      : null;

    if (cacheKey) {
      const cached = this.generalKnowledgeCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return {
          ...cached.response,
          latencyMs: Date.now() - startTime,
          usage: {
            ...cached.response.usage,
            cacheHit: true,
          },
        };
      }
      const pending = this.inFlightDedupe.get(cacheKey);
      if (pending) {
        return pending;
      }
    }

    const executeRequest = async (): Promise<GeminiResponse> => {
      const generationConfig: any = {
        temperature: options?.temperature !== undefined ? options.temperature : 0.2,
        maxOutputTokens: options?.maxOutputTokens || 2048,
      };
      if (options?.responseMimeType) {
        generationConfig.responseMimeType = options.responseMimeType;
      }

      const payload: any = {
        contents: [
          {
            role: 'user',
            parts: [{ text: safePrompt }],
          },
        ],
        generationConfig,
      };

      if (safeSystem) {
        payload.systemInstruction = {
          parts: [{ text: safeSystem }],
        };
      }

      const modelsToTry = options?.model
        ? [options.model, ...fallbackModels.filter((m) => m !== options.model)]
        : [primaryModel, ...fallbackModels];
      let lastError: any = null;

      for (const model of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
          const response = await axios.post(url, payload, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 25000,
          });

          const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!text) {
            throw new Error('Received empty response from Gemini model candidate');
          }

          const meta = response.data?.usageMetadata || {};
          const promptTokens = Number(meta.promptTokenCount ?? estPromptTokens);
          const outputTokens = Number(meta.candidatesTokenCount ?? Math.ceil(text.length / 4));
          const totalTokens = Number(meta.totalTokenCount ?? promptTokens + outputTokens);

          this.recordTokenUsage(options?.doctorId, totalTokens);

          if (options?.doctorId) {
            prisma.aITelemetryLog
              .create({
                data: {
                  doctorId: options.doctorId,
                  mode: options?.responseMimeType === 'application/json' ? 'patient_consultation' : 'general_knowledge',
                  model,
                  promptTokens,
                  outputTokens,
                  totalTokens,
                  cachedTokens: Number(meta.cachedContentTokenCount ?? 0),
                  latencyMs: Date.now() - startTime,
                  estimatedCostUsd: estimateRequestCostUsd(model, promptTokens, outputTokens, false),
                  cacheHit: false,
                  aborted: false,
                  ...(options.ragTelemetry ? { ragTelemetry: options.ragTelemetry } : {}),
                },
              })
              .catch(() => {});
          }

          const result: GeminiResponse = {
            text,
            model,
            latencyMs: Date.now() - startTime,
            usage: {
              promptTokens,
              outputTokens,
              totalTokens,
              cacheHit: false,
            },
          };

          if (cacheKey) {
            if (this.generalKnowledgeCache.size >= this.MAX_CACHE_ENTRIES) {
              const oldestKey = this.generalKnowledgeCache.keys().next().value;
              if (oldestKey) this.generalKnowledgeCache.delete(oldestKey);
            }
            this.generalKnowledgeCache.set(cacheKey, {
              response: result,
              expiresAt: Date.now() + this.CACHE_TTL_MS,
            });
          }

          return result;
        } catch (err: any) {
          lastError = err;
          const status = err.response?.status;
          const msg = err.response?.data?.error?.message || err.message;
          console.warn(`[GEMINI SERVICE] Attempt with ${model} failed (${status || 'Network/Timeout'}): ${msg}`);
        }
      }

      const errorMessage =
        lastError?.response?.data?.error?.message || lastError?.message || 'Gemini API communication failure';
      console.error('[GEMINI SERVICE ERROR]', errorMessage);
      throw new Error(`AI Service currently unavailable: ${errorMessage}`);
    };

    if (cacheKey) {
      const promise = executeRequest().finally(() => this.inFlightDedupe.delete(cacheKey));
      this.inFlightDedupe.set(cacheKey, promise);
      return promise;
    }

    return executeRequest();
  }

  async generateStructuredJson<T>(
    prompt: string,
    systemInstruction: string,
    knownPii?: KnownPatientPII,
    options?: { doctorId?: string; maxOutputTokens?: number; model?: string; ragTelemetry?: Record<string, any> }
  ): Promise<{ data: T; model: string; latencyMs: number; usage?: GeminiTokenUsage }> {
    const res = await this.generateText(prompt, systemInstruction, {
      temperature: 0.15,
      maxOutputTokens: options?.maxOutputTokens || 2048,
      responseMimeType: 'application/json',
      knownPii,
      doctorId: options?.doctorId,
      model: options?.model,
      ragTelemetry: options?.ragTelemetry,
    });

    const cleaned = res.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as T;
    return {
      data: parsed,
      model: res.model,
      latencyMs: res.latencyMs,
      usage: res.usage,
    };
  }

  /**
   * True SSE Token Streaming against Gemini streamGenerateContent with AbortSignal propagation & TTFT measurement.
   */
  async streamText(
    prompt: string,
    systemInstruction: string,
    callbacks: {
      onToken: (chunk: string) => void;
      signal?: AbortSignal;
    },
    options?: {
      temperature?: number;
      maxOutputTokens?: number;
      model?: string;
      knownPii?: KnownPatientPII;
      doctorId?: string;
      allowZeroPhiCache?: boolean;
      ragTelemetry?: Record<string, any>;
    }
  ): Promise<GeminiResponse & { ttftMs: number; aborted: boolean }> {
    const apiKey = this.getApiKey();
    const startTime = Date.now();
    let ttftMs = 0;
    const primaryModel = options?.model || 'gemini-2.5-flash';
    const fallbackModels = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

    const safePrompt = piiRedactionService.redact(prompt, options?.knownPii);
    const safeSystem = piiRedactionService.redact(systemInstruction, options?.knownPii);
    const estPromptTokens = Math.ceil((safePrompt.length + safeSystem.length) / 4);
    this.checkAndReserveBudget(options?.doctorId, estPromptTokens);

    const canUseCache = Boolean(options?.allowZeroPhiCache && !options?.knownPii);
    const cacheKey = canUseCache
      ? crypto.createHash('sha256').update(`${primaryModel}|stream|${safeSystem}|${safePrompt}`).digest('hex')
      : null;

    if (cacheKey) {
      const cached = this.generalKnowledgeCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        // Emit cached tokens cleanly in word chunks for instant responsive UX
        const parts = cached.response.text.match(/.{1,64}(\s|$)/g) || [cached.response.text];
        for (const p of parts) {
          if (callbacks.signal?.aborted) break;
          if (!ttftMs) ttftMs = Math.max(1, Date.now() - startTime);
          callbacks.onToken(p);
        }
        return {
          ...cached.response,
          latencyMs: Date.now() - startTime,
          ttftMs: ttftMs || 1,
          aborted: Boolean(callbacks.signal?.aborted),
          usage: { ...cached.response.usage, cacheHit: true },
        };
      }
    }

    const modelsToTry = [primaryModel, ...fallbackModels.filter((m) => m !== primaryModel)];
    let lastError: any = null;

    for (const model of modelsToTry) {
      if (callbacks.signal?.aborted) {
        return {
          text: '',
          model,
          latencyMs: Date.now() - startTime,
          ttftMs: 0,
          aborted: true,
          usage: { promptTokens: estPromptTokens, outputTokens: 0, totalTokens: estPromptTokens, cacheHit: false },
        };
      }

      const timeoutCtrl = new AbortController();
      const timeoutTimer = setTimeout(() => timeoutCtrl.abort(), 35_000);
      const onParentAbort = () => timeoutCtrl.abort();
      callbacks.signal?.addEventListener('abort', onParentAbort, { once: true });

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: timeoutCtrl.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: safePrompt }] }],
            systemInstruction: { parts: [{ text: safeSystem }] },
            generationConfig: {
              temperature: options?.temperature ?? 0.2,
              maxOutputTokens: options?.maxOutputTokens || 1536,
            },
          }),
        });

        if (!response.ok || !response.body) {
          throw new Error(`Gemini stream failed (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let promptTokens = estPromptTokens;
        let outputTokens = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(jsonStr);
              const chunkText = parsed?.candidates?.[0]?.content?.parts?.[0]?.text || '';
              if (chunkText) {
                if (!ttftMs) ttftMs = Date.now() - startTime;
                fullText += chunkText;
                callbacks.onToken(chunkText);
              }
              if (parsed?.usageMetadata) {
                promptTokens = Number(parsed.usageMetadata.promptTokenCount ?? promptTokens);
                outputTokens = Number(parsed.usageMetadata.candidatesTokenCount ?? Math.ceil(fullText.length / 4));
              }
            } catch {
              // Ignore partial SSE JSON fragments
            }
          }
        }

        const totalTokens = promptTokens + (outputTokens || Math.ceil(fullText.length / 4));
        const outTokens = outputTokens || Math.ceil(fullText.length / 4);
        this.recordTokenUsage(options?.doctorId, totalTokens);

        const result: GeminiResponse = {
          text: fullText,
          model,
          latencyMs: Date.now() - startTime,
          usage: { promptTokens, outputTokens: outTokens, totalTokens, cacheHit: false },
        };

        if (options?.doctorId) {
          prisma.aITelemetryLog
            .create({
              data: {
                doctorId: options.doctorId,
                mode: options?.knownPii ? 'patient_consultation' : 'general_knowledge',
                model,
                promptTokens,
                outputTokens: outTokens,
                totalTokens,
                latencyMs: result.latencyMs,
                ttftMs: ttftMs || result.latencyMs,
                estimatedCostUsd: estimateRequestCostUsd(model, promptTokens, outTokens, false),
                cacheHit: false,
                aborted: Boolean(callbacks.signal?.aborted),
                ...(options.ragTelemetry ? { ragTelemetry: options.ragTelemetry } : {}),
              },
            })
            .catch(() => {});
        }

        if (cacheKey && fullText && !callbacks.signal?.aborted) {
          this.generalKnowledgeCache.set(cacheKey, {
            response: result,
            expiresAt: Date.now() + this.CACHE_TTL_MS,
          });
        }

        return {
          ...result,
          ttftMs: ttftMs || result.latencyMs,
          aborted: Boolean(callbacks.signal?.aborted),
        };
      } catch (err: any) {
        lastError = err;
        if (callbacks.signal?.aborted) {
          return {
            text: '',
            model,
            latencyMs: Date.now() - startTime,
            ttftMs,
            aborted: true,
            usage: { promptTokens: estPromptTokens, outputTokens: 0, totalTokens: estPromptTokens, cacheHit: false },
          };
        }
      } finally {
        clearTimeout(timeoutTimer);
        callbacks.signal?.removeEventListener('abort', onParentAbort);
      }
    }

    throw new Error(`AI Stream unavailable: ${lastError?.message || 'Unknown error'}`);
  }

  /**
   * Multimodal document analysis (PDF/PNG/JPEG/WEBP) with strict PII & anti-injection guardrails.
   */
  async analyzeInlineDocument<T>(params: {
    buffer: Buffer;
    mimeType: string;
    prompt: string;
    systemInstruction: string;
    knownPii?: KnownPatientPII;
    doctorId?: string;
  }): Promise<{ data: T; model: string; latencyMs: number }> {
    const apiKey = this.getApiKey();
    const startTime = Date.now();
    const safePrompt = piiRedactionService.redact(params.prompt, params.knownPii);
    const safeSystem = piiRedactionService.redact(params.systemInstruction, params.knownPii);
    this.checkAndReserveBudget(params.doctorId, 1200);

    const model = 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const response = await axios.post(
      url,
      {
        contents: [
          {
            role: 'user',
            parts: [
              { text: safePrompt },
              {
                inlineData: {
                  mimeType: params.mimeType,
                  data: params.buffer.toString('base64'),
                },
              },
            ],
          },
        ],
        systemInstruction: { parts: [{ text: safeSystem }] },
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
        },
      },
      { timeout: 25_000 }
    );

    const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from document analysis model.');

    const meta = response.data?.usageMetadata || {};
    const promptTokens = Number(meta.promptTokenCount ?? 1000);
    const outputTokens = Number(meta.candidatesTokenCount ?? Math.ceil(text.length / 4));
    this.recordTokenUsage(params.doctorId, promptTokens + outputTokens);

    if (params.doctorId) {
      prisma.aITelemetryLog
        .create({
          data: {
            doctorId: params.doctorId,
            mode: 'report_analysis',
            model,
            promptTokens,
            outputTokens,
            totalTokens: promptTokens + outputTokens,
            latencyMs: Date.now() - startTime,
            estimatedCostUsd: estimateRequestCostUsd(model, promptTokens, outputTokens, false),
            cacheHit: false,
            aborted: false,
          },
        })
        .catch(() => {});
    }

    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return {
      data: JSON.parse(cleaned) as T,
      model,
      latencyMs: Date.now() - startTime,
    };
  }
}

export const geminiService = new GeminiService();
