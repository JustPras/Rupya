import { AccountType } from '../types';

export interface InstitutionSpec {
  id: string;
  shortName: string;
  defaultAccountName: string;
  logoKey:
    | 'bca'
    | 'mandiri'
    | 'bri'
    | 'bni'
    | 'jago'
    | 'seabank'
    | 'jenius'
    | 'cimb'
    | 'permata'
    | 'stockbit'
    | 'ajaib'
    | 'mirae'
    | 'gopay'
    | 'ovo'
    | 'dana'
    | 'shopeepay'
    | 'linkaja';
  type: AccountType;
  bgColor: string;
  keywords: string[];
}

export const INSTITUTION_CATALOG: InstitutionSpec[] = [
  // BANK
  {
    id: 'bca',
    shortName: 'BCA',
    defaultAccountName: 'BCA Tahapan',
    logoKey: 'bca',
    type: 'BANK',
    bgColor: '#00529C',
    keywords: ['bca', 'mybca', 'tahapan'],
  },
  {
    id: 'mandiri',
    shortName: 'Mandiri',
    defaultAccountName: "Mandiri Livin'",
    logoKey: 'mandiri',
    type: 'BANK',
    bgColor: '#003366',
    keywords: ['mandiri', 'livin'],
  },
  {
    id: 'bri',
    shortName: 'BRI / BRImo',
    defaultAccountName: 'BRI (BRImo)',
    logoKey: 'bri',
    type: 'BANK',
    bgColor: '#00529C',
    keywords: ['bri', 'brimo'],
  },
  {
    id: 'bni',
    shortName: 'BNI / wondr',
    defaultAccountName: 'BNI Mobile',
    logoKey: 'bni',
    type: 'BANK',
    bgColor: '#C2410C',
    keywords: ['bni', 'wondr'],
  },
  {
    id: 'jago',
    shortName: 'Bank Jago',
    defaultAccountName: 'Bank Jago',
    logoKey: 'jago',
    type: 'BANK',
    bgColor: '#6D28D9',
    keywords: ['jago'],
  },
  {
    id: 'seabank',
    shortName: 'SeaBank',
    defaultAccountName: 'SeaBank',
    logoKey: 'seabank',
    type: 'BANK',
    bgColor: '#E65100',
    keywords: ['seabank'],
  },
  {
    id: 'jenius',
    shortName: 'Jenius',
    defaultAccountName: 'Jenius BTPN',
    logoKey: 'jenius',
    type: 'BANK',
    bgColor: '#0369A1',
    keywords: ['jenius', 'btpn', 'smbc'],
  },
  {
    id: 'cimb',
    shortName: 'CIMB Niaga',
    defaultAccountName: 'CIMB Niaga',
    logoKey: 'cimb',
    type: 'BANK',
    bgColor: '#991B1B',
    keywords: ['cimb', 'niaga', 'octo'],
  },
  {
    id: 'permata',
    shortName: 'Permata',
    defaultAccountName: 'PermataBank',
    logoKey: 'permata',
    type: 'BANK',
    bgColor: '#15803D',
    keywords: ['permata'],
  },

  // RDN
  {
    id: 'rdn-jago',
    shortName: 'RDN Stockbit Jago',
    defaultAccountName: 'RDN Stockbit Jago',
    logoKey: 'stockbit',
    type: 'RDN',
    bgColor: '#166534',
    keywords: ['rdn stockbit jago', 'stockbit jago'],
  },
  {
    id: 'rdn-bca',
    shortName: 'RDN Stockbit BCA',
    defaultAccountName: 'RDN Stockbit BCA',
    logoKey: 'stockbit',
    type: 'RDN',
    bgColor: '#00529C',
    keywords: ['rdn stockbit bca', 'rdn bca'],
  },
  {
    id: 'rdn-mandiri',
    shortName: 'RDN Mandiri',
    defaultAccountName: 'RDN Mandiri Sekuritas',
    logoKey: 'mandiri',
    type: 'RDN',
    bgColor: '#003366',
    keywords: ['rdn mandiri', 'most'],
  },
  {
    id: 'rdn-ajaib',
    shortName: 'RDN Ajaib',
    defaultAccountName: 'RDN Ajaib Sekuritas',
    logoKey: 'ajaib',
    type: 'RDN',
    bgColor: '#1D4ED8',
    keywords: ['ajaib'],
  },
  {
    id: 'rdn-mirae',
    shortName: 'RDN Mirae',
    defaultAccountName: 'RDN Mirae Asset',
    logoKey: 'mirae',
    type: 'RDN',
    bgColor: '#B45309',
    keywords: ['mirae'],
  },

  // E-WALLET
  {
    id: 'gopay',
    shortName: 'GoPay',
    defaultAccountName: 'GoPay',
    logoKey: 'gopay',
    type: 'E-WALLET',
    bgColor: '#007C9C',
    keywords: ['gopay', 'gojek'],
  },
  {
    id: 'ovo',
    shortName: 'OVO',
    defaultAccountName: 'OVO',
    logoKey: 'ovo',
    type: 'E-WALLET',
    bgColor: '#4C1D95',
    keywords: ['ovo'],
  },
  {
    id: 'dana',
    shortName: 'DANA',
    defaultAccountName: 'DANA',
    logoKey: 'dana',
    type: 'E-WALLET',
    bgColor: '#0068B5',
    keywords: ['dana'],
  },
  {
    id: 'shopeepay',
    shortName: 'ShopeePay',
    defaultAccountName: 'ShopeePay',
    logoKey: 'shopeepay',
    type: 'E-WALLET',
    bgColor: '#C83219',
    keywords: ['shopee', 'shopeepay'],
  },
  {
    id: 'linkaja',
    shortName: 'LinkAja',
    defaultAccountName: 'LinkAja',
    logoKey: 'linkaja',
    type: 'E-WALLET',
    bgColor: '#B91C1C',
    keywords: ['linkaja'],
  },
];

export function resolveInstitutionByName(
  accountName: string,
  accountType?: AccountType
): InstitutionSpec | undefined {
  const lower = (accountName || '').toLowerCase();
  if (!lower) return undefined;

  // Prefer same-type match first (e.g. RDN Stockbit Jago before Bank Jago)
  if (accountType) {
    const exactTypeMatch = INSTITUTION_CATALOG.find(
      (item) =>
        item.type === accountType &&
        item.keywords.some((kw) => lower.includes(kw))
    );
    if (exactTypeMatch) return exactTypeMatch;
  }

  return INSTITUTION_CATALOG.find((item) =>
    item.keywords.some((kw) => lower.includes(kw))
  );
}
