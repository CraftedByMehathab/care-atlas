# Process

```mermaid
flowchart LR
  A[Need in SPEC.md] --> B[Phase in PLAN.md]
  B --> C[Tests from success criteria]
  C --> D[Implement]
  D --> E[Update STATUS.md]
  E --> F[Pull request]
```

1. **Spec first.** Add or change the need in [SPEC.md](SPEC.md). No code without one.
2. **Plan the phase.** Give it success criteria in [PLAN.md](PLAN.md).
3. **Write tests** from those criteria, then implement until they pass.
4. **Update [STATUS.md](STATUS.md)** with what changed, decisions and open questions.
5. **Branch and PR.** Work on a branch named `type/short-topic` (for example `feat/landing-hero`). Use Conventional Commits. Run `npm run lint`, `npm test` and `npm run build` before opening a PR.

## Contract changes

The frontend consumes the [frontend–backend contract](../../docs/frontend-backend-contract.md). Review any change to paths, field meanings or events with the backend owner before merging.
