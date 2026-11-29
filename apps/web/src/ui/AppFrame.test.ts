import { describe, expect, it } from 'vitest';
import { dismissOnOutsideOrEscape } from './AppFrame';

const press = (doc: EventTarget, key: string) =>
  doc.dispatchEvent(Object.assign(new Event('keydown'), { key }));

describe('menú de la cuenta: cierre en document', () => {
  it('[TC-PLATFORM-WEBUI-025] Escape cierra el menú y enfoca el botón aunque el foco esté en body (WebKit)', () => {
    const doc = new EventTarget();
    const calls: string[] = [];
    dismissOnOutsideOrEscape(
      doc,
      () => false,
      () => calls.push('close'),
      () => calls.push('focus'),
    );
    press(doc, 'Tab');
    expect(calls).toEqual([]);
    press(doc, 'Escape');
    expect(calls).toEqual(['close', 'focus']);
  });

  it('[TC-PLATFORM-WEBUI-025] un clic fuera cierra sin mover el foco y uno dentro no cierra', () => {
    const doc = new EventTarget();
    const calls: string[] = [];
    const inside = {} as Node;
    const outside = {} as Node;
    dismissOnOutsideOrEscape(
      doc,
      (t) => t === outside,
      () => calls.push('close'),
      () => calls.push('focus'),
    );
    const click = (target: Node) => {
      const e = new Event('pointerdown');
      Object.defineProperty(e, 'target', { value: target });
      doc.dispatchEvent(e);
    };
    click(inside);
    expect(calls).toEqual([]);
    click(outside);
    expect(calls).toEqual(['close']);
  });

  it('[TC-PLATFORM-WEBUI-025] la función devuelta quita los oyentes', () => {
    const doc = new EventTarget();
    const calls: string[] = [];
    const off = dismissOnOutsideOrEscape(
      doc,
      () => true,
      () => calls.push('close'),
      () => undefined,
    );
    off();
    press(doc, 'Escape');
    expect(calls).toEqual([]);
  });
});
