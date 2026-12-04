export type OutboundToolCategory = 'payout' | 'infra';

export type OutboundTool = {
  slug: string;
  name: string;
  category: OutboundToolCategory;
  category_label: string;
  use_case: string;
  requirement: string;
  official_url: string;
  affiliate_url: string | null;
  is_affiliate: boolean;
  disclosure: string;
  match_scopes: Array<'overseas' | 'domestic'>;
};

export type ResolvedOutboundTarget = {
  url: string;
  hostname: string;
  isAffiliate: boolean;
  rel: string;
  disclosure: string;
};

export declare const DEFAULT_AFFILIATE_DISCLOSURE: string;
export declare const outboundTools: OutboundTool[];

export declare function extractHostname(url: string | null | undefined): string;
export declare function findOutboundTool(slug: string, tools?: OutboundTool[]): OutboundTool | null;
export declare function resolveOutboundTarget(tool: OutboundTool | null | undefined): ResolvedOutboundTarget | null;
export declare function getToolsForOpportunity(
  item: {
    id?: string;
    category?: string;
    payout_rail_cn?: string;
    lifecycle_stage?: string;
    money_direction?: string;
    china_access?: string;
  } | null | undefined,
  tools?: OutboundTool[],
): OutboundTool[];
