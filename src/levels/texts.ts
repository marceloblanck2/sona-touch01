import type { Lang, Step } from './levels';

interface Texts {
  steps: Record<Step, string>;
  /** Phone and tablet, where the controls are below the pad: say where to go. */
  narrow: Partial<Record<Step, string>>;
  finished: string;
  skip: string;
  unlock: string;
  restart: string;
  subtitle: string;
  scenes: string;
  timbres: string;
  timbreHint: string;
  timbreZones: string;
  timbreScaleZoned: string;
  blurbs: Record<string, string>;
  hide: string;
  show: string;
  hold: string;
  holding: string;
  stop: string;
  controls: string;
  fullscreen: string;
  padHint: string;
}

export const TEXTS: Record<Lang, Texts> = {
  pt: {
    steps: {
      drag: 'Toque e arraste. Para cima fica mais agudo.',
      twoFingers: 'Agora use dois dedos.',
      scene: 'Escolha outra cena. Cada uma tem seu jeito.',
      timbre: 'Toque em outro timbre. A tela se divide.',
      fullscreen: 'Abra a tela cheia.',
      back: 'Toque na tela. "Segurar" mantém o som. "Controles" traz você de volta.',
    },
    narrow: {
      scene: 'Role para baixo e escolha outra cena. Cada uma tem seu jeito.',
      timbre: 'Embaixo, em Timbres, toque em outro. A tela se divide.',
      fullscreen: 'Volte para cima e toque nas setas ⤢ para abrir a tela cheia.',
    },
    finished: 'Pronto. Você já sabe o básico.',
    skip: 'Pular',
    unlock: 'Liberar tudo',
    restart: 'Ver o guia',
    subtitle: 'Um protótipo do SØM: som, luz e gesto.',
    scenes: 'Cenas',
    timbres: 'Timbres',
    timbreHint: 'Escolha mais de um para dividir a tela.',
    timbreZones: 'Cada parte da tela tem um timbre.',
    timbreScaleZoned: 'Esta cena já vem dividida. Para dividir por timbres, escolha antes a cena Glide.',
    blurbs: {
      glide: 'Som que desliza, como uma corda',
      bells: 'Sinos com eco',
      dream: 'Longo e flutuante',
      pulse: 'Batidas livres',
      drone: 'Grave e largo, como um cello',
      'two-hands': 'Batida à esquerda, metal à direita',
      'bright-day': 'Três escalas claras lado a lado',
      'dark-minor': 'Quatro escalas sombrias, lentas',
    },
    hide: 'Esconder',
    show: 'Mostrar',
    hold: 'Segurar',
    holding: 'Segurando',
    stop: 'Parar',
    controls: 'Controles',
    fullscreen: 'Tela cheia',
    padHint: 'Toque e arraste',
  },
  en: {
    steps: {
      drag: 'Touch and drag. Higher up, higher sound.',
      twoFingers: 'Now use two fingers.',
      scene: 'Try another scene. Each has its own feel.',
      timbre: 'Tap another sound. The screen splits.',
      fullscreen: 'Go fullscreen.',
      back: 'Play. "Hold" keeps the sound. "Controls" brings you back.',
    },
    narrow: {
      scene: 'Scroll down and try another scene. Each has its own feel.',
      timbre: 'Below, under Sounds, tap another one. The screen splits.',
      fullscreen: 'Scroll back up and tap the arrows ⤢ to go fullscreen.',
    },
    finished: 'Done. You know the basics.',
    skip: 'Skip',
    unlock: 'Unlock all',
    restart: 'Show guide',
    subtitle: 'A SØM prototype: sound, light and gesture.',
    scenes: 'Scenes',
    timbres: 'Sounds',
    timbreHint: 'Pick more than one to split the screen.',
    timbreZones: 'Each part of the screen has its own sound.',
    timbreScaleZoned: 'This scene is already split. To split by sound, pick Glide first.',
    blurbs: {
      glide: 'Sliding pitch, like a string',
      bells: 'Bells with echoes',
      dream: 'Long and floating',
      pulse: 'Hits, free play',
      drone: 'Low and wide, like a cello',
      'two-hands': 'Hit on the left, Metal on the right',
      'bright-day': 'Three bright scales side by side',
      'dark-minor': 'Four dark scales, slow',
    },
    hide: 'Hide',
    show: 'Show',
    hold: 'Hold',
    holding: 'Holding',
    stop: 'Stop',
    controls: 'Controls',
    fullscreen: 'Fullscreen',
    padHint: 'Touch and drag to play',
  },
};
