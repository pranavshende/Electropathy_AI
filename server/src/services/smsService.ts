import axios from 'axios';

interface SendSmsResult {
  success: boolean;
  message: string;
  requestId?: string;
  raw?: unknown;
}

export class SmsService {
  private isDevelopment: boolean;

  constructor() {
    this.isDevelopment = process.env.NODE_ENV !== 'production';
  }

  /**
   * Send 6-digit 2FA OTP to clinician Indian mobile number via BlackSMS.
   * Never hardcodes credentials or logs plaintext OTPs in production.
   */
  async sendOtp(mobileNumber: string, otp: string): Promise<SendSmsResult> {
    const apiUrl = (process.env.BLACKSMS_API_URL || 'https://blacksms.in/sms').trim();
    const authKey = (process.env.BLACKSMS_AUTH_KEY || '').trim();
    const senderId = (process.env.BLACKSMS_SENDER_ID || '424').trim();
    const route = (process.env.BLACKSMS_ROUTE || '1').trim();

    const cleanNumber = mobileNumber.replace(/\D/g, '').slice(-10);

    if (cleanNumber.length !== 10) {
      throw new Error('Invalid mobile number. 10-digit Indian mobile number required.');
    }

    if (process.env.USE_SAMPLE_OTP !== 'false') {
      return {
        success: true,
        message: 'Sample 2FA OTP active (SMS dispatch bypassed in testing phase).',
        requestId: 'sample_otp_' + Date.now(),
      };
    }

    if (!authKey) {
      if (this.isDevelopment) {
        console.warn(`[SMS SERVICE] BLACKSMS_AUTH_KEY missing in dev; simulating 2FA dispatch to ******${cleanNumber.slice(-4)}.`);
        return {
          success: true,
          message: 'Development mode: 2FA OTP ready.',
          requestId: 'dev_no_key_' + Date.now(),
        };
      }
      return {
        success: false,
        message: 'SMS gateway is not configured (BLACKSMS_AUTH_KEY missing).',
      };
    }

    if (this.isDevelopment) {
      console.log(`[SMS SERVICE] Dispatching 2FA OTP to ******${cleanNumber.slice(-4)}`);
    }

    try {
      const response = await axios.post(
        apiUrl,
        {
          sender_id: senderId,
          route: route,
          variables_values: otp,
          numbers: cleanNumber,
        },
        {
          headers: {
            Authorization: authKey,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      const data = response.data;
      const isSuccess =
        data?.return === true ||
        data?.return === 'true' ||
        data?.status === 1 ||
        data?.status === 'success' ||
        Boolean(data?.request_id);

      return {
        success: isSuccess,
        message: Array.isArray(data?.message) ? data.message.join(', ') : data?.message || 'SMS sent successfully',
        requestId: data?.request_id,
        raw: data,
      };
    } catch (error: any) {
      console.error('[SMS SERVICE ERROR]', error?.response?.data || error?.message || error);

      if (this.isDevelopment) {
        console.warn('[SMS SERVICE] Development fallback: BlackSMS call failed; devOtp returned only in non-production.');
        return {
          success: true,
          message: 'Development fallback: 2FA OTP generated.',
          requestId: 'dev_mode_' + Date.now(),
        };
      }

      return {
        success: false,
        message: error?.response?.data?.message || error?.message || 'Failed to dispatch SMS',
      };
    }
  }
}

export const smsService = new SmsService();
