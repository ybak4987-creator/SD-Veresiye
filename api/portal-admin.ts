/**
 * Permanently disabled: the customer portal has no administrator login.
 * Keep this explicit route so legacy URLs return a clear non-success response.
 */
type ApiRequest = { method?: string };
type ApiResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: unknown): void;
};

export default function handler(_req: ApiRequest, res: ApiResponse): void {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.status(410).json({
    success: false,
    message: 'Yönetici erişimi bu müşteri portalında kapatılmıştır.',
  });
}
