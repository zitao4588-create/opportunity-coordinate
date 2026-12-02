import type { Metadata } from 'next';
import RadarWorkspace from '../components/RadarWorkspace';

export const metadata: Metadata = {
  title: '全部机会库｜机会坐标',
  description: '按国内个人收款方式、平台当前状态与官网核实程度检索 AI 赚钱渠道、国内外远程接单平台与待核实线索。',
  alternates: { canonical: '/radar' },
};

export default function RadarPage() {
  return <RadarWorkspace />;
}
