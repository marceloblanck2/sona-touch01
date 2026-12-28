import type { Lang, Step } from './levels';

interface Texts {
  steps: Record<Step, string>;
  /** Phone and tablet, where the controls are below the pad: say where to go. */
  narrow: Partial<Record<Step, string>>;
  /** Computer with a mouse: one pointer only, so "click" and Hold instead of two fingers. */
  mouse: Partial<Record<Step, string>>;
  mousePadHint: string;
  finished: string;
  back: string;
  again: string;
  /** What each scene is, shown when the player picks it. */
  about: Record<string, string>;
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
      twoFingers: 'Agora use dois dedos ou mais.',
      scene: 'Toque em Pulse.',
      rhythm: 'Pulse é percussão. Bata na tela e faça um ritmo.',
      timbre: 'Em Timbres, toque em outro.',
      split: 'A tela se dividiu. Toque nos dois lados.',
      fullscreen: 'Abra a tela cheia.',
      back: 'Toque na tela. "Segurar" mantém o som. "Controles" traz você de volta.',
    },
    narrow: {
      scene: 'Role para baixo e toque em Pulse.',
      timbre: 'Role para baixo. Em Timbres, toque em outro.',
      fullscreen: 'Volte para cima e toque nas setas ⤢ para abrir a tela cheia.',
    },
    mouse: {
      drag: 'Clique e arraste. Para cima fica mais agudo.',
      twoFingers: 'Clique numa nota e aperte a barra de espaço. Ela continua soando: clique em outra.',
      scene: 'Clique em Pulse.',
      rhythm: 'Pulse é percussão. Clique várias vezes e faça um ritmo.',
      timbre: 'Em Timbres, clique em outro.',
      split: 'A tela se dividiu. Clique nos dois lados.',
      fullscreen: 'Clique nas setas ⤢ para abrir a tela cheia.',
      back: 'Toque o som. "Segurar" mantém a nota. "Controles" traz você de volta.',
    },
    mousePadHint: 'Clique e arraste',
    finished: 'Pronto. Toque nas cenas para conhecer cada uma.',
    skip: 'Pular',
    back: 'Voltar',
    again: 'Recomeçar',
    about: {
      glide: 'O som desliza com o dedo, como uma corda.',
      bells: 'Sinos. Toque curto e ouça o eco.',
      dream: 'Som longo e flutuante. Arraste devagar.',
      pulse: 'Percussão. Bata para fazer ritmo, não melodia.',
      drone: 'Som grave e contínuo, como um cello. Segure para o som continuar.',
      'two-hands': 'Batida à esquerda, metal à direita.',
      'bright-day': 'Três escalas claras, lado a lado.',
      'dark-minor': 'Quatro escalas sombrias, lado a lado.',
    },
    unlock: 'Liberar tudo',
    restart: 'Recomeçar o guia',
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
      twoFingers: 'Now use two fingers or more.',
      scene: 'Tap Pulse.',
      rhythm: 'Pulse is percussion. Tap the screen and build a rhythm.',
      timbre: 'Under Sounds, tap another.',
      split: 'The screen split. Play both sides.',
      fullscreen: 'Go fullscreen.',
      back: 'Play. "Hold" keeps the sound. "Controls" brings you back.',
    },
    narrow: {
      scene: 'Scroll down and tap Pulse.',
      timbre: 'Scroll down. Under Sounds, tap another.',
      fullscreen: 'Scroll back up and tap the arrows ⤢ to go fullscreen.',
    },
    mouse: {
      drag: 'Click and drag. Higher up, higher sound.',
      twoFingers: 'Click a note and press the space bar. It keeps sounding: click another.',
      scene: 'Click Pulse.',
      rhythm: 'Pulse is percussion. Click several times to build a rhythm.',
      timbre: 'Under Sounds, click another.',
      split: 'The screen split. Click both sides.',
      fullscreen: 'Click the arrows ⤢ to go fullscreen.',
      back: 'Play. "Hold" keeps the note. "Controls" brings you back.',
    },
    mousePadHint: 'Click and drag to play',
    finished: 'Done. Tap the scenes to get to know each one.',
    skip: 'Skip',
    back: 'Back',
    again: 'Start over',
    about: {
      glide: 'The sound slides with your finger, like a string.',
      bells: 'Bells. Tap briefly and hear the echo.',
      dream: 'Long, floating sound. Drag slowly.',
      pulse: 'Percussion. Tap rhythms, not melodies.',
      drone: 'Low, sustained sound, like a cello. Hold to keep it going.',
      'two-hands': 'Drum on the left, metal on the right.',
      'bright-day': 'Three bright scales, side by side.',
      'dark-minor': 'Four dark scales, side by side.',
    },
    unlock: 'Unlock all',
    restart: 'Restart guide',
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
