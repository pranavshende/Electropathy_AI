import axios from 'axios';
import dotenv from 'dotenv';
import { piiRedactionService, KnownPatientPII } from './piiRedactionService.js';

dotenv.config();

export interface GeminiMessage {
  role: 'user' | 'model' | 'system';
  content: string;
}

export interface GeminiResponse {
  text: string;
  model: string;
  latencyMs: number;
}

class GeminiService {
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
      .trim();
  }

  /**
   * Call Gemini Generative Language API with mandatory PII redaction gate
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
    }
  ): Promise<GeminiResponse> {
    const apiKey = this.getApiKey();
    const startTime = Date.now();
    const primaryModel = options?.model || 'gemini-2.5-flash';
    const fallbackModels = ['gemini-2.0-flash', 'gemini-robotics-er-2-preview'];

    // Mandatory PII redaction before leaving backend boundary
    const safePrompt = piiRedactionService.redact(prompt, options?.knownPii);
    const safeSystem = systemInstruction
      ? piiRedactionService.redact(systemInstruction, options?.knownPii)
      : undefined;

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
          timeout: 12000,
        });

        const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          throw new Error('Received empty response from Gemini model candidate');
        }

        return {
          text,
          model,
          latencyMs: Date.now() - startTime,
        };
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
  }

  async generateStructuredJson<T>(
    prompt: string,
    systemInstruction: string,
    knownPii?: KnownPatientPII
  ): Promise<{ data: T; model: string; latencyMs: number }> {
    const res = await this.generateText(prompt, systemInstruction, {
      temperature: 0.15,
      maxOutputTokens: 3072,
      responseMimeType: 'application/json',
      knownPii,
    });

    const cleaned = res.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as T;
    return {
      data: parsed,
      model: res.model,
      latencyMs: res.latencyMs,
    };
  }
}

export const geminiService = new GeminiService();
