import { BadRequestException } from '@nestjs/common';

/** The basic states of a tooth (ПЗ 1.2); a healthy tooth is simply not in the chart. */
export const TOOTH_STATES = ['CARIES', 'FILLING', 'CROWN', 'ROOT_CANAL', 'MISSING', 'IMPLANT'];

/** FDI numbers: permanent teeth 11-48, milk teeth 51-85. */
const TEETH = new Set(
  [
    ...[1, 2, 3, 4].flatMap((q) => [1, 2, 3, 4, 5, 6, 7, 8].map((t) => q * 10 + t)),
    ...[5, 6, 7, 8].flatMap((q) => [1, 2, 3, 4, 5].map((t) => q * 10 + t)),
  ].map(String),
);

export function checkToothChart(chart: Record<string, unknown>) {
  for (const [tooth, state] of Object.entries(chart)) {
    if (!TEETH.has(tooth)) throw new BadRequestException(`Unknown tooth ${tooth}`);
    if (!TOOTH_STATES.includes(state as string)) {
      throw new BadRequestException(`Unknown state of tooth ${tooth}`);
    }
  }
}
