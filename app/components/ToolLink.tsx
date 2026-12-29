import {
  ArrowUpRight, Brush, Cloud, CloudCog, CodeXml, Database, DatabaseZap, Files,
  FolderGit2, Globe, Layers, MessagesSquare, PanelsTopLeft, Rocket, ScanText,
  Server, SquareTerminal, Workflow,
  type LucideIcon,
} from 'lucide-react';
import { resolveOutboundTarget } from '../../lib/outbound-tools.mjs';
import type { OutboundTool } from '../../lib/outbound-tools.mjs';

type Placement = 'home' | 'detail' | 'pick';

const icons: Record<string, LucideIcon> = {
  'tencent-cloud': Cloud, aliyun: Server, workbuddy: Files, trae: CodeXml,
  cloudbase: DatabaseZap, qoder: ScanText, 'cherry-studio': Layers, astrbot: MessagesSquare,
  fiverr: Brush, 'google-cloud': CloudCog, 't3-code': PanelsTopLeft, orca: FolderGit2,
  pi: SquareTerminal, 'hermes-agent': Workflow,
  supabase: Database, vercel: Rocket, cloudflare: Globe,
};

export default function ToolLink({ tool, placement }: { tool: OutboundTool; placement: Placement }) {
  const target = resolveOutboundTarget(tool);
  if (!target || (placement === 'pick' && !target.isAffiliate)) return null;
  const inline = placement === 'pick';
  const Icon = icons[tool.slug] ?? Globe;

  return (
    <a
      href={target.url}
      data-event="tool_click" data-entry={placement} data-tool={tool.slug}
      target="_blank" rel={target.rel} referrerPolicy="strict-origin-when-cross-origin"
      className={inline ? 'pick-tool' : placement === 'home' ? 'tools-ledger-row' : 'archive-tool-row'}
    >
      {placement === 'home' && <span className="tool-symbol" aria-hidden="true"><Icon size={20} strokeWidth={1.65} /></span>}
      <strong className="tools-ledger-name">
        <span>{tool.name}</span>
        {target.isAffiliate && <span className="tool-disclosure">含推广</span>}
      </strong>
      {!inline && <span className="tools-ledger-use">{tool.use_case}</span>}
      <span className="tools-ledger-badge">
        <span>{tool.action}</span>
        <ArrowUpRight size={15} strokeWidth={1.7} absoluteStrokeWidth aria-hidden="true" />
      </span>
    </a>
  );
}
