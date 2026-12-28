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
  playNow: string;
  nextPhase: string;
  discover: string;
  discoverStart: string;
  iKnow: string;
  phases: string[];
  soon: string;
  back: string;
  again: string;
  /** What each scene is, shown when the player picks it at the end. */
  about: Record<string, string>;
  skip: string;
  unlock: string;
  subtitle: string;
  scenes: string;
  scenesHint: string;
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
      pulse: 'Estas são as Cenas: sons prontos. Aperte Pulse.',
      drum: 'É um tambor. Bata!',
      air: 'Estes são os Timbres. Aperte Air.',
      sides: 'Toque nos dois lados.',
      more: 'Aperte Velvet e Hit.',
      four: 'Teste os quatro.',
      off: 'Aperte um aceso. Ele sai.',
      fullscreen: 'Aperte as setas para ter uma área maior.',
      hold: 'Toque e depois aperte Segurar. O som continua sozinho.',
      stop: 'O som ficou! Aperte Parar.',
      controls: 'Aperte Controles para voltar.',
    },
    mouse: {
      sides: 'Clique nos dois lados.',
      four: 'Clique nas quatro partes.',
      finger: 'Clique no círculo.',
      up: 'Clique, segure e arraste.',
      twoFingers: 'Clique, aperte a barra de espaço e clique de novo.',
      drum: 'É um tambor. Clique várias vezes!',
      hold: 'Clique e depois aperte Segurar. O som continua sozinho.',
    },
    mousePadHint: 'Clique e arraste',
    praise: 'Muito bem!',
    soundOn: 'O som ligou! Toque de novo.',
    next: 'Quero mais ➜',
    finished: 'Muito bem!',
    playNow: 'Brincar agora ➜',
    nextPhase: 'Próxima fase: Parâmetros (em breve)',
    discover: 'Descubra',
    discoverStart: 'Quero descobrir',
    iKnow: 'Já conheço',
    phases: ['Tocar, timbres e cenas', 'Parâmetros', 'Tonal', 'Compose'],
    soon: 'em breve',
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
    unlock: 'Ver tudo',
    subtitle: 'Um protótipo do SØM: som, luz e gesto.',
    scenes: 'Cenas',
    scenesHint: 'Sons prontos, cada um com sua cor e efeito.',
    timbres: 'Timbres',
    timbreHint: '4 jeitos de soar. Com mais de um, a tela se divide.',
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
      pulse: 'These are the Scenes: ready-made sounds. Press Pulse.',
      drum: 'It is a drum. Hit it!',
      air: 'These are the Timbres. Press Air.',
      sides: 'Touch both sides.',
      more: 'Press Velvet and Hit.',
      four: 'Try all four.',
      off: 'Press a lit one. It goes away.',
      fullscreen: 'Press the arrows for a bigger area.',
      hold: 'Touch, then press Hold. The sound keeps playing.',
      stop: 'The sound stayed! Press Stop.',
      controls: 'Press Controls to go back.',
    },
    mouse: {
      sides: 'Click both sides.',
      four: 'Click all four parts.',
      finger: 'Click the circle.',
      up: 'Click, hold and drag.',
      twoFingers: 'Click, press the space bar, click again.',
      drum: 'It is a drum. Click many times!',
      hold: 'Click, then press Hold. The sound keeps playing.',
    },
    mousePadHint: 'Click and drag to play',
    praise: 'Well done!',
    soundOn: 'Sound is on! Touch again.',
    next: 'Show me more ➜',
    finished: 'Well done!',
    playNow: 'Play now ➜',
    nextPhase: 'Next phase: Parameters (soon)',
    discover: 'Discover',
    discoverStart: 'Let me discover',
    iKnow: 'I know it already',
    phases: ['Play, timbres and scenes', 'Parameters', 'Tonal', 'Compose'],
    soon: 'soon',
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
    unlock: 'See everything',
    subtitle: 'A SØM prototype: sound, light and gesture.',
    scenes: 'Scenes',
    scenesHint: 'Ready-made sounds, each with its own colour and effect.',
    timbres: 'Timbres',
    timbreHint: '4 kinds of sound. Pick more than one to split the screen.',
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
