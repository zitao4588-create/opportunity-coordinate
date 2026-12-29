import { profiles } from './participation-data.mjs';

export const audiences = ['小白友好','内容创作者','程序员','设计师','行业专家','推广者','语言工作者','摄影师','游戏开发者','数据标注员'];
export function profile(id: string): {tags: string[]; role: string; brief: string} {
  return profiles.get(id) ?? {tags: [], role: '', brief: ''};
}
