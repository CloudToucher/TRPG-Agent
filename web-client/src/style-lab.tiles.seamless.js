import * as THREE from 'three';
import { M, hexPrism, hexRing, put, inlay, seeded, HEX_R as R, HEX_S } from './style-lab.kit.js';
import { TILE_STYLES, strataTile, ripples } from './style-lab.tiles.js';

// ============================================================================
// STYLE LAB · A5 — 无缝石灰岩：在 A3 断面语言的基础上，把格子尺寸扩到与间距相等，
// 格间不再留缝；水面和黑暗区也改为平贴顶面（不再下沉），与周边石面无缝衔接。
// ============================================================================

// SR = HEX_S * 0.998 ≈ 0.938：边刚好相接，留 0.2% 防止 z-fighting。
const SR = HEX_S * 0.998;
// 相对于 R，缩放系数 f ≈ 1.058，使内部 hexPrism(R*r) 中 r 给出 SR 量级的半径。
const f = SR / R;

/** 在 A3 断面基础上，用 SR 尺度铺格；水/暗区改为平贴嵌面。 */
function seamlessTile(g, tile, ran) {
  const layers = [
    [M.slate, .09,  .985 * f],
    [M.grey,  .07,  1.00 * f],
    [M.white, .15,  .975 * f],
  ];
  const seq = [M.white, M.pale, M.grey];
  const ticks = []; let y = 0;
  const lay = (mat, h, r) => {
    put(g, hexPrism(R * r, h, .012), mat, 0, y); y += h;
  };

  // 基础三层断面
  for (const [m, h, r] of layers.slice(0, -1)) lay(m, h, r);
  const [cm, ch, cr] = layers.at(-1);

  if (tile.type === 'water' || tile.type === 'dark') {
    // 顶层照常铺，然后贴一层平涂嵌面（不下沉，不留凹坑）
    lay(cm, ch, cr);
    const top = y;
    if (tile.type === 'water') {
      inlay(g, hexPrism(SR * .97, .022, 0), M.ice, 0, top);
      ripples(g, top + .022, ticks, M.white, .9);
    } else {
      inlay(g, hexPrism(SR * .97, .022, 0), M.black, 0, top);
      // 极慢呼吸的暗色符石
      const mark = inlay(g, hexPrism(SR * .18, .014, 0), M.slate, 0, top + .022);
      ticks.push(t => { mark.scale.setScalar(.88 + .12 * Math.sin(t * .7)); });
    }
    return { top, ticks };
  }

  lay(cm, ch, cr);
  let top = y;
  switch (tile.type) {
    case 'wall': {
      const wSeq = [M.white, M.pale, M.grey, M.white, M.pale, M.white, M.grey];
      let acc = 0, i = 0;
      while (acc < 1.5) {
        const h = .14 + ran() * .15, rr = .78 * f + ran() * .12 * f;
        lay(wSeq[i++ % wSeq.length], h, rr / f); // 传入 r（内部会再乘 R）
        acc += h;
      }
      top = y; break;
    }
    case 'cover':
      for (const [mat, h] of [[M.grey, .12], [M.white, .22], [M.pale, .2]])
        lay(mat, h, .56 * f + (ran() - .5) * .05 * f);
      top = y; break;
    case 'high':
      lay(M.grey, .08, .97 * f); lay(M.white, .22, .95 * f);
      top = y; break;
    case 'rubble':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, d = R * (.35 + ran() * .3);
        put(g, hexPrism(.09 + ran() * .11, .05, 0), i % 2 ? M.white : M.pale,
          Math.cos(a) * d, top + .03, Math.sin(a) * d, (ran() - .5) * .9, ran() * 3, 0);
      }
      break;
  }
  return { top, ticks };
}

TILE_STYLES.A5 = {
  build: seamlessTile,
  title: '无缝石灰岩',
  bg: 0x969c9f,
  note: 'A3 断面语言 + 格间无缝（格子扩到间距大小，相邻格子边刚好相接）；水面和黑暗区改为平贴顶面，不再下沉，与周边石面连成整体。',
};
