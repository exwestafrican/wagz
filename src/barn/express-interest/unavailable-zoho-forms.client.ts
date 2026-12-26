import {
  ZohoFormsClient,
  ZohoFormsRecord,
  ZohoFormsUnavailableError,
} from '@/barn/express-interest/zoho-forms.client';

// Used until the real Zoho Forms client exists. Every submit fails like Zoho is switched off.
export class UnavailableZohoFormsClient extends ZohoFormsClient {
  addExpressInterestRecord(): Promise<ZohoFormsRecord> {
    return Promise.reject(
      new ZohoFormsUnavailableError('Zoho Forms is not configured'),
    );
  }
}
