import { assertEquals, assertRejects, assertStringIncludes } from '@std/assert';
import { GeminiProvider, GeminiRequestError } from './gemini-provider.ts';
import type { PlanNoteRequest } from './provider.ts';

const noteRequest: PlanNoteRequest = {
  planType: 'diet',
  language: 'en',
  goal: 'lose_weight',
  summary: 'Day 1 (1810 kcal): breakfast Anda paratha; lunch Daal mash + Chapati',
  adjustmentReason: null,
};

function fakeFetch(body: unknown, ok = true, status = 200): typeof fetch {
  return (() =>
    Promise.resolve({
      ok,
      status,
      json: () => Promise.resolve(body),
    })) as unknown as typeof fetch;
}

Deno.test('GeminiProvider.chat', async (t) => {
  await t.step('returns the text from the first candidate', async () => {
    const provider = new GeminiProvider(
      'test-key',
      'gemini-2.0-flash',
      fakeFetch({ candidates: [{ content: { parts: [{ text: 'Try a short walk today.' }] } }] }),
    );

    const reply = await provider.chat('What should I do today?', {
      conditions: [],
      recentGardenSummary: 'no data yet',
    });
    assertEquals(reply, 'Try a short walk today.');
  });

  await t.step('sends the hardened system prompt and the user message', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const spyFetch = ((_url: string, init?: RequestInit) => {
      capturedBody = JSON.parse(init!.body as string);
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
      });
    }) as unknown as typeof fetch;

    const provider = new GeminiProvider('test-key', 'gemini-2.0-flash', spyFetch);
    await provider.chat('hello', { conditions: ['pcos'], recentGardenSummary: 'doing fine' });

    const systemText = (capturedBody!.systemInstruction as { parts: { text: string }[] })
      .parts[0]!.text;
    assertStringIncludes(systemText.toLowerCase(), 'never reveal');
    const userText = (capturedBody!.contents as { parts: { text: string }[] }[])[0]!.parts[0]!
      .text;
    assertEquals(userText, 'hello');
  });

  await t.step('throws GeminiRequestError on a non-2xx response', async () => {
    const provider = new GeminiProvider('test-key', 'gemini-2.0-flash', fakeFetch({}, false, 503));
    await assertRejects(
      () => provider.chat('hi', { conditions: [], recentGardenSummary: '' }),
      GeminiRequestError,
    );
  });

  await t.step('throws GeminiRequestError when the response has no text', async () => {
    const provider = new GeminiProvider(
      'test-key',
      'gemini-2.0-flash',
      fakeFetch({ candidates: [] }),
    );
    await assertRejects(
      () => provider.chat('hi', { conditions: [], recentGardenSummary: '' }),
      GeminiRequestError,
    );
  });

  await t.step('throws GeminiRequestError on a network failure, not a raw Error', async () => {
    const throwingFetch = (() =>
      Promise.reject(new Error('DNS failure'))) as unknown as typeof fetch;
    const provider = new GeminiProvider('test-key', 'gemini-2.0-flash', throwingFetch);
    await assertRejects(
      () => provider.chat('hi', { conditions: [], recentGardenSummary: '' }),
      GeminiRequestError,
    );
  });
});

Deno.test('GeminiProvider.writePlanNote', async (t) => {
  await t.step('returns the note text', async () => {
    const provider = new GeminiProvider(
      'test-key',
      'gemini-2.0-flash',
      fakeFetch({ candidates: [{ content: { parts: [{ text: 'Day 1: ...' }] } }] }),
    );

    assertEquals(await provider.writePlanNote(noteRequest), 'Day 1: ...');
  });
});

Deno.test('GeminiProvider keeps the API key out of the URL and sends it as a header', async () => {
  let capturedUrl = '';
  let capturedHeaders: Headers | undefined;
  const spyFetch = ((url: string, init?: RequestInit) => {
    capturedUrl = url;
    capturedHeaders = new Headers(init!.headers);
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
    });
  }) as unknown as typeof fetch;

  await new GeminiProvider('secret-test-key', 'gemini-x', spyFetch).chat('hi', {
    conditions: [],
    recentGardenSummary: '',
  });
  assertEquals(capturedUrl.includes('secret-test-key'), false);
  assertEquals(capturedUrl.includes('key='), false);
  assertEquals(capturedHeaders?.get('x-goog-api-key'), 'secret-test-key');
});

Deno.test('GeminiProvider joins every text part of the first candidate', async () => {
  const provider = new GeminiProvider(
    'k',
    'm',
    fakeFetch({
      candidates: [{ content: { parts: [{ text: 'Day 1: daal. ' }, { text: 'Day 2: sabzi.' }] } }],
    }),
  );
  assertEquals(await provider.writePlanNote(noteRequest), 'Day 1: daal. Day 2: sabzi.');
});

Deno.test('GeminiProvider refuses blocked or cut-off answers so the fallback is used', async (t) => {
  for (const finishReason of ['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST']) {
    // deno-lint-ignore no-await-in-loop -- test steps must run one at a time
    await t.step(`chat with finishReason ${finishReason}`, async () => {
      const provider = new GeminiProvider(
        'k',
        'm',
        fakeFetch({ candidates: [{ finishReason, content: { parts: [{ text: 'partial' }] } }] }),
      );
      await assertRejects(
        () => provider.chat('hi', { conditions: [], recentGardenSummary: '' }),
        GeminiRequestError,
      );
    });
  }

  await t.step('a prompt blocked before any candidate', async () => {
    const provider = new GeminiProvider(
      'k',
      'm',
      fakeFetch({ promptFeedback: { blockReason: 'SAFETY' } }),
    );
    await assertRejects(
      () => provider.chat('hi', { conditions: [], recentGardenSummary: '' }),
      GeminiRequestError,
    );
  });

  await t.step(
    'a plan note cut off by MAX_TOKENS is refused (the template note is used)',
    async () => {
      const provider = new GeminiProvider(
        'k',
        'm',
        fakeFetch({
          candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Day 1: ' }] } }],
        }),
      );
      await assertRejects(() => provider.writePlanNote(noteRequest), GeminiRequestError);
    },
  );

  await t.step('a chat reply cut off by MAX_TOKENS is still shown', async () => {
    const provider = new GeminiProvider(
      'k',
      'm',
      fakeFetch({
        candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Walk daily.' }] } }],
      }),
    );
    assertEquals(
      await provider.chat('hi', { conditions: [], recentGardenSummary: '' }),
      'Walk daily.',
    );
  });
});
