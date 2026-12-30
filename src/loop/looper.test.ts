import { describe, it, expect } from 'vitest';
import { Looper, LoopEngine, quantize } from './looper';

function setup() {
  const log: string[] = [];
  const clock = { t: 0 };
  const engine: LoopEngine = {
    now: () => clock.t,
    captureSound: () => ({ zones: [], scaleSets: [], tonalField: null, mappings: { x: 'pan', y: 'frequency' } }) as never,
    pinSound: () => {},
    createVoice: (id) => log.push(`down ${id}`),
    updateVoice: (id) => log.push(`move ${id}`),
    releaseVoice: (id) => log.push(`up ${id}`),
    playClick: () => () => {},
  };
  const looper = new Looper(engine);
  looper.setBpm(120); // a bar is 2 s, the first beat comes at 2.05
  const at = (t: number) => { clock.t = t; looper.tick(); };
  return { looper, log, at };
}

describe('looper', () => {
  it('quantizes the start of each stroke and keeps its length', () => {
    const out = quantize([
      { t: 0.62, type: 'down', id: 1, x: 0, y: 0 },
      { t: 0.92, type: 'up', id: 1, x: 0, y: 0 },
      { t: 1.9, type: 'down', id: 1, x: 0, y: 0 },
      { t: 1.95, type: 'up', id: 1, x: 0, y: 0 },
    ], 0.5, 2);
    expect(out.map((e) => [e.type, +e.t.toFixed(2)])).toEqual([['down', 0], ['up', 0.05], ['down', 0.5], ['up', 0.8]]);
  });

  it('plays on the grid when Quantize is on, and as played when off again', () => {
    const { looper, at } = setup();
    looper.press(); at(2.66); looper.record('down', 1, 0.5, 0.5); at(2.8); looper.record('up', 1); looper.press(); at(4.1);
    looper.cycleGrid();
    expect(looper.getEvents()[0].t).toBeCloseTo(0.5);
    looper.cycleGrid(); looper.cycleGrid(); looper.cycleGrid();
    expect(looper.getEvents()[0].t).toBeCloseTo(0.61);
  });

  it('repeats only the chosen bars, switching on the bar line', () => {
    const { looper, log, at } = setup();
    looper.press();
    at(2.55); looper.record('down', 1, 0.5, 0.5); at(2.75); looper.record('up', 1); // bar 1
    at(4.55); looper.record('down', 2, 0.5, 0.5); at(4.75); looper.record('up', 2); // bar 2
    at(5); looper.press();
    at(6.06); // loop of 2 bars, starting at 6.05
    looper.selectBar(1);
    expect(looper.getRegion()).toEqual({ from: 1, to: 1 });
    log.length = 0;
    for (let t = 6.1; t < 12; t += 0.05) at(t);
    // bar 1 once (until the bar line at 8.05), then bar 2 again and again
    expect(log.filter((l) => l.startsWith('down'))).toHaveLength(3);
    expect(log[0]).toBe('down 1001');
    expect(log.slice(2).filter((l) => l.startsWith('down'))).toEqual(['down 1002', 'down 1002']);
    looper.selectBar(0); // one bar chosen + another = range, which here is the whole loop
    expect(looper.getRegion()).toBeNull();
  });

  it('counts and accents each time signature', () => {
    const clicks: Array<[number, number]> = [];
    const clock = { t: 0 };
    const looper = new Looper({
      now: () => clock.t, captureSound: () => ({}) as never, pinSound: () => {},
      createVoice: () => {}, updateVoice: () => {}, releaseVoice: () => {},
      playClick: (time, accent) => { clicks.push([time, accent]); return () => {}; },
    });
    looper.setBpm(60);
    looper.setMeter('6/8'); // the BPM is the big pulse: an eighth is a third of a second
    looper.press();
    expect(clicks.slice(0, 6).map(([, a]) => a)).toEqual([2, 0, 0, 1, 0, 0]);
    expect(clicks[1][0] - clicks[0][0]).toBeCloseTo(1 / 3);
    looper.press(); // cancel
    clicks.length = 0;
    looper.setMeter('7/4');
    looper.press();
    expect(clicks.slice(0, 7).map(([, a]) => a)).toEqual([2, 0, 0, 0, 1, 0, 0]);
    looper.setMeter('3/4'); // not while recording
    expect(looper.meter.name).toBe('7/4');
    clock.t = 8; looper.tick(); looper.record('down', 1, 0.5, 0.5); looper.press();
    clock.t = 14.1; looper.tick();
    expect(looper.getBars()).toBe(1); // one bar of 7/4 at 60 BPM = 7 s
    expect(looper.state).toBe('playing');
  });

  it('takes the tempo from TAP, and a long pause starts a new count', () => {
    const { looper } = setup();
    [0, 0.6, 1.2, 1.8].forEach((t) => looper.tap(t));
    expect(looper.bpm).toBe(100);
    looper.tap(10);
    expect(looper.bpm).toBe(100);
    looper.tap(10.5);
    expect(looper.bpm).toBe(120);
  });

  it('counts in, closes on the bar after OK and repeats', () => {
    const { looper, log, at } = setup();
    looper.press();
    expect(looper.state).toBe('countIn');
    at(2.05);
    at(2.5); looper.record('down', 1, 0.5, 0.5);
    at(3.0); looper.record('up', 1);
    looper.press();
    expect(looper.state).toBe('closing');
    at(4.06);
    expect(looper.state).toBe('playing');
    expect(looper.getBars()).toBe(1);
    at(4.6); at(5.1); at(6.6); at(7.1);
    expect(log).toEqual(['down 1001', 'up 1001', 'down 1001', 'up 1001']);
  });

  it('records 4 bars unless told otherwise, then bars can be added or removed', () => {
    const { looper, at } = setup();
    expect(looper.getBars()).toBe(4);
    looper.press();
    at(3); looper.record('down', 1, 0.5, 0.5); at(3.2); looper.record('up', 1);
    at(9); looper.record('down', 1, 0.5, 0.5); at(9.2); looper.record('up', 1); // in the last bar
    at(10.1);
    expect(looper.state).toBe('playing');
    expect(looper.getBars()).toBe(4);
    const notes = () => looper.getEvents().filter((e) => e.type === 'down').length;
    looper.changeBars(1);
    expect([looper.getBars(), notes()]).toEqual([5, 2]);
    looper.changeBars(-1); looper.changeBars(-1);
    expect([looper.getBars(), notes()]).toEqual([3, 1]);
    looper.undoEdit();
    expect([looper.getBars(), notes()]).toEqual([4, 2]);
  });

  it('copies a bar over another, in one line or in all, and empties one, with Undo', () => {
    const { looper, at } = setup();
    looper.press();
    at(3); looper.record('down', 1, 0.2, 0.2); at(3.2); looper.record('up', 1); // bar 1
    at(9); looper.record('down', 1, 0.8, 0.8); at(9.2); looper.record('up', 1); // bar 4
    at(13.5);
    const xs = () => looper.getEvents().filter((e) => e.type === 'down').map((e) => [Math.floor(e.t / 2), e.x]);
    const before = xs();
    expect(before.map((n) => n[1])).toEqual([0.2, 0.8]);
    looper.copyBar(before[0][0], before[1][0], 0);
    expect(xs()).toEqual([before[0], [before[1][0], 0.2]]);
    looper.copyBar(before[0][0], 2, null);
    expect(xs()).toHaveLength(3);
    expect(new Set(looper.getEvents().map((e) => e.id)).size).toBe(3);
    looper.clearBar(2, 0);
    expect(xs()).toHaveLength(2);
    looper.undoEdit(); looper.undoEdit(); looper.undoEdit();
    expect(xs()).toEqual(before);
    expect(looper.canUndoEdit).toBe(false);
  });

  it('stops by itself after the bars chosen and lifts a finger still down', () => {
    const { looper, log, at } = setup();
    for (let i = 0; i < 4; i++) looper.changeBars(1);
    looper.press();
    at(3); looper.record('down', 1, 0.5, 0.5);
    at(18.06);
    expect(looper.state).toBe('playing');
    expect(looper.getBars()).toBe(8);
    expect(looper.getEvents().at(-1)!.type).toBe('up');
    at(19.1); looper.press();
    expect(looper.state).toBe('stopped');
    expect(log.at(-1)).toBe('up 1001');
  });

  it('keeps nothing without a touch, and Undo brings a cleared line back', () => {
    const { looper, at } = setup();
    looper.press(); at(3); looper.press(); at(4.1);
    expect(looper.state).toBe('empty');
    looper.press(); at(6.5); looper.record('down', 1, 0.2, 0.2); looper.press(); at(8.2);
    looper.clear();
    expect(looper.getEvents()).toHaveLength(0);
    looper.undo();
    expect(looper.state).toBe('stopped');
    expect(looper.getEvents().length).toBeGreaterThan(0);
  });

  it('records line 2 over one pass of the loop and plays both', () => {
    const { looper, log, at } = setup();
    looper.press(); at(2.55); looper.record('down', 1, 0.5, 0.5); at(2.75); looper.record('up', 1); at(3); looper.press();
    at(4.06); // one bar, playing from 4.05
    looper.addLine();
    expect(looper.dub).toBe('armed');
    at(5); looper.record('down', 2, 0.2, 0.2); looper.record('up', 2); // before the restart: live only
    at(6.06);
    expect(looper.dub).toBe('recording');
    at(7.05); looper.record('down', 3, 0.5, 0.5); at(7.2); looper.record('up', 3);
    at(8.06);
    expect(looper.dub).toBe('off');
    expect(looper.lineCount).toBe(2);
    expect(looper.getEvents(1).map((e) => e.type)).toEqual(['down', 'up']);
    log.length = 0;
    for (let t = 8.1; t < 10; t += 0.05) at(t);
    expect(log.filter((l) => l.startsWith('down'))).toEqual(['down 1001', 'down 2001']);
    looper.removeLine();
    expect(looper.lineCount).toBe(1);
  });

  it('drops a line 2 still being recorded when the loop stops', () => {
    const { looper, at } = setup();
    looper.press(); at(2.55); looper.record('down', 1); at(2.75); looper.record('up', 1); at(3); looper.press();
    at(4.06); looper.addLine(); at(6.06); looper.record('down', 2);
    looper.press(); // stop
    expect(looper.dub).toBe('off');
    expect(looper.lineCount).toBe(1);
  });

  it('moves and deletes one stroke, and undoes it', () => {
    const { looper, at } = setup();
    looper.press();
    at(2.55); looper.record('down', 1, 0.5, 0.5); at(2.75); looper.record('up', 1);
    at(3.05); looper.record('down', 1, 0.2, 0.8); at(3.25); looper.record('up', 1); // same finger again
    at(3.5); looper.press(); at(4.06);
    looper.moveStroke(0, 2, 0.25, 0.3);
    const moved = looper.getEvents().filter((e) => e.id === 2);
    expect(moved[0].t).toBeCloseTo(1.25);
    expect(moved[1].t - moved[0].t).toBeCloseTo(0.2);
    expect(moved[0].y).toBeCloseTo(0.5); // up on the screen = higher note
    expect(looper.getEvents()[0].t).toBeCloseTo(0.5); // the other stroke stayed
    looper.moveStroke(0, 2, 99, 0);
    expect(looper.getEvents().filter((e) => e.id === 2)[1].t).toBeCloseTo(2); // not past the end
    looper.deleteStroke(0, 1);
    expect(looper.getEvents().every((e) => e.id === 2)).toBe(true);
    looper.undoEdit(); looper.undoEdit(); looper.undoEdit();
    expect(looper.getEvents().filter((e) => e.id === 2)[0].t).toBeCloseTo(1);
    expect(looper.canUndoEdit).toBe(false);
  });

  it('plays one stroke alone for the editor, and silences it', () => {
    const { looper, log, at } = setup();
    looper.press();
    at(2.55); looper.record('down', 1, 0.5, 0.5); at(2.75); looper.record('up', 1);
    at(3.05); looper.record('down', 1, 0.2, 0.8); at(3.25); looper.record('up', 1);
    at(3.5); looper.press(); at(4.06); looper.stop();
    log.length = 0;
    looper.preview(0, 2);
    at(4.2); at(4.4);
    expect(log).toEqual(['down 9000', 'up 9000']);
    log.length = 0;
    looper.audition(0, 0.5, 0.5); looper.audition(0, 0.5, 0.4); looper.quiet();
    expect(log).toEqual(['down 9000', 'move 9000', 'up 9000']);
  });

  it('pulls only the part of a long stroke around the chosen moment', () => {
    const { looper, at } = setup(); // 120 BPM: a beat is 0.5 s
    looper.press();
    at(2.05); looper.record('down', 1, 0.5, 0.5); at(3.95); looper.record('up', 1); at(4); looper.press(); at(4.1);
    looper.bendStroke(0, 1, 1, 0.2);
    const events = looper.getEvents();
    const near = (t: number) => events.filter((e) => e.t <= t + 1e-6).pop()!;
    expect(Math.min(...events.map((e) => e.y))).toBeCloseTo(0.3, 2); // up = higher on the pad
    expect(near(0.4).y).toBe(0.5);
    expect(near(1.6).y).toBe(0.5);
    expect(events[0].type).toBe('down');
    expect(events[events.length - 1].type).toBe('up');
    looper.undoEdit();
    expect(looper.getEvents()).toHaveLength(2);
  });

  it('stacks up to four lines and drops the last one', () => {
    const { looper, log, at } = setup();
    looper.press(); at(2.55); looper.record('down', 1); at(2.75); looper.record('up', 1); at(3); looper.press();
    at(4.06); // one bar of 2 s from 4.05
    for (let n = 0; n < 4; n++) {
      const start = 4.05 + 2 * (2 * n + 1); // armed in one pass, recorded in the next, then one pass of rest
      looper.addLine();
      at(start + 0.01); looper.record('down', 1); at(start + 0.2); looper.record('up', 1);
      at(start + 2.01);
    }
    expect(looper.lineCount).toBe(4);
    log.length = 0;
    for (let t = 20.1; t < 24; t += 0.05) at(t);
    expect(new Set(log.filter((l) => l.startsWith('down')).map((l) => l.slice(5, 6)))).toEqual(new Set(['1', '2', '3', '4']));
    looper.removeLine();
    expect(looper.lineCount).toBe(3);
  });

  it('keeps the echo of each touch, counts the new line, mixes and deletes any line', () => {
    const clicks: number[] = [];
    const echoes: number[] = [];
    const levels: number[] = [];
    const drawn: string[] = [];
    let echoTime = 0.5;
    const clock = { t: 0 };
    const looper = new Looper({
      now: () => clock.t,
      captureSound: () => ({ echoTime }) as never,
      pinSound: (_, sound) => echoes.push(sound.echoTime),
      createVoice: () => {}, updateVoice: () => {}, releaseVoice: () => null,
      setLineLevel: (line, level) => { levels[line] = level; },
      playClick: (time) => { clicks.push(time); return () => {}; },
    });
    looper.watch((touch) => drawn.push(touch.type));
    const at = (t: number) => { clock.t = t; looper.tick(); };
    looper.setBpm(120);
    looper.press();
    at(2.55); looper.record('down', 1); at(2.75); looper.record('up', 1);
    echoTime = 0;
    at(3.05); looper.record('down', 1); at(3.15); looper.record('up', 1);
    at(3.5); looper.press(); at(4.06);
    for (let t = 4.1; t < 6; t += 0.05) at(t);
    expect(echoes.slice(0, 2)).toEqual([0.5, 0]);
    expect(drawn.slice(0, 2)).toEqual(['down', 'up']);
    at(6.1); clicks.length = 0; looper.addLine();
    expect(clicks[0]).toBeCloseTo(6.55);
    expect(clicks[clicks.length - 1]).toBeCloseTo(9.55); // through the recording pass
    at(8.3); looper.record('down', 2); at(8.4); looper.record('up', 2); at(10.1);
    looper.setVolume(1, 0.4);
    expect(levels[1]).toBe(0.4);
    looper.deleteLine(0);
    expect(looper.lineCount).toBe(1);
    expect(levels[0]).toBe(0.4); // the volume goes with the line
    looper.undoEdit();
    expect(looper.lineCount).toBe(2);
    expect(levels[1]).toBe(0.4);
  });
});
