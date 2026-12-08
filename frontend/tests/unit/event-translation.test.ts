/**
 * ADK events from Agent Runtime, in the shapes scripts/run_scenario.py reads,
 * become the adapter's turn events.
 */
import { describe, expect, test } from "vitest";
import { createTranslator } from "@/lib/event-translation";

const URI = "careatlas://artifact/" + "a".repeat(64);

describe("event translation", () => {
  test("a specialist call becomes specialist_started, in either key style", () => {
    const translate = createTranslator();
    expect(
      translate({
        author: "atlas",
        content: { parts: [{ function_call: { name: "allocation" } }] },
      }),
    ).toEqual([{ type: "specialist_started", specialist: "allocation" }]);
    expect(
      translate({
        author: "atlas",
        content: { parts: [{ functionCall: { name: "discovery" } }] },
      }),
    ).toEqual([{ type: "specialist_started", specialist: "discovery" }]);
  });

  test("other tool calls, thoughts and specialists' own text are not shown", () => {
    const translate = createTranslator();
    expect(
      translate({
        author: "atlas",
        content: { parts: [{ function_call: { name: "recent_artifacts" } }] },
      }),
    ).toEqual([]);
    expect(
      translate({
        author: "atlas",
        content: { parts: [{ text: "thinking", thought: true }] },
      }),
    ).toEqual([]);
    expect(
      translate({
        author: "allocation",
        content: { parts: [{ text: "internal" }] },
      }),
    ).toEqual([]);
  });

  test("a saved allocation comes from the state delta, not the answer text", () => {
    const translate = createTranslator();
    expect(
      translate({ actions: { stateDelta: { last_allocation_uri: URI } } }),
    ).toEqual([{ type: "allocation_saved", uri: URI }]);
    expect(
      translate({
        author: "atlas",
        content: { parts: [{ text: `Saved ${URI}` }] },
      }),
    ).toEqual([{ type: "answer_delta", text: `Saved ${URI}` }]);
  });

  test("after partial text, the final aggregated answer is not repeated", () => {
    const translate = createTranslator();
    expect(
      translate({
        author: "atlas",
        partial: true,
        content: { parts: [{ text: "Hel" }] },
      }),
    ).toHaveLength(1);
    expect(
      translate({
        author: "atlas",
        partial: true,
        content: { parts: [{ text: "lo" }] },
      }),
    ).toHaveLength(1);
    expect(
      translate({ author: "atlas", content: { parts: [{ text: "Hello" }] } }),
    ).toEqual([]);
  });

  test("without partial text, the final answer is shown once", () => {
    const translate = createTranslator();
    expect(
      translate({ author: "atlas", content: { parts: [{ text: "Hello" }] } }),
    ).toEqual([{ type: "answer_delta", text: "Hello" }]);
  });

  test("an error message ends the turn", () => {
    expect(createTranslator()({ errorMessage: "quota" })).toEqual([
      { type: "error", message: "quota" },
    ]);
  });
});
