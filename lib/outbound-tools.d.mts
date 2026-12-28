export type OutboundToolCategory = 'domestic' | 'overseas';

export type OutboundTool = {
  slug: string;
  name: string;
  action: string;
  category: OutboundToolCategory;
  use_case: string;
  official_url: string;
  affiliate_url: string | null;
  is_affiliate: boolean;
};

export type ResolvedOutboundTarget = {
  url: string;
  hostname: string;
  isAffiliate: boolean;
  rel: string;
};

export declare const outboundTools: OutboundTool[];

export declare function extractHostname(url: string | null | undefined): string;
export declare function findOutboundTool(slug: string, tools?: OutboundTool[]): OutboundTool | null;
export declare function resolveOutboundTarget(tool: OutboundTool | null | undefined): ResolvedOutboundTarget | null;
type ToolContext = Partial<import('./opportunity-schema').Opportunity> & { review_hold?: unknown };
export declare function projectTool(item: ToolContext | null | undefined, tools?: OutboundTool[]): OutboundTool | null;
export declare function getToolsForOpportunity(
  item: ToolContext | null | undefined,
  tools?: OutboundTool[],
): OutboundTool[];
