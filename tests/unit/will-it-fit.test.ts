import { describe, expect, it } from "vitest";
import { CARDS, cardsNeeded, kvBytesPerToken, MODELS, verdict } from "../../src/labs/will-it-fit/maths.ts";

const model = (name: string) => MODELS.find((m) => m.name === name)!;
const card = (name: string) => CARDS.find((c) => c.name === name)!;

describe("will it fit", () => {
  it("agrees with well-known numbers for the notes kept per token", () => {
    // 128 KiB for Llama 3.1 8B, 320 KiB for 70B, and 512 KiB for Llama 2 7B, which kept a set for every head.
    expect(kvBytesPerToken(model("Llama 3.1 8B")) / 1024).toBe(128);
    expect(kvBytesPerToken(model("Llama 3.1 70B")) / 1024).toBe(320);
    expect(kvBytesPerToken({ name: "Llama 2 7B", parameters: 7, layers: 32, kvHeads: 32, headSize: 128, context: 4096 }) / 1024).toBe(512);
  });

  it("knows a 70B model at 16 bits needs more than one H100", () => {
    const setup = { model: model("Llama 3.1 70B"), card: card("H100 SXM"), weightBytes: 2, tokens: 8192 };
    expect(verdict({ ...setup, cards: 1 })).toMatchObject({ conversations: 0, ceiling: 0 });
    expect(verdict({ ...setup, cards: 1 }).left).toBeLessThan(0);
    expect(cardsNeeded(setup)).toBe(2);
    expect(cardsNeeded({ ...setup, weightBytes: 0.5 })).toBe(1);
  });

  it("counts conversations by what is left after the weights", () => {
    const v = verdict({ model: model("Llama 3.1 8B"), card: card("RTX 4090"), cards: 1, weightBytes: 2, tokens: 8192 });
    expect(v.weights).toBeCloseTo(16.06);
    expect(v.usable).toBeCloseTo(21.6);
    expect(v.perConversation).toBeCloseTo(1.0737, 3);
    expect(v.conversations).toBe(5);
    expect(v.ceiling).toBeCloseTo(62.8, 1);
  });

  it("gives up when nothing is enough", () => {
    expect(cardsNeeded({ model: { ...model("Llama 3.1 70B"), parameters: 9000 }, card: card("T4"), weightBytes: 2, tokens: 8192 })).toBeNull();
  });
});
