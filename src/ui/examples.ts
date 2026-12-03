import type { Message } from './types.ts';

/** One realistic example per template, loaded when a template is picked. Places are real; people and events are invented. */
export const EXAMPLES: Record<string, Message> = {
  sos: {
    template: 'sos',
    values: {
      group: 3, patients: 1, injuries: ['leg_fracture', 'hypothermia'], conscious: 'alert', mobility: 'stretcher',
      request: 'air_evac', shelter: 'yes', water_days: 1, battery: 40,
      position: { lat: 46.55412, lon: 7.97987 }, note: 'below the ridge, orange tent, signal weak',
    },
  },
  checkin: { template: 'checkin', values: { status: 'camped', group: 4, next: { day: 1, minutes: 7 * 60 }, position: { lat: 30.73425, lon: 79.06684 } } },
  position: { template: 'position', values: { position: { lat: -41.28664, lon: 174.77557 }, moving: 'boat', heading: 135 } },
  delay: { template: 'delay', values: { reason: 'river', eta: { day: 1, minutes: 15 * 60 + 30 }, route: 'alternate', note: 'waiting for the water to drop' } },
  supply: { template: 'supply', values: { items: { water: 6, food: 4, batteries: 2 }, position: { lat: 27.98806, lon: 86.92528 } } },
  hazard: { template: 'hazard', values: { hazard: 'bridge_out', severity: 'danger', position: { lat: 61.10512, lon: -149.86213 } } },
  text: { template: 'text', values: { note: 'we are ok, camp at the lake tonight, back tomorrow morning' } },
};
