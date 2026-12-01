import * as THREE from 'three';

/** Lantern Pond materials. Every colour is a palette entry (templates/palette.js). */
export const timeUniform = { value: 0 };

const std = (hex, opts = {}) =>
  new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: opts.roughness ?? 0.9, metalness: 0, ...opts.extra });

export function createMaterials() {
  return {
    slabEdge: std('#908574'),
    deck: std('#e1d7c5'),
    plank: std('#a89c88'),
    plankDark: std('#857f74'),
    tile: std('#338b98', { roughness: 0.7 }),
    stone: std('#baae9a'),
    iron: std('#383e43', { roughness: 0.6 }),
    glassOff: std('#c7d3d8', { roughness: 0.3 }),
    glassOn: std('#efe7d6', { extra: { emissive: new THREE.Color('#ef6a52'), emissiveIntensity: 0 } }),
    moth: std('#efe7d6'),
    reed: std('#267e78'),
    skinTones: [std('#eac09d'), std('#d0966b')],
    hair: [std('#463128'), std('#2c231e')],
    suits: { coral: std('#d9503c'), teal: std('#267e78'), slate: std('#5e656a') },
  };
}
