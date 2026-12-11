/* The "a fairy-tale friend joins you" celebration, shown in the village once a tale is finished: light rays behind the
   new pet, its element, numbers and skill, and a button that makes it the pet that goes into battle first. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from './kit';
import { burst, confetti } from './fx';
import { G } from '../core/data/content';
import { S, type PetInstance } from '../core/progress/save';
import { tryAct } from '../scenes/common';
import { petInstStats, atkLine } from '../core/stats/stats';
import { petRoleTag } from '../core/progress/pets';
import { statText } from '../scenes/Npc';
import { sfx } from '../core/audio';
import { charArt } from './actor';

export function showStoryPet(scene: Phaser.Scene, p: PetInstance, taleName: string, onClose?: () => void) {
  const save = S(), d = G().common.pets[p.base], sk = G().common.skills[d.skill];
  const el = G().common.elements.find(e => e.id === d.element)!;
  const ps = petInstStats(p).stats;
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
  scene.tweens.add({ targets: shade, fillAlpha: 0.55, duration: 220 });
  const box = scene.add.container(W / 2, H / 2).setDepth(1501);

  // turning light rays behind the pet
  const rays = scene.add.graphics();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, b = a + 0.16;
    rays.fillStyle(C.sun, 0.28).fillTriangle(0, 0, Math.cos(a) * 205, Math.sin(a) * 205, Math.cos(b) * 205, Math.sin(b) * 205);
  }
  rays.setPosition(-250, -10);
  scene.tweens.add({ targets: rays, angle: 360, duration: 16000, repeat: -1 });

  box.add(cardShape(scene, 1000, 520, 34, C.surface, C.sunShade, { shadow: 14, strokeW: 4 }));
  box.add(rays);
  box.add(text(scene, 0, -212, '🎉 获得童话伙伴！', 38, { display: true, color: C.sunShade }));
  box.add(text(scene, 0, -170, `你讲完了《${taleName}》的故事，${d.name}决定跟你一起去冒险！`, 20, { color: C.muted }));

  const pet = charArt(scene, -250, -10, p.base, d.emoji, 170).setScale(0);
  box.add(pet);
  box.add(text(scene, -250, 112, `${d.name}  Lv ${p.level}`, 28, { display: true }));
  box.add(text(scene, -250, 148, '📖 童话伙伴 · 只有讲完故事才能得到', 15, { color: C.dust }));

  const lines = [
    `${el.emoji} ${el.name}属性 · ${petRoleTag(d)}`,
    `❤️ ${ps.hp}　${atkLine(ps)}　防 ${ps.def}　速 ${ps.spd}`,
    `特性：${statText(d.passive)}`,
    '',
    `技能「${sk.emoji} ${sk.name}」`,
  ];
  lines.forEach((l, i) => box.add(text(scene, -20, -110 + i * 36, l, i === 4 ? 22 : 19, { align: 'left', weight: i === 4 ? 900 : 700, color: i === 4 ? C.sunShade : C.ink }).setOrigin(0, 0.5)));
  box.add(text(scene, -20, 90, sk.desc, 16, { align: 'left', color: C.muted, wrap: 440 }).setOrigin(0, 0.5));

  const close = () => { shade.destroy(); box.destroy(); onClose?.(); };
  const active = save.activePet === p.uid;
  box.add(new Button(scene, -110, 205, {
    label: active ? '好的！' : `⭐ 让${d.name}首发`, w: 300, h: 70, pulse: true,
    onClick: async () => { if (active || await tryAct(scene, 'pet.setActive', { uid: p.uid })) close(); },
  }));
  if (!active) box.add(new Button(scene, 175, 205, { label: '以后再说', kind: 'alt', w: 200, h: 70, onClick: close }));

  box.setScale(0.8);
  scene.tweens.add({ targets: box, scale: 1, duration: 260, ease: 'Back.out' });
  scene.tweens.add({ targets: pet, scale: 1, duration: 520, delay: 250, ease: 'Back.out', onComplete: () => {
    burst(scene, W / 2 - 250, H / 2 - 10, 24, 1600);
    scene.tweens.add({ targets: pet, y: pet.y - 12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  } });
  sfx.win(); confetti(scene, 1600);
  scene.time.delayedCall(700, () => sfx.star(2));
}
