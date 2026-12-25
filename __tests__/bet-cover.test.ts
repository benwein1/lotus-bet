import { betGround, groupCover } from '../src/lib/bet-cover';

const ids = Array.from({ length: 400 }, (_, i) => `4f1c${i}-9a2b-4c3d-8e4f-${i * 7919}`);

describe('groupCover', () => {
  it('is a function of the id and nothing else', () => {
    for (const id of ids.slice(0, 20)) expect(groupCover(id)).toEqual(groupCover(id));
  });

  it('reaches all thirty-two faces', () => {
    const faces = new Set(ids.map((id) => JSON.stringify(groupCover(id))));
    expect(faces.size).toBe(32);
  });
});

describe('betGround', () => {
  it('uses every ground, and dark ink only where white would not read', () => {
    const grounds = new Map(ids.map((id) => [betGround(id).token, betGround(id).ink]));
    expect(grounds.size).toBe(6);
    const dark = [...grounds].filter(([, ink]) => ink === 'dark').map(([token]) => token);
    expect(dark.sort()).toEqual(['coverMint', 'coverSand']);
  });
});
