import type { Lang, Step } from './levels';

interface Texts {
  steps: Record<Step, string>;
  /** Computer with a mouse: one pointer only, so "click" and the space bar. */
  mouse: Partial<Record<Step, string>>;
  mousePadHint: string;
  /** Shown for a moment after each step. */
  praise: string;
  echoDone: string;
  /** Touch screens only let sound start when the first finger is lifted. */
  /** Second half of the first step, after the first tap. */
  tap: string;
  tapMouse: string;
  /** Hold step: the second and third notes. */
  hold2: string;
  hold3: string;
  drag: string;
  dragMouse: string;
  next: string;
  finished: string;
  playNow: string;
  continueParams: string;
  continueTonal: string;
  continueCompose: string;
  /** Compose steps that need a loop, when there is none. */
  needRec: string;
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
  timbres: string;
  timbreHint: string;
  timbreZones: string;
  timbreScaleZoned: string;
  padHint: string;
}

export const TEXTS: Record<Lang, Texts> = {
  pt: {
    steps: {
      finger: 'Toque no círculo para começar.',
      twoFingers: 'Toque com dois dedos ou mais.',
      pulse: 'Estas são as Cenas: sons prontos. Aperte Pulse.',
      drum: 'Esta cena usa o som do Hit. Bata!',
      scene: 'Agora escolha outra cena e toque.',
      air: 'Estes são os Timbres. Aperte Velvet.',
      sides: 'Toque nos dois lados.',
      more: 'Aperte Metal e Hit.',
      four: 'Teste os quatro.',
      off: 'Aperte um aceso. Ele sai.',
      fullscreen: 'Aperte as setas para ter uma área maior.',
      hold: 'Toque e depois aperte 1, em Segurar.',
      stop: 'O som ficou! Aperte Parar.',
      controls: 'Aperte Controles para voltar.',
      size: 'Este é o Pincel: o tamanho da luz. Aperte + e toque.',
      trail: 'Este é o Rastro: quanto a luz e o som demoram a sumir. Aperte + e toque.',
      echo: 'Este é o Eco: o som se repete. Aperte + e toque uma vez só, sem arrastar.',
      color: 'Esta é a Cor do pincel. Escolha outra e toque.',
      volume: 'Este é o Volume: mais alto ou mais baixo. Aperte + e toque.',
      tonal: 'Aperte Tonal. Cada toque vira uma nota de uma escala. Arraste.',
      key: 'Este é o Tom: a nota principal. Escolha outro e toque.',
      mood: 'Há escalas maiores e menores. Aperte Menor e toque para ouvir.',
      split: 'Aperte Sim: a tela se divide em 4 escalas. Toque em cada uma.',
      scales: 'Aqui há mais escalas. Escolha uma e toque.',
      tempo: 'Primeiro o andamento (BPM), a velocidade: use − e +, ou toque em Tap várias vezes no ritmo. Depois de gravar, ele não muda.',
      sound: 'Escolha um timbre. Dois ou mais dividem a tela.',
      rec: 'Toque em Gravar, espere contar e toque na área: são 4 compassos.',
      listen: 'Ouça: agora repete sozinho.',
      quantize: 'Toque em Quantizar para acertar o ritmo.',
      edit: 'Toque em Editar, mexa numa nota e toque em Pronto.',
      listen2: 'Toque em Tocar loop e ouça como ficou.',
      line: 'Troque o timbre, toque em + Linha, espere o loop voltar e toque por cima.',
      levels: 'Ajuste o volume de cada linha, ao lado do desenho.',
      remove: 'Toque em ✕ Linha para apagar a última. Em Editar dá para apagar qualquer uma.',
    },
    mouse: {
      size: 'Este é o Pincel: o tamanho da luz. Aperte + e clique.',
      trail: 'Este é o Rastro: quanto a luz e o som demoram a sumir. Aperte + e clique.',
      echo: 'Este é o Eco: o som se repete. Aperte + e clique uma vez só, sem arrastar.',
      color: 'Esta é a Cor do pincel. Escolha outra e clique.',
      volume: 'Este é o Volume: mais alto ou mais baixo. Aperte + e clique.',
      tonal: 'Aperte Tonal. Cada clique vira uma nota de uma escala. Arraste.',
      key: 'Este é o Tom: a nota principal. Escolha outro e clique.',
      mood: 'Há escalas maiores e menores. Aperte Menor e clique para ouvir.',
      split: 'Aperte Sim: a tela se divide em 4 escalas. Clique em cada uma.',
      scales: 'Aqui há mais escalas. Escolha uma e clique.',
      tempo: 'Primeiro o andamento (BPM), a velocidade: use − e +, ou clique em Tap várias vezes no ritmo. Depois de gravar, ele não muda.',
      rec: 'Clique em Gravar, espere contar e toque na área: são 4 compassos.',
      quantize: 'Clique em Quantizar para acertar o ritmo.',
      edit: 'Clique em Editar, mexa numa nota e clique em Pronto.',
      listen2: 'Clique em Tocar loop e ouça como ficou.',
      line: 'Troque o timbre, clique em + Linha, espere o loop voltar e toque por cima.',
      remove: 'Clique em ✕ Linha para apagar a última. Em Editar dá para apagar qualquer uma.',
      sides: 'Clique nos dois lados.',
      four: 'Clique nas quatro partes.',
      finger: 'Clique no círculo para começar.',
      twoFingers: 'Clique, aperte a barra de espaço e clique de novo.',
      drum: 'Esta cena usa o som do Hit. Clique várias vezes!',
      scene: 'Agora escolha outra cena e clique.',
      hold: 'Clique e depois aperte 1, em Segurar.',
    },
    mousePadHint: 'Clique e arraste',
    praise: 'Muito bem!',
    echoDone: 'Muito bem! O Hit não tem eco.',
    tap: 'O som ligou! Toque e solte.',
    tapMouse: 'O som ligou! Clique e solte.',
    hold2: 'Agora toque outra nota e aperte 2.',
    hold3: 'Mais uma nota: aperte 3.',
    drag: 'Agora toque e arraste.',
    dragMouse: 'Agora clique e arraste.',
    next: 'Quero mais ➜',
    finished: 'Muito bem!',
    continueParams: 'Continuar: Parâmetros ➜',
    continueTonal: 'Continuar: Tonal ➜',
    continueCompose: 'Continuar: Compose ➜',
    needRec: 'Grave primeiro: aperte Gravar, toque na área e aperte OK.',
    playNow: 'Divirta-se ➜',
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
    timbres: 'Timbres',
    timbreHint: '4 jeitos de soar. Com mais de um, a tela se divide.',
    timbreZones: 'Cada parte da tela tem um timbre.',
    timbreScaleZoned: 'Esta cena já vem dividida. Para dividir por timbres, escolha antes a cena Glide.',
    padHint: 'Toque e arraste',
  },
  en: {
    steps: {
      finger: 'Touch the circle to start.',
      twoFingers: 'Touch with two fingers or more.',
      pulse: 'These are the Scenes: ready-made sounds. Press Pulse.',
      drum: 'This scene uses the Hit sound. Tap!',
      scene: 'Now pick another scene and touch.',
      air: 'These are the Timbres. Press Velvet.',
      sides: 'Touch both sides.',
      more: 'Press Metal and Hit.',
      four: 'Try all four.',
      off: 'Press a lit one. It goes away.',
      fullscreen: 'Press the arrows for a bigger area.',
      hold: 'Touch, then press 1 under Hold.',
      stop: 'The sound stayed! Press Stop.',
      controls: 'Press Controls to go back.',
      size: 'This is the Brush: the size of the light. Press + and touch.',
      trail: 'This is the Trail: how long light and sound take to fade. Press + and touch.',
      echo: 'This is the Echo: the sound repeats. Press + and tap just once, without dragging.',
      color: 'This is the Brush Color. Pick another and touch.',
      volume: 'This is the Volume: louder or softer. Press + and touch.',
      tonal: 'Press Tonal. Every touch becomes a note of a scale. Drag.',
      key: 'This is the Key: the home note. Pick another and touch.',
      mood: 'There are major and minor scales. Press Minor and touch to hear it.',
      split: 'Press On: the screen splits into 4 scales. Touch each one.',
      scales: 'Here are more scales. Pick one and touch.',
      tempo: 'First the tempo (BPM), the speed: use − and +, or press Tap several times to your rhythm. Once you record, it is fixed.',
      sound: 'Pick a sound. Two or more split the screen.',
      rec: 'Press Rec, wait for the count and play on the pad: it is 4 bars.',
      listen: 'Listen: now it repeats by itself.',
      quantize: 'Press Quantize to tighten the rhythm.',
      edit: 'Press Edit, move a note and press Done.',
      listen2: 'Press Play loop and hear how it sounds.',
      line: 'Change the sound, press + Line, wait for the loop to restart and play over it.',
      levels: 'Set the volume of each line, next to the drawing.',
      remove: 'Press ✕ Line to delete the last one. In Edit you can delete any line.',
    },
    mouse: {
      size: 'This is the Brush: the size of the light. Press + and click.',
      trail: 'This is the Trail: how long light and sound take to fade. Press + and click.',
      echo: 'This is the Echo: the sound repeats. Press + and click just once, without dragging.',
      color: 'This is the Brush Color. Pick another and click.',
      volume: 'This is the Volume: louder or softer. Press + and click.',
      tonal: 'Press Tonal. Every click becomes a note of a scale. Drag.',
      key: 'This is the Key: the home note. Pick another and click.',
      mood: 'There are major and minor scales. Press Minor and click to hear it.',
      split: 'Press On: the screen splits into 4 scales. Click each one.',
      scales: 'Here are more scales. Pick one and click.',
      tempo: 'First the tempo (BPM), the speed: use − and +, or click Tap several times to your rhythm. Once you record, it is fixed.',
      rec: 'Click Rec, wait for the count and play on the pad: it is 4 bars.',
      quantize: 'Click Quantize to tighten the rhythm.',
      edit: 'Click Edit, move a note and click Done.',
      listen2: 'Click Play loop and hear how it sounds.',
      line: 'Change the sound, click + Line, wait for the loop to restart and play over it.',
      remove: 'Click ✕ Line to delete the last one. In Edit you can delete any line.',
      sides: 'Click both sides.',
      four: 'Click all four parts.',
      finger: 'Click the circle to start.',
      twoFingers: 'Click, press the space bar, click again.',
      drum: 'This scene uses the Hit sound. Click many times!',
      scene: 'Now pick another scene and click.',
      hold: 'Click, then press 1 under Hold.',
    },
    mousePadHint: 'Click and drag to play',
    praise: 'Well done!',
    echoDone: 'Well done! Hit has no echo.',
    tap: 'Sound is on! Touch and let go.',
    tapMouse: 'Sound is on! Click and let go.',
    hold2: 'Now touch another note and press 2.',
    hold3: 'One more note: press 3.',
    drag: 'Now touch and drag.',
    dragMouse: 'Now click and drag.',
    next: 'Show me more ➜',
    finished: 'Well done!',
    continueParams: 'Next: Parameters ➜',
    continueTonal: 'Next: Tonal ➜',
    continueCompose: 'Next: Compose ➜',
    needRec: 'Record first: press Rec, play, then press OK.',
    playNow: 'Have fun ➜',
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
    timbres: 'Timbres',
    timbreHint: '4 kinds of sound. Pick more than one to split the screen.',
    timbreZones: 'Each part of the screen has its own sound.',
    timbreScaleZoned: 'This scene is already split. To split by sound, pick Glide first.',
    padHint: 'Touch and drag to play',
  },
};
