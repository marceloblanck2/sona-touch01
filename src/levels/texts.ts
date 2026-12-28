import type { Lang, Step } from './levels';

interface Texts {
  steps: Record<Step, string>;
  /** Computer with a mouse: one pointer only, so "click" and the space bar. */
  mouse: Partial<Record<Step, string>>;
  mousePadHint: string;
  /** Shown for a moment after each step. */
  praise: string;
  /** Touch screens only let sound start when the first finger is lifted. */
  soundOn: string;
  next: string;
  finished: string;
  back: string;
  again: string;
  /** What each scene is, shown when the player picks it at the end. */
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
      finger: 'Toque no círculo e solte.',
      up: 'Segure e arraste.',
      twoFingers: 'Toque com dois dedos ou mais.',
      pulse: 'Aperte o botão que pisca.',
      drum: 'É um tambor. Bata!',
      air: 'Aperte o botão que pisca.',
      left: 'Toque no lado que brilha.',
      right: 'Agora do outro lado.',
      both: 'Agora os dois lados juntos!',
      fullscreen: 'Aperte as setas.',
      hold: 'Toque e aperte Segurar.',
      stop: 'O som ficou! Aperte Parar.',
      controls: 'Aperte Controles para voltar.',
    },
    mouse: {
      finger: 'Clique no círculo.',
      up: 'Clique, segure e arraste.',
      twoFingers: 'Clique, aperte a barra de espaço e clique de novo.',
      drum: 'É um tambor. Clique várias vezes!',
      left: 'Clique no lado que brilha.',
      both: 'Clique num lado e depois no outro.',
      hold: 'Clique e aperte Segurar.',
    },
    mousePadHint: 'Clique e arraste',
    praise: 'Isso! Brinque mais.',
    soundOn: 'O som ligou! Toque de novo.',
    next: 'Próximo ➜',
    finished: 'Muito bem! Agora brinque.',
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
      finger: 'Touch the circle and let go.',
      up: 'Hold and drag.',
      twoFingers: 'Touch with two fingers or more.',
      pulse: 'Press the blinking button.',
      drum: 'It is a drum. Hit it!',
      air: 'Press the blinking button.',
      left: 'Tap the glowing side.',
      right: 'Now the other side.',
      both: 'Now both sides together!',
      fullscreen: 'Press the arrows.',
      hold: 'Touch, then press Hold.',
      stop: 'The sound stayed! Press Stop.',
      controls: 'Press Controls to go back.',
    },
    mouse: {
      finger: 'Click the circle.',
      up: 'Click, hold and drag.',
      twoFingers: 'Click, press the space bar, click again.',
      drum: 'It is a drum. Click many times!',
      left: 'Click the glowing side.',
      both: 'Click one side, then the other.',
      hold: 'Click, then press Hold.',
    },
    mousePadHint: 'Click and drag to play',
    praise: 'Yes! Keep playing.',
    soundOn: 'Sound is on! Touch again.',
    next: 'Next ➜',
    finished: 'Well done! Now play.',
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
