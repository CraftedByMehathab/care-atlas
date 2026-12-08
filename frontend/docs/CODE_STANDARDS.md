# Code standards

1. Keep it simple, do not overcomplicate. This wins over every rule below.
2. Readable over clever. Small files (split past about 200 lines) and short functions.
3. Meaningful names that say what a thing is or does. No `utils.ts`, `helpers.ts` or unclear abbreviations.
4. Comments only when necessary.
5. Be concise: a short README and no emojis. Use Mermaid diagrams where a flow or structure is clearer as a picture.
6. IMPORTANT: avoid overly defensive code. Handle exceptions only when necessary.
7. Use npm for every package and script command.
8. Spec-driven: no code without a need in [SPEC.md](SPEC.md) and a phase in [PLAN.md](PLAN.md). Tests come from the phase's success criteria.
9. Separation of concerns: one module, one job; logic in pure functions
10. SOLID: extend by adding modules, not editing them. Add an abstraction only when there are two real uses.
11. Test behavior, not internals; mock only external services.
