/**
 * 旧库 `li_client.country` 是 ISO 三字码，前端只认 HK / MO / CN / OTHER。
 * 其他地区统一归 OTHER，避免 UI 显示 clients.region.XXX 的原始 key。
 */
export function mapRegion(
  country: string | null | undefined,
  region: string | null | undefined,
): string {
  const code = country?.trim().toUpperCase();

  if (code === 'HKG') return 'HK';
  if (code === 'MAC' || code === 'MAY') return 'MO';
  if (code === 'CHA' || code === 'CHN') return 'CN';

  return code ? 'OTHER' : region?.trim() || 'HK';
}
