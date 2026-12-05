export interface KnownPatientPII {
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  patientCode?: string | null;
}

export class PiiRedactionService {
  /**
   * Strips direct patient identifiers (name, phone, email, address, PAT code)
   * before sending clinical context to any external LLM API.
   */
  redact(text: string, known?: KnownPatientPII): string {
    if (!text) return '';
    let sanitized = text;

    // 1. Strip exact known patient identifiers first
    if (known?.fullName) {
      const full = known.fullName.trim();
      if (full.length >= 2) {
        sanitized = sanitized.replace(new RegExp(this.escapeRegex(full), 'gi'), '[PATIENT_REF]');
      }
      for (const token of full.split(/\s+/)) {
        if (token.length >= 3 && !['mrs', 'shri', 'smt', 'kumari'].includes(token.toLowerCase())) {
          sanitized = sanitized.replace(new RegExp(`\\b${this.escapeRegex(token)}\\b`, 'gi'), '[PATIENT_REF]');
        }
      }
    }

    if (known?.phone) {
      const digits = known.phone.replace(/\D/g, '');
      if (digits.length >= 10) {
        const last10 = digits.slice(-10);
        sanitized = sanitized.replace(new RegExp(this.escapeRegex(known.phone), 'g'), '[REDACTED_PHONE]');
        sanitized = sanitized.replace(new RegExp(`(?:\\+?91[\\s-]?)?${last10}`, 'g'), '[REDACTED_PHONE]');
      }
    }

    if (known?.email) {
      sanitized = sanitized.replace(new RegExp(this.escapeRegex(known.email.trim()), 'gi'), '[REDACTED_EMAIL]');
    }

    if (known?.address && known.address.trim().length >= 4) {
      sanitized = sanitized.replace(
        new RegExp(this.escapeRegex(known.address.trim()), 'gi'),
        '[REDACTED_ADDRESS]'
      );
    }

    if (known?.patientCode) {
      sanitized = sanitized.replace(new RegExp(this.escapeRegex(known.patientCode), 'gi'), '[PATIENT_REF]');
    }

    // 2. Generic regex scrubbers for any remaining phone numbers, emails, or PAT codes
    sanitized = sanitized
      .replace(/\bPAT-\d{4}-\d{4}\b/gi, '[PATIENT_REF]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
      .replace(/(?:\+?91[\s-]?)?\b[6-9]\d{9}\b/g, '[REDACTED_PHONE]');

    return sanitized;
  }

  /**
   * Assertion helper used by security/isolation tests to confirm zero PII leakage.
   */
  containsKnownPii(payload: string, known: KnownPatientPII): boolean {
    const lower = payload.toLowerCase();
    if (known.fullName && known.fullName.trim().length >= 3 && lower.includes(known.fullName.trim().toLowerCase())) {
      return true;
    }
    if (known.phone) {
      const last10 = known.phone.replace(/\D/g, '').slice(-10);
      if (last10.length === 10 && payload.includes(last10)) return true;
    }
    if (known.email && lower.includes(known.email.trim().toLowerCase())) {
      return true;
    }
    if (known.patientCode && lower.includes(known.patientCode.toLowerCase())) {
      return true;
    }
    return false;
  }

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

export const piiRedactionService = new PiiRedactionService();
