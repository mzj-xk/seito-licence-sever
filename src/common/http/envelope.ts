export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T | null;
  traceId: string;
  timestamp: string;
}
