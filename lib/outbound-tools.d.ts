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
  isAffiliate: boolean;
  rel: string;
  disclosure: string;
};

export declare const DEFAULT_AFFILIATE_DISCLOSURE: string;
export declare const outboundTools: OutboundTool[];

export declare function findOutboundTool(slug: string, tools?: OutboundTool[]): OutboundTool | null;
export declare function resolveOutboundTarget(tool: OutboundTool | null | undefined): ResolvedOutboundTarget | null;
export declare function getToolsForOpportunity(
  item: { category?: string; payout_rail_cn?: string } | null | undefined,
  tools?: OutboundTool[],
): OutboundTool[];
