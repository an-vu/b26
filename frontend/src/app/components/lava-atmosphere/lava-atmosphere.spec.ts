import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { PageActivityService } from '../../services/page-activity.service';
import { LavaAtmosphereComponent } from './lava-atmosphere';

/** A stand-in graphics context: every call is recorded, and "lost" can be switched on and off. */
function fakeContext() {
  const calls: Record<string, ReturnType<typeof vi.fn>> = {};
  const state = { lost: false };
  const loseContext = vi.fn();
  const answers: Record<string, (...args: unknown[]) => unknown> = {
    createShader: () => ({}), createProgram: () => ({}), createBuffer: () => ({}),
    getShaderParameter: () => true, getProgramParameter: () => true,
    getUniformLocation: (_program, name) => name, getAttribLocation: () => 0,
    isContextLost: () => state.lost,
    getExtension: name => name === 'WEBGL_lose_context' ? { loseContext } : null,
  };
  const gl = new Proxy({}, { get: (_target, key: string) => {
    if (/^[A-Z_]+$/.test(key)) return key.length;
    return calls[key] ??= vi.fn(answers[key] ?? (() => undefined));
  } });
  return { gl, calls, state, loseContext };
}

describe('Lava pattern', () => {
  let frames: FrameRequestCallback[];
  let resized: () => void;
  let context: ReturnType<typeof fakeContext>;
  const runFrames = () => { const due = frames; frames = []; due.forEach((frame, index) => frame(1000 + index)); };

  function setup(reducedMotion: boolean) {
    frames = [];
    context = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context.gl as unknown as RenderingContext);
    vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => { if (id) frames.splice(id - 1, 1); });
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resized = callback; } observe() {} disconnect() {} });
    TestBed.configureTestingModule({ providers: [
      { provide: PageActivityService, useValue: { visible: true, visible$: new BehaviorSubject(true) } },
    ] });
    const fixture = TestBed.createComponent(LavaAtmosphereComponent);
    fixture.detectChanges();
    return fixture;
  }
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('repaints a still lava when the level or the board color changes', async () => {
    const fixture = setup(true);
    await fixture.whenStable();
    frames = []; resized(); runFrames();
    const draws = () => context.calls['drawArrays'].mock.calls.length;
    expect(draws()).toBe(1);
    // Reduced motion: one frame is drawn and nothing is scheduled after it.
    expect(frames).toHaveLength(0);

    fixture.componentRef.setInput('intensity', 'heavy');
    fixture.detectChanges(); runFrames();
    expect(draws()).toBe(2);
    expect(context.calls['uniform1f']).toHaveBeenCalledWith('uIntensity', 1.3);

    const palettes = context.calls['uniform3fv'].mock.calls.length;
    fixture.componentRef.setInput('boardColor', '#3185fc');
    fixture.detectChanges(); runFrames();
    expect(draws()).toBe(3);
    expect(context.calls['uniform3fv'].mock.calls.length).toBe(palettes + 1);
  });

  it('keeps the canvas, rebuilds after the browser restores a lost context, and gives the context back when removed', async () => {
    const fixture = setup(false);
    await fixture.whenStable();
    frames = []; resized(); runFrames();
    const canvas: HTMLCanvasElement = fixture.nativeElement.querySelector('canvas');
    const draws = () => context.calls['drawArrays'].mock.calls.length;
    expect(draws()).toBe(1);
    expect(context.calls['createProgram']).toHaveBeenCalledTimes(1);

    context.state.lost = true;
    const lost = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(lost);
    // Without preventDefault the browser never restores the context.
    expect(lost.defaultPrevented).toBe(true);
    runFrames(); resized(); runFrames();
    expect(draws()).toBe(1);

    context.state.lost = false;
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    runFrames();
    expect(context.calls['createProgram']).toHaveBeenCalledTimes(2);
    expect(draws()).toBe(2);
    // The palette is sent again to the new program.
    expect(context.calls['uniform1i'].mock.calls.filter(call => call[0] === 'uColorCount')).toHaveLength(2);

    fixture.destroy();
    expect(context.calls['deleteProgram']).toHaveBeenCalled();
    expect(context.loseContext).toHaveBeenCalledTimes(1);
    // Removing the canvas must not look like a loss to recover from.
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(context.calls['createProgram']).toHaveBeenCalledTimes(2);
  });
});
