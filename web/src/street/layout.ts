// Where things are, in metres. The auto stands at 0,0,0 and points to +Z. India drives on the left.
export const KERB = 0.98; // near edge of the road, and the kerb the auto stands at
export const FAR_KERB = -6.6; // the other side of the road
export const ROAD_MID = (KERB + FAR_KERB) / 2;
export const FAR_FRONT = -9.2; // shop fronts on the other side
export const PAVE = 0.1; // height of the pavement
export const SUN: [number, number, number] = [-0.5, 0.045, -0.865];
