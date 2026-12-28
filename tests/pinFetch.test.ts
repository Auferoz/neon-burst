import { describe, it, expect, vi } from 'vitest';
import { createPinFetch } from '../src/utils/pinFetch';

const locked = () => new Response(JSON.stringify({ error: 'PIN', code: 'pin_required' }), { status: 403 });
const init = { method: 'POST', body: '{"a":1}' };

describe('pinFetch', () => {
  it('asks for the PIN and repeats the same request once', async () => {
    const send = vi.fn().mockResolvedValueOnce(locked()).mockResolvedValueOnce(new Response('{}', { status: 201 }));
    const ask = vi.fn().mockResolvedValue(true);
    const res = await createPinFetch(ask, send)('/api/games', init);
    expect(res.status).toBe(201);
    expect(send.mock.calls).toEqual([['/api/games', init], ['/api/games', init]]);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('gives back the refusal, still readable, when the PIN is cancelled', async () => {
    const send = vi.fn().mockResolvedValue(locked());
    const res = await createPinFetch(async () => false, send)('/api/games', init);
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('pin_required');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not ask for any other answer', async () => {
    const ask = vi.fn();
    for (const res of [new Response('{}'), new Response('{"error":"x"}', { status: 403 }), new Response('<html>', { status: 403 }), new Response('{}', { status: 409 })]) {
      expect(await createPinFetch(ask, async () => res)('/api/games', init)).toBe(res);
    }
    expect(ask).not.toHaveBeenCalled();
  });

  it('never loops when the session is still refused', async () => {
    const send = vi.fn().mockImplementation(async () => locked());
    await createPinFetch(async () => true, send)('/api/games', init);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
