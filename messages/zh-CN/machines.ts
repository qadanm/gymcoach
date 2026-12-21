// Machine Day copy. Most strings still fall back to the English catalog;
// plural messages use Chinese categories while keeping the same ICU arguments.
import { machines as en } from '../en/machines';

export const machines = {
  ...en,
  header: {
    ...en.header,
    partialNote: '{count, plural, other {本周有 # 次未完成训练，不计入完整训练日}}',
    missingWalkNote: '{count, plural, other {有 # 次步行没有距离记录，未计入里程}}',
  },
  status: {
    ...en.status,
    queued: '{count, plural, other {# 项等待同步}}',
  },
  health: {
    ...en.health,
    overlapTitle: '{count, plural, other {有 # 次导入的步行可能与你手动记录的步行重叠}}',
    overlapsSkipped: '{count, plural, other {已跳过 # 次重叠的步行}}',
  },
};
