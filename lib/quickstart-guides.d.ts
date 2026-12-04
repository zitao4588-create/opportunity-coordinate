export type QuickstartGuide = {
  prerequisite: string;
  tool_slugs?: string[];
  steps: string[];
};

export declare const quickstartGuides: Record<string, QuickstartGuide>;

export declare function getQuickstartGuide(
  id: string,
  guidesMap?: Record<string, QuickstartGuide>,
): QuickstartGuide | null;
